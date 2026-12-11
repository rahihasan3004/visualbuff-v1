#!/usr/bin/env node
// VisualBuff Companion: a local stdio MCP server for AI apps (like Claude Desktop) that
// can't run commands themselves. It proxies the VisualBuff engine tools from the website
// and adds file + command tools scoped to one workspace folder.

import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { unzipSync } from "fflate";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";

const VERSION = "1.3.0";
// VISUALBUFF_* is the new name; the old FRAMEWRIGHT_* names still work for existing setups.
const env = (name) => process.env[`VISUALBUFF_${name}`] ?? process.env[`FRAMEWRIGHT_${name}`] ?? "";
const SITE = env("URL").replace(/\/$/, "");
const API_KEY = env("API_KEY");
const WORKSPACE = resolve(env("WORKSPACE") || join(homedir(), "VisualBuff"));
const FW_HOME = join(homedir(), ".framewright");
const ENGINES_DIR = resolve(env("ENGINES_DIR") || join(FW_HOME, "engines"));
const ASSETS_DIR = resolve(env("ASSETS_DIR") || join(FW_HOME, "assets"));
const MAX_OUTPUT = 30_000;
const MAX_DOWNLOAD = 500 * 1024 * 1024;

mkdirSync(WORKSPACE, { recursive: true });
mkdirSync(ENGINES_DIR, { recursive: true });
mkdirSync(ASSETS_DIR, { recursive: true });

const text = (t, isError = false) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });

// ---------- Remote VisualBuff tools ----------

