import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usageEvents, users, type LibraryItem, type User } from "@/db/schema";
import { VIDEO_TYPES } from "./video-types";
import { getAccess, librarySummary, packFilter, PROJECT_TOOL, unlocked } from "./access";
import { baseUrl } from "./config";
import { readSharedFile, ROUTED_GUIDES, SETUP_VERSION, SHARED_GUIDES } from "./shared-tools";
import { getSettings } from "./settings";
import {
  BUNDLE_TTL_SECONDS,
  getPublishedEngine,
  listEngineFiles,
  listPublishedEngines,
  rankEngines,
  readEngineFile,
  signedBundleUrl,
} from "./engines";
import {
  fileBytes,
  filesOf,
  findPath,
  FILE_LINK_TTL,
  getItem,
  listItems,
  PACK_CATEGORIES,
  PACK_LABELS,
  paletteOf,
  SHELVES,
  signedFileUrl,
  soundGuide,
  type FileRef,
  type PackCategory,
} from "./library";
import { EFFECT_CATEGORIES, EFFECT_LABELS, getEffect, listEffects, type EffectCategory } from "./effects";
import { listVoices, MAX_TTS_CHARS, signedTtsUrl, TTS_LINK_TTL, usesElevenlabs, elevenlabsKeyOf, ELEVENLABS_MODEL } from "./voice";

type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
type ToolResult = { content: Content[]; isError?: boolean; structuredContent?: Record<string, unknown> };
const text = (t: string, isError = false): ToolResult => ({ content: [{ type: "text", text: t }], ...(isError ? { isError } : {}) });

// Contact sheets are sent to the AI as images. MCP responses go through a serverless function with a
// response size limit, so very large sheets are linked instead.
const MAX_INLINE_IMAGE = 1_500_000;
// Markdown notes shown in full by the first get_style answer. Claude cuts a tool answer at ~25k tokens
// (~100 KB) and style.json alone can be 30 KB, so the rest is read one note at a time with get_style(file).
const MAX_INLINE_NOTES = 40_000;
// get_assets returns one signed link per pack, so a wide request is sent to list_assets to choose first.
const MAX_PACK_LINKS = 12;

const serverInstructions = (brand: string) => `${brand} gives you everything to make expert-level videos that render on the user's own computer.
FIRST, whenever the user wants a video (new, resumed or a fix), call start_project with their idea before anything else, even before looking at styles, references or files. It picks the engine and returns its instructions. Before doing anything else, read those instructions to the end. Then follow them step by step, reading each guide with get_guide only at the step that names it (not all up front): they say when to ask for the project folder, create its full layout, set up the computer, and use every other tool.
Tools the instructions will send you to: get_setup / finish_setup (one-time computer setup; you install everything, the user does nothing), get_scripts (local helper bundle, once per engine version), list_styles / get_style (looks; get_style taste=[ids] shows taste frames the user named, e.g. "taste frame s012"), list_effects / get_effect (named effects), get_sound_guide / find_sounds (sound effects), list_assets / get_assets (fonts and resource packs: textures, archive images, maps, overlays, UI pieces), get_voice (voice-over: ElevenLabs only). If the ${brand} Companion MCP server is connected, use its install_engine and get_assets tools instead (they download once to ~/.framewright).
Every tool only offers what the user's plan includes. If something isn't in their plan, say so plainly, use an included alternative, and never try to get around the limit. account_status shows what the plan includes.
Do not save fetched instructions or guides to disk. Fetch each one once per chat: while it is still in this conversation, use that copy instead of calling the tool again (fetch again only in a new chat or after the conversation was summarized).
${EFFICIENCY}`;

// Every step re-sends the whole chat, and written text costs ~5x read text, so these save the user's
// usage. Reading, planning and checking frames stay untouched: that is where the quality comes from.
const EFFICIENCY = `Work efficiently, never at the cost of quality (this saves the user's usage limits):
- Never skip reading the instructions, guides, style or effects, planning, or checking rendered frames.
- Keep chat replies short: say what you did and what's next. Don't repeat plans, guides or code in chat; give the file path.
- When fixing a file, edit only the lines that change instead of rewriting the whole file. Don't re-read a file you just wrote.
- Send long command output (renders, ffmpeg, installs) to a log file and read only its end or the error lines.`;

async function logUsage(userId: string, tool: string, engineId: string | null, detail?: string) {
  await db.insert(usageEvents).values({ userId, tool, engineId, detail: detail?.slice(0, 500) });
}

function subscribeMessage() {
  return text(`This account has no active subscription. Ask the user to subscribe at ${baseUrl()}/pricing, then try again.`, true);
}

function fillShared(file: string, brand: string, companion: string) {
  return readSharedFile(file)
    .toString("utf8")
    .replaceAll("{{SITE_URL}}", baseUrl())
    .replaceAll("{{BRAND}}", brand)
    .replaceAll("{{COMPANION}}", companion)
    .replaceAll("{{SETUP_VERSION}}", String(SETUP_VERSION));
}

