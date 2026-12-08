# Voice-over with ElevenLabs

Voice-overs are made with ElevenLabs only. Never use another TTS engine or a placeholder voice.

## 1. Get the rules and the generation method

Call `get_voice` before writing the final narration and before generating any voice-over. It returns the engine's
ElevenLabs voice-over rules (follow them) and one of two ways to generate:

- **Own API key saved on the site:** `get_voice` returns a private, time-limited signed link to the site's TTS proxy.
  POST JSON to it with `text`, `voice_id` and optional `model_id`, `output_format`, `voice_settings`,
  `previous_text` / `next_text`. The response is the audio file.
- **No saved key:** use the ElevenLabs connector in the user's AI app. If it isn't connected, ask the user to connect
  ElevenLabs in their AI app (Settings → Connectors) and wait. Never ask for an API key in chat.

## 2. Generate each line

Generate one file per narration line or beat, into `assets/vo/`, so timing stays editable. Each call uses the user's
ElevenLabs credits: generate each line once, check it, and only re-generate lines that are wrong.

- Check every file: `ffprobe` duration > 0 and roughly matches the line length. Re-generate lines that clip, mumble or
  mispronounce a brand name (spell it phonetically in `text`).
- If ElevenLabs fails (quota, key), stop and tell the user what failed; don't switch to another voice engine.

## 3. Use it

Treat the audio like any recorded voice-over: measure durations, fit the beats to them, then mix (voice on top, music
ducked under it). Record each file in the asset manifest as "ElevenLabs, voice <name>".