let remote = null;
async function remoteClient() {
  if (remote) return remote;
  if (!SITE) throw new Error("VISUALBUFF_URL is not set in the companion's env.");
  if (!API_KEY) throw new Error(`VISUALBUFF_API_KEY is not set. Create one at ${SITE}/dashboard and add it to the companion's env.`);
  const client = new Client({ name: "visualbuff-companion", version: VERSION });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${SITE}/api/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${API_KEY}` } },
    }),
  );
  remote = client;
  return client;
}

async function callRemote(name, args = {}) {
  try {
    const client = await remoteClient();
    return await client.callTool({ name, arguments: args });
  } catch (err) {
    remote = null;
    return text(`Could not reach VisualBuff (${SITE}): ${err.message}`, true);
  }
}

const remoteText = (res) => res.content?.map((c) => c.text ?? "").join("\n") ?? "";

// ---------- Path safety ----------

function inside(root, p) {
  const rel = relative(root, p);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

// Resolves symlinks so a link inside the workspace cannot point outside it. A path that does not exist yet
// (a new file) is resolved through its parent folder.
function realPath(p) {
  try {
    return realpathSync(p);
  } catch {
    try {
      return join(realpathSync(dirname(p)), basename(p));
    } catch {
      return p;
    }
  }
}

// The allowed roots are resolved once; their own real paths are what a symlinked target is checked against.
const REAL_WORKSPACE = realPath(WORKSPACE);
const REAL_ENGINES = realPath(ENGINES_DIR);
const REAL_ASSETS = realPath(ASSETS_DIR);

// Relative paths resolve against the workspace. Reads may also target installed engines and packs.
function resolvePath(p, { write = false } = {}) {
  const full = resolve(isAbsolute(p) ? p : join(WORKSPACE, p));
  const real = realPath(full);
  if (inside(REAL_WORKSPACE, real)) return full;
  if (!write && (inside(REAL_ENGINES, real) || inside(REAL_ASSETS, real))) return full;
  throw new Error(`Path is outside the allowed folders. Workspace: ${WORKSPACE}${write ? "" : `; read-only: ${ENGINES_DIR}, ${ASSETS_DIR}`}`);
}

// ---------- Commands ----------

const jobs = new Map();
// Finished jobs are kept only briefly: a long session would otherwise hold every command's output forever.
const JOB_TTL_MS = 60 * 60_000;
const MAX_JOBS = 10;

function pruneJobs() {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (job.done && now - (job.endedAt ?? job.startedAt) > JOB_TTL_MS) jobs.delete(id);
  }
  // Map keeps insertion order, so the oldest finished job goes first.
  for (const job of jobs.values()) {
    if (jobs.size <= MAX_JOBS) break;
    if (job.done) jobs.delete(job.id);
  }
}

function prunePendingCommands() {
  const now = Date.now();
  for (const [id, p] of pendingCommands) {
    if (now - p.at > CONFIRM_TTL_MS) pendingCommands.delete(id);
  }
}

function tail(s) {
  return s.length > MAX_OUTPUT ? `…[${s.length - MAX_OUTPUT} chars truncated]…\n${s.slice(-MAX_OUTPUT)}` : s;
}

// Commands that are risky require confirmation before they run. Safe commands run immediately.
const DANGEROUS = [
  { re: /\brm\s+(?:-[a-zA-Z]+\s+)+(?:\/|~|\*)/, why: "it deletes from the file system root" },
  { re: /\brm\s+(-[a-zA-Z]+\s+)*-[a-zA-Z]*r/i, why: "it recursively deletes files or folders" },
  { re: /\bRemove-Item\b/i, why: "it deletes files or folders" },
  { re: /\bri\b/i, why: "it deletes files or folders" },
  // Any del/erase: without /s /q a simple check is bypassed, so all of them are refused.
  { re: /\b(?:del|erase)\b/i, why: "it deletes files or folders" },
  { re: /\bmkfs(?:\.\w+)?\b/, why: "it formats a disk" },
  { re: /\bdd\b[^\n]*\bof=\/dev\//, why: "it writes raw data to a disk" },
  { re: /\bformat\s+[a-z]:/i, why: "it formats a disk" },
  { re: /\b(?:rd|rmdir)\b(?=[^\n]*\/s\b)(?=[^\n]*\/q\b)/i, why: "it force-deletes a folder tree" },
  { re: /\bdiskpart\b/i, why: "it can wipe a disk" },
  { re: /\bshutdown\b/i, why: "it turns the computer off" },
  // Piping a download into a shell runs code from the internet with no review.
  { re: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh|dash)\b/i, why: "it runs a script downloaded from the internet" },
  { re: /\bchmod\s+(?:-R\s+)?0?777\b/i, why: "it makes files open to everyone" },
  { re: /\bsudo\b/i, why: "it asks for administrator rights" },
  { re: /\bsu\b/i, why: "it switches to another user" },
  { re: /\bkill\b[^\n]*(?:-9\b|-KILL\b)/i, why: "it force-stops a process" },
  { re: /\btaskkill\b/i, why: "it force-stops a process" },
  { re: /\bpkill\b/i, why: "it force-stops a process" },
  { re: /\bpython(?:3)?\s+-c\b/i, why: "it runs inline Python code" },
  { re: /\bnode\s+-e\b/i, why: "it runs inline Node code" },
  { re: /\bperl\s+-e\b/i, why: "it runs inline Perl code" },
  { re: /\bgit\s+clean\b/i, why: "it removes untracked files" },
  { re: /\bcipher\b/i, why: "it can wipe or encrypt data" },
  { re: /\bvssadmin\b/i, why: "it manages shadow copies" },
  { re: /\bmv\b/i, why: "it moves or renames files" },
  { re: /\btruncate\b/i, why: "it empties files" },
  { re: /\bdoas\b/i, why: "it asks for administrator rights" },
  { re: /\bpkexec\b/i, why: "it asks for administrator rights" },
  { re: /\breboot\b/i, why: "it restarts the computer" },
  { re: /\bpoweroff\b/i, why: "it turns the computer off" },
  { re: /\b(?:bash|sh|powershell|cmd)\b/i, why: "it spawns a nested shell" },
];

const normalize = (s) => s.trim().replace(/\s+/g, " ");

function dangerousReason(command) {
  for (const d of DANGEROUS) if (d.re.test(command)) return d.why;
  return null;
}

// Dangerous commands return confirmation_required with a request_id and run only via confirm_command.
// Safe commands run immediately through executeCommand.
const CONFIRM_TTL_MS = 5 * 60_000;
const pendingCommands = new Map();

// Strict allowlist: AI-authored commands must never see this process's tokens (the API key stays here).
const PASSTHROUGH_ENV = ["PATH", "PATHEXT", "SystemRoot", "COMSPEC", "HOME", "USERPROFILE", "TMP", "TEMP", "LANG"];
function commandEnv() {
  const env = {};
  for (const key of PASSTHROUGH_ENV) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  for (const [key, value] of Object.entries(process.env)) {
    const ours = key.startsWith("VISUALBUFF_") || key.startsWith("FRAMEWRIGHT_");
    if (ours && !key.endsWith("_API_KEY") && value !== undefined) env[key] = value;
  }
  return env;
}

function startProcess(command, cwd) {
  // The API key stays in this process; commands the AI runs never see it.
  const env = commandEnv();
  const child = spawn(command, {
    cwd,
    shell: process.platform === "win32" ? "powershell.exe" : "/bin/bash",
    env,
    windowsHide: true,
  });
  const job = { id: randomUUID().slice(0, 8), command, cwd, output: "", exitCode: null, done: false, startedAt: Date.now(), endedAt: null, child };
  const append = (d) => {
    job.output += d.toString();
    if (job.output.length > MAX_OUTPUT * 4) job.output = job.output.slice(-MAX_OUTPUT * 2);
  };
  child.stdout.on("data", append);
  child.stderr.on("data", append);
  job.finished = new Promise((res) => {
    child.on("close", (code) => {
      job.exitCode = code;
      job.done = true;
      job.endedAt = Date.now();
      res();
    });
    child.on("error", (e) => {
      append(`\n${e.message}`);
      job.exitCode = -1;
      job.done = true;
      job.endedAt = Date.now();
      res();
    });
  });
  jobs.set(job.id, job);
  pruneJobs();
  return job;
}

function jobReport(job) {
  const secs = ((Date.now() - job.startedAt) / 1000).toFixed(1);
  const state = job.done ? `exit code ${job.exitCode}` : `still running (${secs}s)`;
  return `[job ${job.id}] ${state}\n$ ${job.command}\n${tail(job.output) || "(no output)"}`;
}

async function executeCommand({ command, cwd, background, timeout_seconds }) {
  let dir;
  try {
    dir = resolvePath(cwd ?? ".", { write: true });
    mkdirSync(dir, { recursive: true });
  } catch (e) {
    return text(e.message, true);
  }
  const job = startProcess(command, dir);
  if (background) return text(`Started job ${job.id} in ${dir}. Poll with job_status.`);
  const secs = timeout_seconds ?? 120;
  const timedOut = await Promise.race([
    job.finished.then(() => false),
    new Promise((r) => setTimeout(() => r(true), secs * 1000)),
  ]);
  if (timedOut) return text(`${jobReport(job)}\n\nStill running after ${secs}s; it continues as job ${job.id}. Poll with job_status.`);
  return text(jobReport(job), job.exitCode !== 0);
}

// ---------- Server ----------

const server = new McpServer(
  { name: "visualbuff-companion", version: VERSION },
  {
    instructions: `VisualBuff Companion. FIRST, whenever the user wants a video (new, resumed or a fix), call start_project with their idea before anything else; its instructions direct the rest (project folder, computer setup with get_setup/finish_setup, styles, effects, sounds, assets, voice). Read reference/*.md files with get_guide. Install engine scripts with install_engine and packs with get_assets.
When the user gives a video link as a reference, download it with download_video.
Work inside the workspace folder ${WORKSPACE}: create one subfolder per video project. Use write_file/read_file/list_files for files and run_command for terminal commands (PowerShell on Windows, bash elsewhere).
For long renders pass background=true and poll with job_status. Installed engines live in ${ENGINES_DIR} and resource packs in ${ASSETS_DIR} (both read-only).`,
  },
);

server.registerTool(
  "list_engines",
  { title: "List video engines", description: "List VisualBuff video engines.", inputSchema: {}, annotations: { readOnlyHint: true } },
  async () => callRemote("list_engines"),
);

server.registerTool(
  "start_project",
  {
    title: "Start a video project",
    description: "Start a new video: picks the best engine for the brief and returns its instructions.",
    inputSchema: {
      brief: z.string().min(3).max(4000).describe("The user's idea, format, length, style and references, summarised"),
      engine: z.string().optional().describe("Engine slug to force; omit to auto-select"),
      style: z.string().optional().describe("Style id from list_styles, if the user chose one"),
    },
  },
  async (args) => {
    const res = await callRemote("start_project", args);
    if (res.isError) return res;
    return text(
      `${remoteText(res)}\n\n---\nCompanion notes: install the engine with install_engine (not get_scripts) and packs with get_assets. ` +
        `When you ask for the project folder, it must be inside ${WORKSPACE} (suggest ${WORKSPACE}/<project-name>). Use download_file for links from get_style.`,
    );
  },
);

server.registerTool(
  "get_guide",
  {
    title: "Read an engine guide",
    description: "Read one of the engine's reference guides, e.g. reference/visual-design.md.",
    inputSchema: { engine: z.string(), path: z.string() },
    annotations: { readOnlyHint: true },
  },
  async (args) => callRemote("get_guide", args),
);

server.registerTool(
  "account_status",
  { title: "Account status", description: "Show the user's subscription, voice provider and setup state.", inputSchema: {}, annotations: { readOnlyHint: true } },
  async () => callRemote("account_status"),
);

// Library, setup and voice tools are answered by the site; the Companion just passes them through.
const passThrough = (name, title, description, inputSchema, readOnly = true) =>
  server.registerTool(name, { title, description, inputSchema, ...(readOnly ? { annotations: { readOnlyHint: true } } : {}) }, async (args) =>
    callRemote(name, args),
  );

passThrough("list_styles", "List styles", "List the video styles (look recipes). Optional filter by tag or word.", { tag: z.string().max(60).optional() });
passThrough(
  "get_style",
  "Load a style",
  "Load one style: style.json, recipe.md and its contact sheet. Build the video in exactly that look. Save its files with download_file.",
  { id: z.string().min(1).max(80) },
);
passThrough("get_setup", "Computer setup checklist", "The one-time setup checklist for this computer. Install everything with run_command, then call finish_setup.", {});
passThrough("finish_setup", "Finish computer setup", "Report that the setup checklist is done on this computer.", { summary: z.string().min(2).max(1000) }, false);
passThrough(
  "list_effects",
  "List effects",
  "Named motion and editing effects (text behind the subject, glass graph card, freeze frame…) with build instructions, timings and sounds.",
  { category: z.enum(["text", "data", "camera", "subject", "transition", "ui", "look", "other"]).optional(), tag: z.string().max(60).optional() },
);
passThrough("get_effect", "Read an effect", "Read one effect recipe: look, build steps, frame timings and sounds.", { id: z.string().min(1).max(80) });
passThrough(
  "get_sound_guide",
  "Sound guide",
  "Read before adding any sound effect: which sound fits which movement, timing, levels. Gives the commands to install the free starter sounds into ~/.framewright/sfx.",
  {},
);
passThrough(
  "find_sounds",
  "Find free sounds",
  "Search free CC0 sound effects when the starter sounds have nothing that fits.",
  { query: z.string().min(2).max(80), max_seconds: z.number().min(0.2).max(60).optional() },
);
passThrough("get_voice", "Voice-over", "How to make the voice-over: ElevenLabs only.", {});

const PACK_CATEGORIES = ["sfx", "fonts", "resources", "textures", "lottie", "other"];
const VIDEO_TYPES = ["saas", "explainer", "vox", "talking-head"];

passThrough("list_assets", "List fonts and resource packs", "Browse the fonts and resource packs in the user's plan. Choose here, then call get_assets with the slugs.", {
  category: z.enum(PACK_CATEGORIES).optional().describe("Only packs of this kind"),
  video_type: z.enum(VIDEO_TYPES).optional().describe("Only packs suited to this kind of video"),
  query: z.string().optional().describe("Words to match, e.g. 'Inter', 'vintage maps'"),
});

server.registerTool(
  "get_assets",
  {
    title: "Install resource packs",
    description:
      `Installs fonts and resource packs chosen with list_assets. Downloads each pack once into ${ASSETS_DIR} ` +
      "(new versions replace old ones) and returns the folders. Copy what a project uses into its assets/ folder.",
    inputSchema: {
      category: z.enum(PACK_CATEGORIES).optional().describe("Only packs of this kind"),
      slugs: z.array(z.string()).optional().describe("Pack slugs from list_assets"),
    },
  },
  async ({ category, slugs }) => {
    const res = await callRemote("get_assets", { ...(category ? { category } : {}), ...(slugs ? { slugs } : {}) });
    if (res.isError) return res;
    const packs = res.structuredContent?.packs;
    if (!Array.isArray(packs)) return res;
    if (!packs.length) return text("No resource packs are published yet.");
    const lines = [];
    for (const p of packs) {
      const home = resolve(ASSETS_DIR, String(p.slug));
      const dir = join(home, `v${Number(p.version)}`);
      if (!inside(ASSETS_DIR, home) || home === ASSETS_DIR) continue;
      const about = `${p.name} (${p.category})${p.description ? `: ${p.description}` : ""}`;
      if (existsSync(join(dir, ".installed"))) {
        lines.push(`- ${dir}\n  ${about}`);
        continue;
      }
      try {
        const dl = await fetch(p.url, { signal: AbortSignal.timeout(30 * 60_000) });
        if (!dl.ok) throw new Error(`download failed (${dl.status})`);
        const files = unzipSync(new Uint8Array(await dl.arrayBuffer()));
        let n = 0;
        for (const [name, data] of Object.entries(files)) {
          if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
          const out = resolve(dir, name);
          if (!inside(dir, out)) continue; // never let a ZIP entry escape the pack folder
          mkdirSync(dirname(out), { recursive: true });
          writeFileSync(out, data);
          n++;
        }
        writeFileSync(join(dir, ".installed"), JSON.stringify({ slug: p.slug, version: p.version, files: n, at: new Date().toISOString() }));
        // Older versions of the same pack are no longer needed.
        for (const old of readdirSync(home)) if (old !== `v${p.version}` && /^v\d+$/.test(old)) rmSync(join(home, old), { recursive: true, force: true });
        lines.push(`- ${dir} (just installed, ${n} files)\n  ${about}`);
      } catch (e) {
        lines.push(`- ${p.slug}: couldn't install (${e.message}). Try get_assets again later.`);
      }
    }
    return text(
      `Resource packs in ${ASSETS_DIR} (list_files / read_file can read them; copy files into the project's assets/ folder with run_command):\n` +
        `${lines.join("\n")}\n\nRecord each file you use in the asset manifest as "pack <name>".`,
    );
  },
);

// yt-dlp from the setup checklist's Python environment, or from PATH.
function ytDlp() {
  const venv = join(FW_HOME, "venv", process.platform === "win32" ? join("Scripts", "yt-dlp.exe") : join("bin", "yt-dlp"));
  return existsSync(venv) ? venv : "yt-dlp";
}

server.registerTool(
  "download_video",
  {
    title: "Download a reference video",
    description:
      "Download a video from a link (YouTube, TikTok, Instagram, X, Vimeo and most other sites) into the workspace with yt-dlp, as a private reference for the user's project. " +
      "Don't use downloaded footage in the final video unless the user owns it or has the rights.",
    inputSchema: {
      url: z.string().url(),
      folder: z.string().default("refs").describe("Destination folder inside the workspace, e.g. my-video/refs"),
      name: z.string().max(80).optional().describe("File name without extension; default: the video's title"),
      max_height: z.number().int().min(144).max(4320).default(1080),
    },
  },
  async ({ url, folder, name, max_height }) => {
    if (!/^https?:\/\//i.test(url)) return text("Only http(s) links can be downloaded.", true);
    let dir;
    try {
      dir = resolvePath(folder, { write: true });
      mkdirSync(dir, { recursive: true });
    } catch (e) {
      return text(e.message, true);
    }
    const stem = name ? name.replace(/[^\w .()-]+/g, "_").trim() || "reference" : "%(title).80B";
    const args = [
      "--no-playlist",
      "--no-simulate",
      "-f",
      `bv*[height<=${max_height}]+ba/b[height<=${max_height}]/b`,
      "--merge-output-format",
      "mp4",
      "--print",
      "after_move:filepath",
      "-o",
      join(dir, `${stem}.%(ext)s`),
      url,
    ];
    return new Promise((done) => {
      execFile(ytDlp(), args, { windowsHide: true, timeout: 20 * 60_000, maxBuffer: 8 << 20 }, (err, stdout, stderr) => {
        if (err) {
          const missing = err.code === "ENOENT";
          return done(
            text(
              missing
                ? "yt-dlp isn't installed yet. Run the setup checklist (get_setup, step 4) and try again."
                : `yt-dlp failed: ${(stderr || err.message).trim().split("\n").slice(-6).join("\n")}`,
              true,
            ),
          );
        }
        const file = stdout.trim().split(/\r?\n/).pop();
        done(text(`Saved ${file}\nUse it as a private reference (analysis, timing, look) for this project.`));
      });
    });
  },
);

server.registerTool(
  "download_file",
  {
    title: "Download a file",
    description: "Download a URL (e.g. a style's font or sound from get_style) into the workspace, for example <project>/assets/style/clean-premium-saas/fonts/Satoshi.otf.",
    inputSchema: { url: z.string().url(), path: z.string().describe("Destination inside the workspace") },
  },
  async ({ url, path }) => {
    try {
      if (!/^https:\/\//.test(url)) return text("Only https URLs can be downloaded.", true);
      const dest = resolvePath(path, { write: true });
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) return text(`Download failed: ${res.status}`, true);
      // Check the declared size first, then stream with a hard cap, so a huge file can't be buffered into memory.
      const declared = Number(res.headers.get("content-length"));
      if (declared && declared > MAX_DOWNLOAD) return text("File is larger than 500 MB.", true);
      const chunks = [];
      let total = 0;
      const reader = res.body?.getReader();
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.length;
          if (total > MAX_DOWNLOAD) {
            await reader.cancel();
            return text("File is larger than 500 MB.", true);
          }
          chunks.push(Buffer.from(value));
        }
      } else {
        const rest = Buffer.from(await res.arrayBuffer());
        if (rest.length > MAX_DOWNLOAD) return text("File is larger than 500 MB.", true);
        chunks.push(rest);
        total = rest.length;
      }
      const buf = Buffer.concat(chunks, total);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
      return text(`Saved ${buf.length} bytes to ${dest}`);
    } catch (e) {
      return text(e.message, true);
    }
  },
);

server.registerTool(
  "install_engine",
  {
    title: "Install engine scripts",
    description: "Download and unpack an engine's local helper bundle (scripts, templates). Returns the engine folder to use as <skill>.",
    inputSchema: { engine: z.string().describe("Engine slug") },
  },
  async ({ engine }) => {
    const res = await callRemote("get_scripts", { engine });
    if (res.isError) return res;
    const body = remoteText(res);
    const url = body.match(/https?:\/\/\S+\/api\/bundle\/\S+?(?=["\s]|$)/)?.[0];
    const version = body.match(/ v([0-9A-Za-z.+-]+)\./)?.[1] ?? "latest";
    if (!url) return text("VisualBuff did not return a download link.", true);

    const target = join(ENGINES_DIR, engine, version);
    const root = join(target, engine);
    // Re-download when the bundle predates a shared tool (e.g. the exporter) so older installs pick it up.
    if (existsSync(join(root, "FRAMEWRIGHT.txt")) && existsSync(join(root, "framewright", "fw-export.mjs"))) {
      return text(`Already installed. Engine folder (<skill>): ${root}`);
    }

    const dl = await fetch(url);
    if (!dl.ok) return text(`Download failed: ${dl.status} ${await dl.text()}`, true);
    const files = unzipSync(new Uint8Array(await dl.arrayBuffer()));
    for (const [name, data] of Object.entries(files)) {
      if (name.endsWith("/")) continue;
      const out = resolve(target, name);
      if (!inside(target, out)) continue; // never let a ZIP entry escape the target folder
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, data);
    }
    return text(`Installed ${engine} v${version}. Engine folder (<skill>): ${root}`);
  },
);

server.registerTool(
  "list_files",
  {
    title: "List files",
    description: "List a folder in the workspace (or an installed engine). Relative paths are inside the workspace.",
    inputSchema: { path: z.string().default(".").describe("Folder path"), depth: z.number().int().min(1).max(4).default(1) },
    annotations: { readOnlyHint: true },
  },
  async ({ path, depth }) => {
    try {
      const root = resolvePath(path);
      const lines = [];
      const walk = (dir, level) => {
        for (const name of readdirSync(dir).sort()) {
          if (lines.length > 500) return;
          const full = join(dir, name);
          const isDir = statSync(full).isDirectory();
          lines.push(`${"  ".repeat(level)}${name}${isDir ? sep : ""}`);
          if (isDir && level + 1 < depth && name !== "node_modules") walk(full, level + 1);
        }
      };
      walk(root, 0);
      return text(`${root}\n${lines.join("\n") || "(empty)"}`);
    } catch (e) {
      return text(e.message, true);
    }
  },
);

server.registerTool(
  "read_file",
  {
    title: "Read file",
    description: "Read a text file from the workspace or an installed engine.",
    inputSchema: { path: z.string() },
    annotations: { readOnlyHint: true },
  },
  async ({ path }) => {
    try {
      const full = resolvePath(path);
      const size = statSync(full).size;
      if (size > 2_000_000) return text(`File is ${size} bytes; too large to read as text.`, true);
      return text(readFileSync(full, "utf8"));
    } catch (e) {
      return text(e.message, true);
    }
  },
);

server.registerTool(
  "write_file",
  {
    title: "Write file",
    description: "Create or overwrite a text file inside the workspace. Parent folders are created.",
    inputSchema: { path: z.string(), content: z.string() },
  },
  async ({ path, content }) => {
    try {
      const full = resolvePath(path, { write: true });
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content, "utf8");
      return text(`Wrote ${Buffer.byteLength(content)} bytes to ${full}`);
    } catch (e) {
      return text(e.message, true);
    }
  },
);

server.registerTool(
  "run_command",
  {
    title: "Run command",
    description:
      "Run a terminal command (PowerShell on Windows, bash elsewhere) with its working directory inside the workspace. " +
      "Safe commands run immediately and return their output. Dangerous commands (rm -rf, sudo, format, mkfs, dd, shutdown, reboot, del /s /q, mv, truncate, shell interpreters, etc.) " +
      "require confirmation: this call returns a confirmation_required status with a request_id. " +
      "Show the proposed command to the user, wait for the user to reply \"yes\", then call confirm_command with that request_id. " +
      "The AI must never call confirm_command without the user's explicit yes. " +
      "Use background=true for renders or installs that may take more than a minute, then poll job_status.",
    inputSchema: {
      command: z.string().min(1),
      cwd: z.string().default(".").describe("Working directory, relative to the workspace"),
      background: z.boolean().default(false),
      timeout_seconds: z.number().int().min(1).max(600).default(120),
    },
  },
  async ({ command, cwd, background, timeout_seconds }) => {
    const danger = dangerousReason(command);
    if (danger) {
      const wanted = normalize(command);
      const requestId = randomUUID();
      pendingCommands.set(requestId, { command: wanted, rawCommand: command, cwd, background, timeout_seconds, at: Date.now() });
      prunePendingCommands();
      return text(
        `confirmation_required\nrequest_id: ${requestId}\ncommand: ${command}\ncwd: ${cwd}\n` +
          `⚠️ Dangerous command (${danger}): I am about to run \`${command}\` in ${cwd}. Reply "yes" to confirm, then call confirm_command with request_id "${requestId}".`,
      );
    }
    return executeCommand({ command, cwd, background, timeout_seconds });
  },
);

server.registerTool(
  "confirm_command",
  {
    title: "Confirm and run command",
    description:
      "Run a command that run_command proposed, after the user explicitly replied \"yes\". " +
      "Pass the request_id from the confirmation_required response. Never call this without the user's yes.",
    inputSchema: {
      request_id: z.string().min(1),
    },
  },
  async ({ request_id }) => {
    const pending = pendingCommands.get(request_id);
    if (!pending) {
      return text(`No pending command for request_id ${request_id}.`, true);
    }
    if (Date.now() - pending.at > CONFIRM_TTL_MS) {
      pendingCommands.delete(request_id);
      return text(`Confirmation expired for request_id ${request_id}.`, true);
    }
    pendingCommands.delete(request_id);
    return executeCommand({ command: pending.rawCommand, cwd: pending.cwd, background: pending.background, timeout_seconds: pending.timeout_seconds });
  },
);

server.registerTool(
  "job_status",
  {
    title: "Job status",
    description: "Check a background command's progress and output. Pass stop=true to terminate it.",
    inputSchema: { id: z.string(), stop: z.boolean().default(false) },
  },
  async ({ id, stop }) => {
    pruneJobs();
    const job = jobs.get(id);
    if (!job) return text(`No job ${id}. Known: ${[...jobs.keys()].join(", ") || "none"}`, true);
    if (stop && !job.done) {
      // On Windows killing the shell leaves ffmpeg/render children running, so kill the whole tree.
      if (process.platform === "win32" && job.child.pid) {
        execFile("taskkill", ["/pid", String(job.child.pid), "/f", "/t"], () => {});
      } else {
        job.child.kill();
      }
    }
    return text(jobReport(job));
  },
);

await server.connect(new StdioServerTransport());
console.error(`VisualBuff Companion ${VERSION} · site ${SITE} · workspace ${WORKSPACE}`);