function remotePreamble(brand: string, slug: string, version: string, guides: string[]) {
  return `# ${brand} engine: ${slug} v${version}

MANDATORY FIRST: before you ask anything, touch a file or call another tool, read everything below to the end. Then load guides one step at a time: call get_guide for a guide only when the step you are on names it (or a task needs it), and read it fully then. Don't fetch guides up front.

You are running this engine through ${brand}. Path conventions in the instructions below:
- \`reference/<file>.md\` → call the get_guide tool with engine="${slug}" and that path. Do not look for it on disk.
- \`<skill>\` / the skill folder → the local helper bundle from get_scripts (or the Companion's install_engine), which contains scripts/, templates/ and LICENSE.md.
- \`LICENSE.md\` is in the local bundle.
- Computer setup: if \`~/.framewright/setup.json\` is missing on this computer or its "version" is below ${SETUP_VERSION}, call get_setup and finish it first.
- Look: if a ${brand} style was chosen, its style.json and recipe.md (get_style) override the engine's default look; keep to them.
- Taste frames: if the user named taste frame ids (e.g. "Main look: taste frame s012"), fetch exactly those with get_style(style, taste=[ids]) and lock them in TASTE.md §2; otherwise show 3-5 fitting frames from the style's taste library and let them pick, or send them to ${baseUrl()}/styles/<style> to pick visually.
- Fonts and resources (textures, archive images, maps, overlays, UI pieces): call list_assets to choose, then get_assets with those slugs (installed once in ~/.framewright/assets), before reaching for anything else.
- Sound effects: before placing any sound, read get_guide path "framewright/sfx.md" and follow it (it builds the soundtrack with framewright/fw-sfx.mjs and checks it with earshot).
- Plan limits: tools only offer what the user's plan includes. When one says something isn't in the plan, tell the user and use an included alternative.
- Voice-over: call get_voice and use what it says.
- Person cut-out (text or graphics behind the person, background blur/replace, subject cut-out effects): read get_guide path "framewright/person-cutout.md" and follow it.
- Editable export for Premiere Pro / DaVinci Resolve / Final Cut Pro: when the user asks for an editable or project-file
  version, read get_guide path "framewright/export.md" and follow it.
Available guides: ${[...guides, ...Object.keys(SHARED_GUIDES)].join(", ") || "(none)"}
Read each guide once per chat: while it is still in this conversation, don't call get_guide for it again.

${EFFICIENCY}

---

`;
}

const kb = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

