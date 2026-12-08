import type { Metadata } from "next";
import { BigCount } from "@/components/big-count";
import { GalleryVideo } from "@/components/gallery-video";
import { getAccess } from "@/lib/access";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { filesOf, findPath, galleryFileUrl, listItems, paletteOf, previewUrls, SHELVES } from "@/lib/library";

export const metadata: Metadata = { title: "Styles", description: "Motion graphics styles your AI can use through the MotionSmith MCP, from SaaS launch videos to Vox-style explainers." };

export default async function StylesPage() {
  const [items, user] = await Promise.all([listItems("style", { published: true }), getCurrentUser()]);
  const files = await filesOf(items.map((i) => i.id));
  // Public covers and videos link straight to storage: each /api/files hop is a server function plus a database
  // connection, and a page of them at once used up the connection pool on the live site.
  const direct = await previewUrls(files.filter((f) => (SHELVES.style.public as readonly string[]).includes(f.path)).map((f) => f.id));
  // The contact sheet can contain other creators' frames, so only subscribers see it here.
  const subscriber = user ? isAdmin(user) || (await getAccess(user)).active : false;
  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <h1 className="headline">Pick a look.</h1>
      <BigCount value={items.length} label="complete looks, ready to use" />

      {items.length === 0 ? (
        <div className="panel mt-12 text-muted">The first styles are on their way. Check back soon.</div>
      ) : (
        <div className="mt-12 grid gap-1.5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((s) => {
            const mine = files.filter((f) => f.itemId === s.id);
            const video = findPath(mine, SHELVES.style.video);
            const cover = findPath(mine, SHELVES.style.cover);
            const frames = subscriber ? findPath(mine, SHELVES.style.frames[0]) : null;
            const poster = cover ?? frames;
            const palette = paletteOf(s.meta);
            return (
              <a key={s.id} id={s.slug} href={`/styles/${s.slug}`} className="panel group flex scroll-mt-24 flex-col !p-0 overflow-hidden transition-colors hover:border-ember/60">
                <div className="aspect-video overflow-hidden bg-ink-3">
                  {video ? (
                    <GalleryVideo src={direct(video.id)} poster={cover ? direct(cover.id) : undefined} className="h-full w-full object-cover" />
                  ) : poster ? (
                    // A contact sheet is tall and its top row can be part-empty: show the full rows in the middle.
                    <img src={cover ? direct(poster.id) : galleryFileUrl(poster.id)} alt="" loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] ${cover ? "" : "object-center"}`} />
                  ) : (
                    <PalettePoster palette={palette} />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="panel-title">{s.name}</h2>
                    {palette.length > 0 && (
                      <div className="flex -space-x-1">
                        {palette.slice(0, 5).map((c) => (
                          <span key={c} className="h-4 w-4 rounded-full border border-ink-2" style={{ background: c }} />
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-muted">{s.description}</p>
                  <span className="btn-primary mt-5 w-full justify-center">Open style →</span>
                </div>
              </a>
            );
          })}
        </div>
      )}
      <p className="mt-10 text-sm text-muted">
        Have a video you love instead? Send your AI the file or a link, and it studies the reference and builds something in that spirit.
      </p>
    </div>
  );
}

// Stand-in artwork for styles without a cover or preview: the style's own palette and display font.
function PalettePoster({ palette }: { palette: string[] }) {
  // Darkest colour as the background, lightest for the name, the rest as swatches.
  const sorted = [...palette].sort((x, y) => luminance(x) - luminance(y));
  const bg = sorted[0] ?? "#171512";
  const fg = sorted.length > 1 ? sorted[sorted.length - 1] : "#efe9dc";
  const rest = palette.filter((c) => c !== bg && c !== fg);
  return (
    <div className="relative flex h-full w-full items-end p-5" style={{ background: bg }}>
      <div className="absolute top-4 right-4 flex gap-1.5">
        {rest.slice(0, 5).map((c) => (
          <span key={c} className="h-4 w-4 rounded-full ring-1 ring-black/20" style={{ background: c }} />
        ))}
      </div>
    </div>
  );
}

function luminance(hex: string) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
