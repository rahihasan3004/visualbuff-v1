# {{BRAND}} person cut-out (rembg)

Use this whenever an effect needs the person separated from the background: text or graphics **behind** the speaker,
subject cut-out effects, blurring or replacing the background, a glow or outline around the person. It runs free on the
user's computer (no account, no upload). Install it yourself the first time; the user does nothing.

## 1. Install (once)

Use the {{BRAND}} Python from the setup checklist (`~/.framewright/venv/bin/python`, Windows
`~\.framewright\venv\Scripts\python.exe`; written as `PY` below). Check first: `PY -c "import rembg"`. If that fails:

```
PY -m pip install "rembg[cli]" onnxruntime
```

Optional GPU speed-up: Windows with any DirectX 12 GPU (AMD, Intel, NVIDIA) → `PY -m pip uninstall -y onnxruntime` then
`PY -m pip install onnxruntime-directml`; NVIDIA on Linux → `onnxruntime-gpu`. If the GPU build fails, go back to
`onnxruntime` (CPU works, just slower).

Download the person model once (about 170 MB, saved in `~/.u2net`):

```
PY -c "from rembg import new_session; new_session('u2net_human_seg')"
```

Models: `u2net_human_seg` for people (default); `birefnet-portrait` for cleaner hair edges (slower, larger);
`u2net` / `isnet-general-use` for objects that aren't people.

## 2. Cut the person out of a clip

Only process the frames the effect needs (e.g. the 2-4 s where the word sits behind the speaker), not the whole video.

```
mkdir -p cut/frames cut/matte
ffmpeg -ss <start> -t <duration> -i input.mp4 -vf fps=30 cut/frames/%05d.png
PY -c "import sys,glob,os; from rembg import new_session, remove; from PIL import Image; s=new_session('u2net_human_seg'); [remove(Image.open(f), session=s, only_mask=True, post_process_mask=True).save(os.path.join('cut/matte', os.path.basename(f))) for f in sorted(glob.glob('cut/frames/*.png'))]"
```

`cut/matte/*.png` are black-and-white masks (white = person). For a transparent cut-out instead, drop `only_mask=True`
(gives RGBA PNGs), or turn the masks into a ProRes 4444 clip with alpha:

```
ffmpeg -framerate 30 -i cut/frames/%05d.png -framerate 30 -i cut/matte/%05d.png -filter_complex "[0][1]alphamerge" -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le cut/person.mov
```

Smooth flicker between frames before using the masks: `ffmpeg -i cut/matte/%05d.png -vf "tmix=frames=3,gblur=sigma=1.5" cut/matte_s/%05d.png`.

## 3. Use it in the video

Layer order for "text behind the person": **original frame → text/graphics → person cut-out (same frame) on top**.
In a browser-rendered scene, draw the frame as the background, the text above it, and the matching RGBA cut-out PNG
above the text. With FFmpeg: `[bg][text]overlay[t];[t][person]overlay` using `cut/person.mov`.

## Rules

- Check 3-4 frames by eye (`cut/matte`) before rendering: hands, hair and fast motion are where masks fail. If edges look
  bad, try `birefnet-portrait`, or keep the text away from the problem area.
- Keep the text partly visible: the person may cover at most about a third of the word.
- Never upload the user's footage anywhere for this; it all runs locally.
- If install fails twice, tell the user plainly and use a version of the effect without the cut-out (text beside the
  person instead of behind).
