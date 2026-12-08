#!/usr/bin/env node
// MotionSmith SFX mixer. Zero dependencies (Node 18+, ffmpeg on PATH or MVD_FFMPEG).
//
//   node fw-sfx.mjs <cues.json>
//
// Places every cue sample-accurately (aligning the sound's onset / peak / start / end to its time), then mixes
// voice + music (ducked under the voice) + SFX to about -14 LUFS, true peak -1 dBTP. Writes next to cues.json
// unless "out" says otherwise:
//   <out>/sfx.wav        SFX stem (for editing / export)
//   <out>/mix.wav        final soundtrack
//   <out>/<video>.mp4    the video with the mix, if "video" is set
//   <out>/cues_report.txt one line per cue: time, file, aligned point, gain
//
// cues.json:
// { "duration": 30, "fps": 30, "out": "renders/audio",
//   "video": "renders/v3.mp4",                        optional: mux the mix onto this picture
//   "voice": "audio/vo.wav",                          optional
//   "music": { "file": "audio/bed.mp3", "gain": -9, "offset": 0, "duck": 7 },   optional
//   "cues": [ { "t": 2.30, "file": "~/.framewright/sfx/starter/pop/x.wav", "gain": -18, "align": "onset" },
//             { "frame": 207, "file": "...", "gain": -12, "align": "peak", "fadeout": 0.15 },
//             { "t": 8.22, "file": "...", "gain": -12, "align": "end", "reverse": true, "fadein": 0.25 } ] }
// Cue options: t (s) or frame, gain (dB after normalising the file to -1 dBFS peak), align onset|peak|start|end,
// dur, skip (s trimmed from the file start), rate (speed+pitch, 1.06 ≈ +1 semitone), reverse, fadein, fadeout (default 0.02), pan (-1..1).

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const SR = 48000;
const FF = process.env.MVD_FFMPEG || "ffmpeg";
const db = (x) => 10 ** (x / 20);
const home = (p) => (p.startsWith("~") ? path.join(os.homedir(), p.slice(1)) : p);

