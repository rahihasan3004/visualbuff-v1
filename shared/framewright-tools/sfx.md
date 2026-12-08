# {{BRAND}} SFX skill: picture-locked sound design

Use for every video that gets sound effects. You can't hear, so this works by numbers: plan cues from the picture,
build the soundtrack with `framewright/fw-sfx.mjs` (in the local bundle), then let earshot listen for you.
Which sound fits which movement, levels and genre density: get_sound_guide (call it once, before step 2).
Before step 1, make sure the sound kit is on this computer: earshot in `~/.framewright/earshot` and every starter sound
from get_sound_guide in `~/.framewright/sfx`. If either is missing, install it first (all starter sounds, not a few).

## 1. Pick a mix style before placing anything
| Style | When | How |
|---|---|---|
| A tempo-locked | music with a clear pulse, tight promo | quantise every pop/tick to the 1/8 or 1/16 beat grid |
| B beat-led cuts | punchy ad, heavy bass | cut on the beat, sub hit 1 frame before the cut, drop out on text swaps |
| C picture-locked | SaaS/UI, explainer, ambient music | place by visual event, ignore the beat |
| D tension/release | cinematic reveal | 0.3-0.6 s silence, 0.6-1.2 s riser, loudest hit on the reveal |
| E SFX only | no music | bright pings + air whooshes, 0.3-1 s silence between hits |
| F morph sequence | no cuts, one shape morphs | soft sub pulse per step, hardest hit on the final expand |

## 2. Cue list from the picture (measured on 36 cuts in 10 pro films)
List every visual event with its frame (from the composition's timeline, not by guessing). Then per event:
- pops, ticks, clicks: the frame the move *arrives*, 0 to +3 frames. `align: "onset"`.
- whooshes: their peak on the cut or fastest point; the sound leads 2-10 frames. `align: "peak"`.
- risers: end exactly on the hit. Reverse a decaying sound to make one: `reverse: true, align: "end"`.
- sub/impact: -4 to +3 frames of a hard cut; logo hits on the frame the logo *finishes*.
- hero moments: stack 2-3 layers (air whoosh + shimmer + low hit) at the same time.
- 0.15-0.4 s of silence before the biggest reveal and when one line of text replaces another (max once per 8-10 s).
- sequences: one cue per item, `rate` +0.03 per step (rising pitch), never one long "multi-pop" file.
- loudest moment = the most important one; everything else 5-8 dB lower.
- typing: one style per film: one tick per line, ticks on the beat grid, or a rising-pitch run for one hero line.
- end: sub boom in the last 3 frames, or a clean silent tail for loops.
Check each picked file before using it: `earshot describe file.wav` (names lie; ripped files can contain voices).

## 3. Build it
Write `audio/cues.json` (the format is at the top of `fw-sfx.mjs`; `gain` is dB after normalising to -1 dBFS:
UI -24..-18, whoosh -16..-10, hero hit -8..-4), then run:
`node <bundle>/framewright/fw-sfx.mjs audio/cues.json`
It aligns each sound sample-accurately, ducks music under the voice, masters to -14 LUFS / -1.5 dBTP and writes
`sfx.wav` (stem), `mix.wav`, `<video>_sfx.mp4` and `cues_report.txt` (landed time + frame per cue).
Need a sound nobody has: `earshot sfx render <id> -o x.wav --dur 0.8 --apex 0.32` (aims its peak; `earshot sfx list`).

## 4. Let earshot listen (required)
`earshot critique <video>_sfx.mp4`, then fix its FIX FIRST list and the visual events it says get no sound
(or keep one as a deliberate silence), rebuild and critique again. Stop at "launch-grade" with no critical or major
issues, or after 3 rounds. Tell the user the verdict and the 2-3 timestamps worth listening to.
earshot is required. If it isn't installed, install it now with the commands in get_sound_guide (no need to ask;
tell the user it's a one-time ~2 GB download) and don't deliver sound that earshot hasn't critiqued. Only if the install
fails twice: tell the user, check loudness with `ffmpeg -i out.mp4 -af ebur128 -f null -` and stills at every cue frame.

Deliver `mix` inside the final MP4 and keep `sfx.wav` + `cues.json` so the user can rebalance or export later.
