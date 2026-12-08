import { readFileSync } from "node:fs";
import path from "node:path";

// MotionSmith's own engine-independent tools. Guides here are served live through get_guide
// (like an engine's reference docs); scripts ship inside every engine bundle under framewright/.
const DIR = path.join(process.cwd(), "shared", "framewright-tools");

export const SHARED_GUIDES: Record<string, string> = {
  "framewright/export.md": "export.md",
  "framewright/setup.md": "setup.md",
  "framewright/voice.md": "voice.md",
  "framewright/person-cutout.md": "person-cutout.md",
};

// Read only when the work reaches them (engine instructions route there), so they cost nothing up front.
export const ROUTED_GUIDES: Record<string, string> = {
  "framewright/sfx.md": "sfx.md",
};

// Bump when setup.md asks for something new: every user's AI then runs the checklist again.
export const SETUP_VERSION = 3;

export const SHARED_SCRIPTS: Record<string, string> = {
  "framewright/fw-export.mjs": "fw-export.mjs",
  "framewright/fw-sfx.mjs": "fw-sfx.mjs",
};

export function readSharedFile(file: string): Buffer {
  return readFileSync(path.join(DIR, file));
}