function ff(args, input) {
  const r = spawnSync(FF, ["-v", "error", "-y", ...args], { input, maxBuffer: 1 << 30 });
  if (r.error) throw new Error(`ffmpeg not found (${r.error.message}). Install it or set MVD_FFMPEG.`);
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr.toString().trim()}`);
  return r.stdout;
}

// Decode any audio file to interleaved stereo float32 at SR.
function load(file) {
  if (!existsSync(file)) throw new Error(`missing sound: ${file}`);
  const b = ff(["-i", file, "-ac", "2", "-ar", String(SR), "-f", "f32le", "-"]);
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice();
}

const frames = (a) => a.length / 2;
const amp = (a, i) => Math.max(Math.abs(a[2 * i]), Math.abs(a[2 * i + 1]));

// Moving-average envelope of the per-frame peak.
function envelope(a, winSec) {
  const n = frames(a), w = Math.max(1, Math.round(winSec * SR)), env = new Float32Array(n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    s += amp(a, i);
    if (i >= w) s -= amp(a, i - w);
    env[i] = s / Math.min(i + 1, w);
  }
  return env;
}

// First transient: envelope crosses -12 dB of its max, minus 3 ms so the attack stays whole.
export function onsetIdx(a) {
  const env = envelope(a, 0.005);
  let max = 0;
  for (const v of env) max = Math.max(max, v);
  const i = env.findIndex((v) => v > max * db(-12));
  return Math.max(0, i - Math.round(0.003 * SR));
}

export function peakIdx(a) {
  const env = envelope(a, 0.02);
  let best = 0;
  for (let i = 1; i < env.length; i++) if (env[i] > env[best]) best = i;
  // The 20 ms window lags the true peak by half its width.
  return Math.max(0, best - Math.round(0.01 * SR));
}

function resample(a, rate) {
  if (!rate || rate === 1) return a;
  const n = frames(a), m = Math.floor(n / rate), out = new Float32Array(m * 2);
  for (let j = 0; j < m; j++) {
    const x = j * rate, i = Math.floor(x), f = x - i, k = Math.min(i + 1, n - 1);
    out[2 * j] = a[2 * i] * (1 - f) + a[2 * k] * f;
    out[2 * j + 1] = a[2 * i + 1] * (1 - f) + a[2 * k + 1] * f;
  }
  return out;
}

function reverse(a) {
  const n = frames(a), out = new Float32Array(a.length);
  for (let i = 0; i < n; i++) { out[2 * i] = a[2 * (n - 1 - i)]; out[2 * i + 1] = a[2 * (n - 1 - i) + 1]; }
  return out;
}

const cache = new Map();

// Adds one cue to the bus; returns the sample where the aligned point landed.
export function place(bus, cue, fps, raw) {
  const t = cue.t ?? (cue.frame != null ? cue.frame / fps : null);
  if (t == null || !cue.file) throw new Error(`cue needs "t" or "frame" and "file": ${JSON.stringify(cue)}`);
  let a = raw ?? cache.get(cue.file);
  if (!a) cache.set(cue.file, (a = load(home(cue.file))));
  a = resample(a, cue.rate);
  if (cue.skip) a = a.slice(Math.round(cue.skip * SR) * 2);
  if (cue.reverse) a = reverse(a);
  let pk = 0;
  for (const v of a) pk = Math.max(pk, Math.abs(v));
  const align = cue.align ?? "onset";
  const fn = { onset: onsetIdx, peak: peakIdx, start: () => 0, end: (x) => frames(x) - 1 }[align];
  if (!fn) throw new Error(`align must be onset, peak, start or end: ${align}`);
  let ref = fn(a);
  if (align === "onset") { a = a.slice(ref * 2); ref = 0; } // drop the silent lead-in
  if (cue.dur) a = a.slice(0, Math.round(cue.dur * SR) * 2);
  const n = frames(a), g = db(-1 + (cue.gain ?? -18)) / (pk || 1);
  const fi = Math.min(n, Math.round((cue.fadein ?? 0) * SR)), fo = Math.min(n, Math.round((cue.fadeout ?? 0.02) * SR));
  const pan = Math.max(-1, Math.min(1, cue.pan ?? 0)), gl = g * Math.min(1, 1 - pan), gr = g * Math.min(1, 1 + pan);
  const st = Math.round(t * SR) - ref, N = bus.length / 2;
  for (let i = Math.max(0, -st); i < n && st + i < N; i++) {
    let e = 1;
    if (i < fi) e = i / fi;
    if (i >= n - fo) e = Math.min(e, (n - 1 - i) / fo);
    bus[2 * (st + i)] += a[2 * i] * e * gl;
    bus[2 * (st + i) + 1] += a[2 * i + 1] * e * gr;
  }
  return st + ref;
}

function wav(file, a) {
  const h = Buffer.alloc(44), d = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  h.write("RIFF", 0); h.writeUInt32LE(36 + d.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 8, 28);
  h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write("data", 36); h.writeUInt32LE(d.length, 40);
  writeFileSync(file, Buffer.concat([h, d]));
}

function main(cuesPath) {
  const base = path.dirname(path.resolve(cuesPath));
  const rel = (p) => path.resolve(base, home(p));
  const c = JSON.parse(readFileSync(cuesPath, "utf8"));
  if (!(c.duration > 0)) throw new Error(`"duration" (seconds) is required`);
  const fps = c.fps ?? 30, out = rel(c.out ?? "."), N = Math.round(c.duration * SR);
  mkdirSync(out, { recursive: true });
  for (const q of c.cues ?? []) if (q.file) q.file = rel(q.file);

  const bus = new Float32Array(N * 2), report = [];
  for (const q of c.cues ?? []) {
    const at = place(bus, q, fps);
    report.push(`${(at / SR).toFixed(3)}s  f${Math.round((at / SR) * fps)}  ${q.align ?? "onset"}  ${q.gain ?? -18} dB  ${path.basename(q.file)}`);
  }
  const sfx = path.join(out, "sfx.wav"), mix = path.join(out, "mix.wav");
  wav(sfx, bus);

  // Voice + music ducked under the voice + SFX, then loudness to -14 LUFS / -1 dBTP.
  const ins = ["-i", sfx], parts = [];
  let k = 1, voice = null;
  if (c.voice) { ins.push("-i", rel(c.voice)); voice = k++; }
  if (c.music) {
    const m = c.music;
    ins.push("-ss", String(m.offset ?? 0), "-i", rel(m.file));
    const mi = k++;
    parts.push(`[${mi}:a]aresample=${SR},volume=${m.gain ?? -9}dB,afade=t=in:d=0.4[mus]`);
    if (voice != null) {
      parts.push(`[${voice}:a]aresample=${SR},asplit[vo][vk]`);
      const ratio = Math.min(20, Math.max(1, db(m.duck ?? 7)));
      parts.push(`[mus][vk]sidechaincompress=threshold=0.03:ratio=${ratio.toFixed(2)}:attack=30:release=250[mb]`);
    } else parts.push(`[mus]anull[mb]`);
  } else if (voice != null) parts.push(`[${voice}:a]aresample=${SR}[vo]`);
  const layers = ["[0:a]", voice != null ? "[vo]" : "", c.music ? "[mb]" : ""].filter(Boolean);
  parts.push(`${layers.join("")}amix=inputs=${layers.length}:normalize=0,atrim=0:${c.duration},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=${SR}[m]`);
  ff([...ins, "-filter_complex", parts.join(";"), "-map", "[m]", "-c:a", "pcm_s24le", mix]);

  let video = null;
  if (c.video) {
    video = path.join(out, path.basename(c.video).replace(/\.\w+$/, "") + "_sfx.mp4");
    ff(["-i", rel(c.video), "-i", mix, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", video]);
  }
  writeFileSync(path.join(out, "cues_report.txt"), report.join("\n") + "\n");
  console.log(`${report.length} cues → ${sfx}\nmix → ${mix}${video ? `\nvideo → ${video}` : ""}\nNext: earshot critique ${video ?? mix}`);
}

const arg = process.argv[2];
if (arg && import.meta.url.endsWith(path.basename(process.argv[1] ?? ""))) {
  try { main(arg); } catch (e) { console.error(`fw-sfx: ${e.message}`); process.exit(1); }
} else if (!arg && process.argv[1]?.endsWith("fw-sfx.mjs")) {
  console.error("usage: node fw-sfx.mjs <cues.json>"); process.exit(2);
}