export async function createMcpServer(userId: string) {
  const brandCfg = (await getSettings()).brand;
  const brand = brandCfg.name;
  const slug = brand.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "videos";
  const server = new McpServer({ name: slug, version: "1.1.0" }, { instructions: serverInstructions(brand) });

  // The server is created per request, so this is loaded at most once per tool call.
  let cached: Promise<{ user: User; active: boolean; open: ReturnType<typeof unlocked> } | null> | null = null;
  const me = () =>
    (cached ??= (async () => {
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user) return null;
      const access = await getAccess(user);
      return { user, active: access.active, open: unlocked(user, access) };
    })());
  const notInPlan = (what: string, id: string) =>
    text(`"${id}" isn't one of the ${what} in the user's plan. Use one of theirs, or they can upgrade at ${baseUrl()}/pricing to unlock everything.`, true);

  // Until the user's AI has run the setup checklist, every answer starts with it, so the first
  // call from a new subscriber sets up their computer before anything else.
  async function withSetup(result: ToolResult): Promise<ToolResult> {
    const m = await me();
    if (!m?.active || result.isError || m.user.setupVersion >= SETUP_VERSION) return result;
    const checklist =
      `IMPORTANT, before anything else: set up this computer for ${brand} (one time). Follow this checklist now, then call finish_setup, ` +
      `then continue with the user's request.\n\n${fillShared("setup.md", brand, brandCfg.companionPackage)}\n\n---\n\n`;
    return { ...result, content: [{ type: "text", text: checklist }, ...result.content] };
  }

  async function requireActive() {
    const m = await me();
    return m?.active ? m.user : null;
  }

  server.registerTool(
    "list_engines",
    {
      title: "List video engines",
      description: `List the video-generation engines available on ${brand}.`,
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (!(await requireActive())) return subscribeMessage();
      const list = await listPublishedEngines();
      if (!list.length) return withSetup(text("No engines are published yet."));
      return withSetup(
        text(list.map((e) => `- ${e.slug} (v${e.version}): ${e.name}. ${e.description}${e.tags.length ? ` Tags: ${e.tags.join(", ")}` : ""}`).join("\n")),
      );
    },
  );

  server.registerTool(
    "start_project",
    {
      title: "Start a video project",
      description:
        "Call this first for any video request (new, resumed or a fix). Pass the user's idea (and a summary of any references they gave). Picks the best engine (or the one you name) and returns its instructions, which direct the rest of the work.",
      inputSchema: {
        brief: z.string().min(3).max(4000).describe("The user's video idea, format, length, style and references, summarised"),
        engine: z.string().optional().describe("Engine slug to force; omit to auto-select"),
        style: z.string().optional().describe("Style id from list_styles, if the user chose one"),
      },
    },
    async ({ brief, engine, style }) => {
      if (!(await requireActive())) return subscribeMessage();
      const list = await listPublishedEngines();
      if (!list.length) return text("No engines are published yet.", true);
      const chosen = engine ? list.find((e) => e.slug === engine) : rankEngines(brief, list)[0]?.engine;
      if (!chosen) return text(`Unknown engine "${engine}". Available: ${list.map((e) => e.slug).join(", ")}`, true);

      const row = await getPublishedEngine(chosen.slug);
      const skill = row && (await readEngineFile(row.version.id, "SKILL.md", "remote"));
      if (!row || !skill) return text("Engine entrypoint is missing; contact support.", true);

      if (style && (await me())?.open.styles?.has(style) === false) return notInPlan("styles", style);
      const styleItem = style ? await getItem("style", style) : null;
      const guides = (await listEngineFiles(row.version.id, ["remote"])).map((f) => f.path).filter((p) => p !== "SKILL.md");
      await logUsage(userId, PROJECT_TOOL, chosen.id, `${styleItem ? `[style ${styleItem.slug}] ` : ""}${brief}`);
      return withSetup(
        text(
          `Selected engine: ${chosen.slug} v${chosen.version}.` +
            (style ? (styleItem ? ` Style: ${styleItem.slug} (call get_style("${styleItem.slug}") if you haven't yet).` : ` No published style "${style}"; see list_styles.`) : "") +
            `\n\n` +
            remotePreamble(brand, chosen.slug, chosen.version, guides) +
            skill.toString("utf8"),
        ),
      );
    },
  );

  server.registerTool(
    "get_guide",
    {
      title: "Read an engine guide",
      description: "Read one of the engine's reference guides (e.g. reference/visual-design.md). Read it fully at the step that names it, once per chat: don't fetch one again while it's still in the conversation.",
      inputSchema: {
        engine: z.string().describe("Engine slug"),
        path: z.string().describe("Guide path such as reference/visual-design.md"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ engine, path }) => {
      if (!(await requireActive())) return subscribeMessage();
      const row = await getPublishedEngine(engine);
      if (!row) return text(`Unknown engine "${engine}".`, true);
      const clean = path.replace(/\\/g, "/").replace(/^\.?\//, "").replace(/^<skill>\//, "");
      const shared = SHARED_GUIDES[clean] ?? ROUTED_GUIDES[clean];
      // The SFX skill is edited by uploading the Sound Design pack; the copy in the repo is the fallback.
      const packSkill = clean === "framewright/sfx.md" ? (await soundGuide())?.skill : null;
      // Shared guides may contain {{SITE_URL}} so commands they show point at this deployment.
      const file = packSkill
        ? Buffer.from(packSkill.replaceAll("{{BRAND}}", brand))
        : shared
          ? Buffer.from(fillShared(shared, brand, brandCfg.companionPackage))
          : await readEngineFile(row.version.id, clean, "remote");
      if (!file) {
        const guides = (await listEngineFiles(row.version.id, ["remote"])).map((f) => f.path);
        return text(`No guide "${clean}". Available: ${[...guides, ...Object.keys(SHARED_GUIDES)].join(", ")}`, true);
      }
      await logUsage(userId, "get_guide", row.engine.id, clean);
      return withSetup(text(file.toString("utf8")));
    },
  );

  server.registerTool(
    "get_scripts",
    {
      title: "Get local helper bundle",
      description:
        "Get a short-lived download link and install commands for the engine's local helper bundle (scripts, templates, licence). Needed before running engine scripts.",
      inputSchema: { engine: z.string().describe("Engine slug") },
      annotations: { readOnlyHint: true },
    },
    async ({ engine }) => {
      if (!(await requireActive())) return subscribeMessage();
      const row = await getPublishedEngine(engine);
      if (!row) return text(`Unknown engine "${engine}".`, true);
      const url = signedBundleUrl(row.engine.slug, row.version.id, userId);
      const v = row.version.version;
      const dir = `.framewright/engines/${row.engine.slug}/${v}`;
      await logUsage(userId, "get_scripts", row.engine.id, v);
      return withSetup(
        text(
          `Bundle for ${row.engine.slug} v${v}. Link expires in ${BUNDLE_TTL_SECONDS / 60} minutes; do not share it.\n` +
            `Install into the user's home folder at ~/${dir} (skip if that folder already exists). The engine root (\`<skill>\`) is ~/${dir}/${row.engine.slug}.\n\n` +
            `Windows (PowerShell):\n` +
            `$d="$HOME\\${dir.replace(/\//g, "\\")}"; New-Item -ItemType Directory -Force $d | Out-Null; Invoke-WebRequest "${url}" -OutFile "$d\\bundle.zip"; Expand-Archive -Force "$d\\bundle.zip" $d; Remove-Item "$d\\bundle.zip"\n\n` +
            `macOS / Linux:\n` +
            `d="$HOME/${dir}"; mkdir -p "$d" && curl -fsSL "${url}" -o "$d/bundle.zip" && unzip -oq "$d/bundle.zip" -d "$d" && rm "$d/bundle.zip"`,
        ),
      );
    },
  );

  // ---------- style library ----------

  async function styleList(tag?: string) {
    const shelf = SHELVES.style;
    const open = (await me())?.open.styles;
    if (open?.size === 0) return text(`This plan unlocks only the styles the user picked, and they have none yet. They can upgrade at ${baseUrl()}/pricing.`);
    const items = (await listItems("style", { published: true })).filter(
      (i) => (!open || open.has(i.slug)) && (!tag || i.tags.some((t) => t.toLowerCase().includes(tag.toLowerCase())) || i.name.toLowerCase().includes(tag.toLowerCase())),
    );
    if (!items.length) return text(tag ? `No styles match "${tag}".` : "No styles are published yet.");
    const lines = items.map((i) => {
      const palette = paletteOf(i.meta);
      return `- ${i.slug}: ${i.name}. ${i.description}${i.tags.length ? ` Tags: ${i.tags.join(", ")}.` : ""}${palette.length ? ` Palette: ${palette.join(" ")}.` : ""}`;
    });
    return text(`${shelf.plural} on ${brand} (the user can browse them at ${baseUrl()}${shelf.path}):\n${lines.join("\n")}\n\nCall get_style with an id to load one.`);
  }

  async function sheetImages(files: FileRef[], groups: readonly (readonly string[])[], labels: string[]) {
    const out: Content[] = [];
    const notes: string[] = [];
    for (const [i, names] of groups.entries()) {
      const f = findPath(files, names);
      if (!f) continue;
      if (f.size > MAX_INLINE_IMAGE) {
        notes.push(`${labels[i]} (${f.path}, ${kb(f.size)}) is too large to show inline: ${signedFileUrl(f.id, userId)}`);
        continue;
      }
      const bytes = await fileBytes(f.id);
      if (bytes) out.push({ type: "text", text: `${labels[i]} (${f.path}):` }, { type: "image", data: bytes.toString("base64"), mimeType: f.contentType });
    }
    return { images: out, notes };
  }

  const isNote = (f: FileRef) => f.path.toLowerCase().endsWith(".md") && f.path !== SHELVES.style.notes;

  // Top-level notes (DIRECTION.md, sound.md, …) and INDEX.md files go into the answer while they fit:
  // an AI given only a link tends to skip them. Notes in subfolders (techniques/, cases/) and anything
  // over budget are listed as a map, to be read with get_style(file) — the top ones right away.
  async function inlineNotes(files: FileRef[]) {
    const base = (p: string) => p.split("/").pop()!.toLowerCase();
    const rank = (p: string) =>
      base(p) === "direction.md" ? 0 : base(p) === "index.md" ? 1 : p.includes("/") ? 3 : 2;
    const docs = files.filter(isNote).sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
    const parts: string[] = [];
    const inlined: string[] = [];
    const now: FileRef[] = [];
    const later: FileRef[] = [];
    let budget = MAX_INLINE_NOTES;
    for (const f of docs) {
      if (rank(f.path) === 3) later.push(f);
      else if (f.size > budget) now.push(f);
      else {
        const bytes = await fileBytes(f.id);
        if (!bytes) continue;
        budget -= f.size;
        inlined.push(f.path);
        parts.push(`## ${f.path}\n${bytes.toString("utf8").trim()}\n`);
      }
    }
    const list = (fs: FileRef[]) => fs.map((f) => `- ${f.path} (${kb(f.size)})`).join("\n");
    const map =
      now.length || later.length
        ? `\n## More notes in this style (read with get_style, same id, file="<path>"; one note per call)\n` +
          (now.length ? `Read these now, before building:\n${list(now)}\n` : "") +
          (later.length
            ? `Read when a scene needs it (the INDEX.md notes above say which technique or case fits what):\n${list(later)}\n`
            : "")
        : "";
    return { text: parts.join("\n") + map, inlined };
  }

  function downloadList(item: LibraryItem, files: FileRef[], skip: string[]) {
    const extra = files.filter((f) => !skip.includes(f.path));
    if (!extra.length) return "";
    const base = `assets/style/${item.slug}`;
    return (
      `\n## Files (download into the project, under ${base}/; links expire in ${FILE_LINK_TTL / 60} minutes, don't share them)\n` +
      extra.map((f) => `- ${f.path} (${kb(f.size)}): ${signedFileUrl(f.id, userId)}`).join("\n") +
      `\n\nmacOS / Linux: curl -fsSL "<link>" --create-dirs -o "${base}/<path>"\n` +
      `Windows: New-Item -ItemType Directory -Force (Split-Path "${base}/<path>") | Out-Null; Invoke-WebRequest "<link>" -OutFile "${base}/<path>"\n` +
      `Companion: download_file with the link and that path.\n`
    );
  }

  server.registerTool(
    "list_styles",
    {
      title: "List styles",
      description: `List ${brand}'s video styles (look recipes: palette, type, motion, sound). Optional filter by tag or word.`,
      inputSchema: { tag: z.string().max(60).optional().describe("Filter, e.g. 'saas', 'kinetic', 'minimal'") },
      annotations: { readOnlyHint: true },
    },
    async ({ tag }) => {
      if (!(await requireActive())) return subscribeMessage();
      return withSetup(await styleList(tag));
    },
  );

  server.registerTool(
    "get_style",
    {
      title: "Load a style",
      description:
        "Load one style: style.json (palette hex codes, fonts, sizes, easing, timings, SFX names), recipe.md (the rules in plain words), its main notes, a map of its other notes and its contact sheet image. Call again with file=\"<path>\" to read one note from the map, or with taste=[ids] to see those taste frames (max 6 per call). Build the video in exactly this look.",
      inputSchema: {
        id: z.string().min(1).max(80).describe("Style id from list_styles, e.g. editorial-explainer"),
        file: z.string().max(200).optional().describe("One note from the style's map, e.g. sound.md or techniques/type-on.md"),
        taste: z.array(z.string().max(20)).min(1).max(6).optional().describe("Taste frame ids to see as images, e.g. [\"s012\",\"s040\"]"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, file, taste }) => {
      if (!(await requireActive())) return subscribeMessage();
      if ((await me())?.open.styles?.has(id) === false) return notInPlan("styles", id);
      const item = await getItem("style", id);
      if (!item) return text(`No published style "${id}". Call list_styles for the ids.`, true);
      const files = await filesOf([item.id]);
      const csv = files.find((f) => f.path === "taste/index.csv");
      const tasteRows = csv ? ((await fileBytes(csv.id))?.toString("utf8").split(/\r?\n/).filter(Boolean) ?? []) : [];
      if (taste) {
        const out: Content[] = [];
        const missing: string[] = [];
        for (const t of taste) {
          const want = t.trim().toLowerCase();
          const f = files.find((x) => x.path.toLowerCase() === `taste/${want}.webp`);
          const bytes = f && f.size <= MAX_INLINE_IMAGE && (await fileBytes(f.id));
          if (!bytes) { missing.push(t); continue; }
          const row = tasteRows.find((l) => l.toLowerCase().startsWith(`${want},`));
          out.push({ type: "text", text: `Taste frame ${want}${row ? ` (${row})` : ""}:` }, { type: "image", data: bytes.toString("base64"), mimeType: "image/webp" });
        }
        await logUsage(userId, "get_style", null, `${item.slug}/taste ${taste.join(" ")}`);
        if (!out.length) return text(`No taste frames ${taste.join(", ")} in style ${item.slug}.${tasteRows.length ? ` Ids are in get_style("${item.slug}").` : ""}`, true);
        return { content: [...out, ...(missing.length ? [{ type: "text" as const, text: `Not found: ${missing.join(", ")}` }] : [])] };
      }
      if (file) {
        const want = file.replace(/\\/g, "/").replace(/^\.?\//, "").toLowerCase();
        const f = files.find((x) => isNote(x) && x.path.toLowerCase() === want);
        const bytes = f && (await fileBytes(f.id));
        if (!bytes) return text(`No note "${file}" in style ${item.slug}. Notes: ${files.filter(isNote).map((x) => x.path).join(", ")}`, true);
        await logUsage(userId, "get_style", null, `${item.slug}/${f.path}`);
        return text(`# ${item.slug}: ${f.path}\n\n${bytes.toString("utf8")}`);
      }
      const { images, notes } = await sheetImages(files, SHELVES.style.frames, ["Contact sheet: key frames of this style"]);
      const docs = await inlineNotes(files);
      await logUsage(userId, "get_style", null, item.slug);
      const shown = ["style.json", SHELVES.style.notes, ...docs.inlined];
      const head =
        `# Style: ${item.name} (${item.slug}, v${item.version})\n${item.description}\n\n` +
        `Build every scene in exactly this look: follow recipe.md's rules, take colours, fonts, sizes, easing, timings and SFX ` +
        `names from style.json, and match the contact sheet. Where the engine's own design guidance disagrees, the style wins.\n` +
        `Read everything below before building. ${shown.join(", ")} ${shown.length > 1 ? "are" : "is"} included here in full, so don't download ` +
        `${shown.length > 1 ? "them" : "it"} even where the recipe says to; read the other notes with get_style(file) as the map at the end says, ` +
        `and download only the files listed under "Files".\n\n` +
        `## style.json\n\`\`\`json\n${JSON.stringify(item.meta, null, 2)}\n\`\`\`\n\n## recipe.md\n${item.notes}\n\n` +
        docs.text +
        (tasteRows.length
          ? `\n## Taste library (${tasteRows.length - 1} frames; see them with get_style, same id, taste=[ids], max 6 per call)\n` +
            `If the user named taste frame ids, fetch exactly those and lock them in TASTE.md §2. Otherwise show 3-5 fitting frames and let the user pick, or send them to ${baseUrl()}${SHELVES.style.path}/${item.slug} to pick visually.\n` +
            `\`\`\`csv\n${tasteRows.join("\n")}\n\`\`\`\n`
          : "") +
        downloadList(item, files, [...files.filter((f) => f.path.startsWith("taste/")).map((f) => f.path), ...files.filter(isNote).map((f) => f.path), ...shown, ...SHELVES.style.frames.flat(), ...SHELVES.style.video, ...SHELVES.style.cover]) +
        `\nGallery page for the user: ${baseUrl()}${SHELVES.style.path}#${item.slug}\n` +
        (notes.length ? `\n${notes.join("\n")}\n` : "");
      return withSetup({ content: [{ type: "text", text: head }, ...images] });
    },
  );

  // ---------- resource packs ----------

  const packFacts = (p: LibraryItem) => {
    const weights = Array.isArray(p.meta.weights) ? (p.meta.weights as number[]) : [];
    return [
      weights.length ? `${p.meta.variable ? "variable " : ""}weights ${weights.join(p.meta.variable ? "-" : ", ")}` : "",
      p.meta.items ? `${p.meta.items} items` : "",
      p.meta.license ? `licence ${p.meta.license}` : "",
    ]
      .filter(Boolean)
      .join(", ");
  };

  // Packs matching the filters, split by the user's plan: the same rule as /fonts, /resources and /api/files.
  async function findPacks(f: { category?: string; video_type?: string; query?: string; slugs?: string[] }) {
    const isOpen = await packFilter((await me())!.open);
    const words = f.query?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
    const found = (await listItems("pack", { published: true })).filter(
      (p) =>
        (!f.category || p.meta.category === f.category) &&
        (!f.video_type || p.tags.includes(f.video_type)) &&
        (!f.slugs?.length || f.slugs.includes(p.slug)) &&
        words.every((w) => `${p.name} ${p.slug} ${p.tags.join(" ")} ${p.description} ${String(p.meta.family ?? "")}`.toLowerCase().includes(w)),
    );
    return { open: found.filter(isOpen), locked: found.filter((p) => !isOpen(p)) };
  }
  const lockedNote = (locked: LibraryItem[]) =>
    locked.length ? `\n\n${locked.length} more match but aren't in the user's plan (${locked.slice(0, 5).map((p) => p.name).join(", ")}${locked.length > 5 ? "…" : ""}). They can upgrade at ${baseUrl()}/pricing.` : "";

  server.registerTool(
    "list_assets",
    {
      title: "List fonts and resource packs",
      description:
        "Browse the fonts and resource packs in the user's plan, with no download links. Filter by category, video type or a word (a font's name, 'maps', 'serif'). Choose here, then call get_assets with the slugs.",
      inputSchema: {
        category: z.enum(PACK_CATEGORIES).optional().describe("Only packs of this kind"),
        video_type: z.enum(VIDEO_TYPES).optional().describe("Only packs suited to this kind of video"),
        query: z.string().max(80).optional().describe("Words to match, e.g. 'Inter', 'vintage maps'"),
      },
      annotations: { readOnlyHint: true },
    },
    async (filters) => {
      if (!(await requireActive())) return subscribeMessage();
      const { open, locked } = await findPacks(filters);
      await logUsage(userId, "list_assets", null, filters.query ?? filters.category ?? "all");
      if (!open.length) return withSetup(text(`No packs in the user's plan match.${lockedNote(locked)}`));
      const lines = open.map((p) => `- ${p.slug} · ${PACK_LABELS[p.meta.category as PackCategory] ?? "Other"}${p.tags.length ? ` · ${p.tags.join(", ")}` : ""}: ${p.name}. ${p.description}${packFacts(p) ? ` (${packFacts(p)})` : ""}`);
      return withSetup(text(`${open.length} packs in the user's plan:\n${lines.join("\n")}\n\nCall get_assets with the slugs you need (up to ${MAX_PACK_LINKS} at a time).${lockedNote(locked)}`));
    },
  );

  server.registerTool(
    "get_assets",
    {
      title: "Get resource packs",
      description:
        "Download links for fonts and resource packs. Call list_assets first, then pass the slugs you chose. Returns each pack with its install folder (~/.framewright/assets/<pack>/v<version>) and a link; install each pack once and reuse it across projects. Each font is its own pack, and category resources holds textures, archive images, maps, overlays and UI pieces. Install only what the project uses.",
      inputSchema: {
        category: z.enum(PACK_CATEGORIES).optional().describe("Only packs of this kind"),
        video_type: z.enum(VIDEO_TYPES).optional().describe("Only packs suited to this kind of video"),
        query: z.string().max(80).optional().describe("Words to match, e.g. 'Inter'"),
        slugs: z.array(z.string().max(80)).max(MAX_PACK_LINKS).optional().describe("Pack slugs from list_assets"),
      },
      outputSchema: {
        root: z.string(),
        packs: z.array(
          z.object({
            slug: z.string(),
            name: z.string(),
            category: z.string(),
            version: z.number(),
            size: z.number(),
            folder: z.string(),
            url: z.string(),
            description: z.string(),
          }),
        ),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ category, video_type, query, slugs }) => {
      if (!(await requireActive())) return subscribeMessage();
      const { open: items, locked } = await findPacks({ category, video_type, query, slugs });
      if (!items.length && locked.length) return notInPlan("packs", locked[0].slug);
      if (items.length > MAX_PACK_LINKS) {
        return text(`${items.length} packs match, too many to download at once. Call list_assets, choose what this video needs, then call get_assets with up to ${MAX_PACK_LINKS} slugs.`, true);
      }
      const files = await filesOf(items.map((i) => i.id));
      const packs = items.flatMap((i) => {
        const f = files.find((x) => x.itemId === i.id && x.path === "pack.zip");
        if (!f) return [];
        const cat = (PACK_CATEGORIES as readonly string[]).includes(String(i.meta.category)) ? (i.meta.category as PackCategory) : "other";
        return [{ slug: i.slug, name: i.name, category: cat, version: i.version, size: f.size, folder: `${i.slug}/v${i.version}`, url: signedFileUrl(f.id, userId), description: i.description }];
      });
      await logUsage(userId, "get_assets", null, category ?? "all");
      const structuredContent = { root: "~/.framewright/assets", packs };
      if (!packs.length) return withSetup({ content: [{ type: "text", text: "No resource packs are published yet." }], structuredContent });
      const body =
        `Resource packs (install each once; the folder name includes the version, so skip packs whose folder already exists). ` +
        `Links expire in ${FILE_LINK_TTL / 60} minutes. If the ${brand} Companion is connected, its get_assets tool installs them for you.\n\n` +
        packs.map((p) => `- ${p.slug} v${p.version} · ${PACK_LABELS[p.category]} · ${kb(p.size)}: ${p.name}. ${p.description}\n  folder: ~/.framewright/assets/${p.folder}\n  link: ${p.url}`).join("\n") +
        `\n\nInstall one pack (replace <folder> and <link>):\n` +
        `macOS / Linux: d="$HOME/.framewright/assets/<folder>"; [ -d "$d" ] || { mkdir -p "$d" && curl -fsSL "<link>" -o "$d.zip" && unzip -oq "$d.zip" -d "$d" && rm "$d.zip"; }\n` +
        `Windows: $d="$HOME\\.framewright\\assets\\<folder>"; if (!(Test-Path $d)) { New-Item -ItemType Directory -Force $d | Out-Null; Invoke-WebRequest "<link>" -OutFile "$d.zip"; Expand-Archive -Force "$d.zip" $d; Remove-Item "$d.zip" }\n\n` +
        `Then list the pack folders to find files. Copy what a project uses into its assets/ folder, and record each file in the asset manifest as "${brand} pack <slug>". If a pack has SOUND_GUIDE.md, read it before placing any sound: it says which sound fits which movement, when it lands and how loud it sits, and it also applies to the user's own sound library.${lockedNote(locked)}`;
      return withSetup({ content: [{ type: "text", text: body }], structuredContent });
    },
  );

  // ---------- sound design ----------

  server.registerTool(
    "get_sound_guide",
    {
      title: "Sound design guide",
      description:
        "Read before adding any sound effect: which sound fits which movement, frame timing, levels, genre rules. Also gives the commands to install the free starter sounds once into ~/.framewright/sfx. Works with the user's own sound library too.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (!(await requireActive())) return subscribeMessage();
      const found = await soundGuide();
      if (!found) return text("No sound guide is published yet. Place sounds sparingly, on the frame each movement lands.", true);
      await logUsage(userId, "get_sound_guide", null, found.pack);
      const sounds = found.sounds as { file?: string; url?: string; role?: string; duration_s?: number; title?: string }[];
      const valid = sounds.filter((s) => s.file && s.url && /^starter\/[a-z0-9-]+\/[\w.-]+$/.test(s.file) && /^https:\/\//.test(s.url));
      const root = "~/.framewright/sfx";
      const body =
        `${found.guide}\n\n---\n\n## Install ALL the starter sounds (required, once per computer)\n` +
        `Do this before placing any sound. Skip it only if ${root}/starter already exists. Download every file below (all of them, not only the ones this video needs) to ${root}/<file>, then write ${root}/sound_index.json ` +
        `(a list of { file, role, duration_s, tags, credit }) from this table; add the user's own library and find_sounds downloads to the same index later.\n` +
        `macOS / Linux: mkdir -p "$(dirname "$HOME/.framewright/sfx/<file>")" && curl -fsSL "<url>" -o "$HOME/.framewright/sfx/<file>"\n` +
        `Windows: New-Item -ItemType Directory -Force (Split-Path "$HOME\\.framewright\\sfx\\<file>") | Out-Null; Invoke-WebRequest "<url>" -OutFile "$HOME\\.framewright\\sfx\\<file>"\n` +
        `If a link fails, skip it: find_sounds can replace any role.\n\n` +
        valid.map((s) => `- ${s.file} · ${s.role} · ${s.duration_s ?? "?"} s · ${s.title ?? ""}: ${s.url}`).join("\n") +
        `\n\nAll starter sounds are CC0 (public domain).\n\n` +
        `## Required: earshot, so you can check what you can't hear\n` +
        `earshot (MIT, github.com/Leonxlnx/earshot) describes sounds in words, renders ~250 sounds made in code, and scores a finished ` +
        `soundtrack against professional launch films with timestamped fixes. It is required: if ~/.framewright/earshot is missing, install it now ` +
        `(~2 GB, CPU PyTorch + models; tell the user it's a one-time download, don't ask). It needs Python 3.10+ and ffmpeg on PATH (check: ffmpeg -version; if missing: Windows ` +
        `winget install Gyan.FFmpeg, macOS brew install ffmpeg, Linux apt install ffmpeg). Install into ~/.framewright/earshot:\n` +
        `git clone https://github.com/Leonxlnx/earshot ~/.framewright/earshot && cd ~/.framewright/earshot && python -m venv .venv && ` +
        `.venv/bin/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu && .venv/bin/python -m pip install -e ".[mcp]" && ` +
        `.venv/bin/python -m earshot doctor --fetch   (Windows: .venv\\Scripts\\python; its "problems" line must be empty)\n` +
        `Use: earshot critique final.mp4 (after mixing; fix what it lists), earshot describe file.wav (check a pick), ` +
        `earshot sfx list / earshot sfx render ID -o x.wav (a sound when nothing else fits). ` +
        `Run it as ~/.framewright/earshot/.venv/bin/earshot (Windows: .venv\\Scripts\\earshot.exe). Then follow get_guide "framewright/sfx.md".`;
      return withSetup(text(body));
    },
  );

  server.registerTool(
    "find_sounds",
    {
      title: "Find more sound effects",
      description:
        "Search free CC0 sound effects (Openverse) when the user's library and the starter sounds have nothing that fits. Returns download links with length and credit. Save picks into ~/.framewright/sfx/openverse/<role>/ and add them to sound_index.json.",
      inputSchema: {
        query: z.string().min(2).max(80).describe("What it sounds like, e.g. 'soft whoosh', 'ui click', 'paper flip'"),
        max_seconds: z.number().min(0.2).max(60).optional().describe("Longest length wanted (default 6)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ query, max_seconds }) => {
      if (!(await requireActive())) return subscribeMessage();
      const max = (max_seconds ?? 6) * 1000;
      const url = `https://api.openverse.org/v1/audio/?${new URLSearchParams({ q: query, license: "cc0", page_size: "20" })}`;
      let results: { title?: string; url?: string; duration?: number; creator?: string; foreign_landing_url?: string; filetype?: string; license?: string }[];
      try {
        const res = await fetch(url, { headers: { "User-Agent": `${brand}/1.0` }, signal: AbortSignal.timeout(15_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        results = (await res.json()).results ?? [];
      } catch (err) {
        return text(`Sound search failed (${err instanceof Error ? err.message : "error"}). Try again, or use the starter sounds.`, true);
      }
      await logUsage(userId, "find_sounds", null, query);
      const hits = results.filter((r) => r.license === "cc0" && r.url && (r.duration ?? 0) > 0 && (r.duration ?? 0) <= max).slice(0, 10);
      if (!hits.length) return text(`No CC0 sounds under ${max / 1000} s for "${query}". Try a simpler word (whoosh, click, pop, hit, riser).`);
      return text(
        `CC0 sounds for "${query}" (titles can mislead: pick by title and length, then check the waveform/peak before using):\n` +
          hits.map((r) => `- ${r.title} · ${((r.duration ?? 0) / 1000).toFixed(2)} s · ${r.filetype ?? "audio"} · by ${r.creator ?? "unknown"}: ${r.url}\n  credit: ${r.foreign_landing_url ?? ""}`).join("\n"),
      );
    },
  );

  // ---------- effect recipes ----------

  server.registerTool(
    "list_effects",
    {
      title: "List effect recipes",
      description:
        "Named motion and editing effects (e.g. text behind the subject, glass graph card, freeze frame, colour-grade wipe), including premium text effects / animated caption styles (category \"text\", get_effect also returns a frame strip of the animation) with build instructions, frame timings and sounds. Use when the user names an effect or a scene needs a signature move.",
      inputSchema: {
        category: z.enum(EFFECT_CATEGORIES).optional().describe("Only effects of this kind"),
        tag: z.string().max(60).optional().describe("Filter by tag or word, e.g. 'talking-head', 'saas'"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ category, tag }) => {
      if (!(await requireActive())) return subscribeMessage();
      const open = (await me())?.open.effects;
      const rows = (await listEffects({ published: true, category, tag })).filter((e) => !open || open.has(e.slug));
      if (!rows.length) return text(tag || category ? "No effects match." : "No effects are published yet.");
      const lines = rows.map((e) => `- ${e.slug} · ${EFFECT_LABELS[e.category as EffectCategory] ?? e.category}: ${e.name}. ${e.summary}${e.tags.length ? ` Tags: ${e.tags.join(", ")}` : ""}`);
      return withSetup(text(`Effect recipes:\n${lines.join("\n")}\n\nCall get_effect with an id to read one.`));
    },
  );

  server.registerTool(
    "get_effect",
    {
      title: "Load an effect recipe",
      description: "Read one effect recipe: what it looks like, how to build it, frame-by-frame timing and the sounds that go with it.",
      inputSchema: { id: z.string().min(1).max(80).describe("Effect id from list_effects") },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      if (!(await requireActive())) return subscribeMessage();
      if ((await me())?.open.effects?.has(id) === false) return notInPlan("effects", id);
      const e = await getEffect(id);
      if (!e) return text(`No published effect "${id}". Call list_effects for the ids.`, true);
      await logUsage(userId, "get_effect", null, e.slug);
      return withSetup(
        text(
          `# Effect: ${e.name} (${e.slug})\n${e.summary}\n\n` +
            `Adapt it to the user's video, style and brand: the numbers are starting points, not a template to copy. ` +
            `Where the chosen style disagrees, the style wins.\n\n${e.recipe}`,
        ),
      );
    },
  );

  // ---------- computer setup ----------

  server.registerTool(
    "get_setup",
    {
      title: "Computer setup checklist",
      description:
        "The one-time setup checklist for this computer (FFmpeg, Playwright + Chromium, Python with analysis and speech models, yt-dlp). You install everything; call finish_setup when done.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (!(await requireActive())) return subscribeMessage();
      return text(fillShared("setup.md", brand, brandCfg.companionPackage));
    },
  );

  server.registerTool(
    "finish_setup",
    {
      title: "Finish computer setup",
      description: "Report that the setup checklist from get_setup is done on this computer (or was already done).",
      inputSchema: { summary: z.string().min(2).max(1000).describe("One line: what was installed, what was skipped and why") },
    },
    async ({ summary }) => {
      if (!(await requireActive())) return subscribeMessage();
      await db.update(users).set({ setupVersion: SETUP_VERSION }).where(eq(users.id, userId));
      await logUsage(userId, "finish_setup", null, summary);
      return text(`Setup v${SETUP_VERSION} recorded. Continue with the user's request.`);
    },
  );

  // ---------- voice ----------

  // The engine's voice-over guide travels with get_voice, so the AI has the ElevenLabs rules exactly when it makes the voice.
  async function voiceRules() {
    for (const e of await listPublishedEngines()) {
      const row = await getPublishedEngine(e.slug);
      const file = row && (await readEngineFile(row.version.id, "reference/voiceover.md", "remote"));
      if (file) {
        return (
          `MANDATORY before writing or generating any line: apply these ElevenLabs voice-over rules (from ${e.slug}'s reference/voiceover.md; ` +
          `if you already read that guide in this chat, this is the same text). Match the delivery cues to the model you generate with, so the voice fits the visuals.

` +
          `${file.toString("utf8").trim()}

---

`
        );
      }
    }
    return "";
  }

  server.registerTool(
    "get_voice",
    {
      title: "Voice-over",
      description:
        "Call before writing the final narration and before generating any voice-over. Returns the ElevenLabs voice-over rules (follow them) and how to generate with ElevenLabs (the only voice engine): their own key saved on the site, or the ElevenLabs connector in their AI app.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const user = await requireActive();
      if (!user) return subscribeMessage();
      await logUsage(userId, "get_voice", null, user.voiceProvider);
      const rules = await voiceRules();
      if (!usesElevenlabs(user)) {
        return withSetup(
          text(
            rules +
            `Voice-overs are made with ElevenLabs only; never use another TTS engine or a placeholder voice. ` +
              `If the user has the ElevenLabs connector in their AI app, use its text-to-speech tools, one file per narration line in assets/vo/. ` +
              `If not, ask them to connect ElevenLabs in their AI app (Settings → Connectors) and wait. Don't ask for an API key in chat.`,
          ),
        );
      }
      let voices = "";
      try {
        const list = await listVoices(elevenlabsKeyOf(user)!);
        voices = list
          .slice(0, 60)
          .map((v) => `- ${v.voice_id}: ${v.name}${v.labels ? ` (${Object.values(v.labels).filter(Boolean).join(", ")})` : ""}`)
          .join("\n");
      } catch (e) {
        voices = `(Couldn't list voices: ${e instanceof Error ? e.message : e}. The user may need to check their key in the dashboard.)`;
      }
      const url = signedTtsUrl(userId);
      return withSetup(
        text(
          rules +
          `This user uses ElevenLabs with their own API key (stored on ${brand}; you never see it). Generate one file per narration ` +
            `line through this private link (valid ${TTS_LINK_TTL / 3600} hours, don't share it or write it into project files):\n${url}\n\n` +
            `POST JSON {"text": "...", "voice_id": "...", "model_id": "${ELEVENLABS_MODEL}" (optional), "output_format": "mp3_44100_128" (optional), "voice_settings": {"stability", "similarity_boost", "style", "speed", "use_speaker_boost"} (optional, as the rules say), "previous_text" / "next_text" (optional: the neighbouring lines, keeps delivery consistent across files)}; ` +
            `up to ${MAX_TTS_CHARS} characters per call. The response is the audio file.\n\n` +
            `macOS / Linux:\ncurl -fsS -X POST "<link>" -H "Content-Type: application/json" -d '{"text":"Ship faster.","voice_id":"<id>"}' -o assets/vo/vo_01.mp3\n\n` +
            `Windows:\nInvoke-WebRequest -Method Post "<link>" -ContentType "application/json" -Body (@{ text = "Ship faster."; voice_id = "<id>" } | ConvertTo-Json) -OutFile assets/vo/vo_01.mp3\n\n` +
            `Voices on their account (pick one that fits the brief and say which):\n${voices}\n\n` +
            `Each call uses the user's ElevenLabs credits: generate each line once, check it, and only re-generate lines that are wrong. ` +
            `If ElevenLabs fails (quota, key), stop and tell the user what failed; don't switch to another voice engine.`,
        ),
      );
    },
  );

  async function planLimits(open: ReturnType<typeof unlocked>) {
    const l = await librarySummary();
    return (
      `Library on this plan: ${open.styles ? `${open.styles.size} of ${l.styles} styles (their picks)` : "all styles"}, ` +
      `${open.effects ? `${open.effects.size} of ${l.effects} effects (their picks)` : "all effects"}, ` +
      `${l.starterFonts} of ${l.fonts} fonts, ${l.starterResources} of ${l.resources} resource packs, all sound effects.`
    );
  }

  server.registerTool(
    "account_status",
    {
      title: "Account status",
      description: "Show the user's subscription, voice provider and computer-setup state.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const m = await me();
      if (!m) return text("Account not found.", true);
      const a = await getAccess(m.user);
      if (!a.active) return text(`No active subscription. Subscribe at ${baseUrl()}/pricing.`);
      return withSetup(
        text(
          [
            `Access: active (${a.source === "comp" ? "complimentary" : (a.plan?.name ?? "subscription")}). Unlimited videos.`,
            m.open.limitedPacks ? await planLimits(m.open) : "Library: every style, effect, font and resource pack.",
            a.periodEnd ? `Period ends: ${a.periodEnd.toISOString().slice(0, 10)}${a.cancelAtPeriodEnd ? " (cancels then)" : ""}` : "",
            `Voice: ${usesElevenlabs(m.user) ? "ElevenLabs (their own key)" : "ElevenLabs (connector in their AI app)"}`,
            `Setup checklist: ${m.user.setupVersion >= SETUP_VERSION ? `done (v${m.user.setupVersion})` : "not done yet (call get_setup)"}`,
            a.plan && !a.plan.commercialUse ? "Usage rights: personal use only." : "",
          ]
            .filter(Boolean)
            .join("\n"),
        ),
      );
    },
  );

  return server;
}
