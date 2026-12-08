import type { Metadata } from "next";
import { listTutorials } from "@/lib/tutorials";
import { YouTubeCard } from "@/components/youtube-card";

export const metadata: Metadata = { title: "Tutorials", description: "Tutorials for making motion graphics with AI using MotionSmith, Claude, Cursor and other MCP agents." };

export default async function TutorialsPage() {
  const { folders, videos } = await listTutorials({ published: true });
  // Folders read like playlists; videos without one come last. Empty folders are skipped.
  const groups = [
    ...folders.map((f) => ({ key: f.id, name: f.name, rows: videos.filter((v) => v.folderId === f.id) })),
    { key: "rest", name: folders.length ? "More tutorials" : null, rows: videos.filter((v) => !v.folderId) },
  ].filter((g) => g.rows.length);

  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <h1 className="headline">Tutorials</h1>
      <p className="mt-5 max-w-md text-muted">Short videos that take you from setup to your first render.</p>

      {groups.length === 0 ? (
        <div className="panel mt-12 text-muted">The first tutorials are on their way. Check back soon.</div>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="mt-14">
            {g.name && (
              <h2 className="flex items-baseline gap-3 text-2xl font-medium tracking-tight">
                {g.name} <span className="text-sm text-muted">{g.rows.length} {g.rows.length === 1 ? "video" : "videos"}</span>
              </h2>
            )}
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.rows.map((v, i) => (
                // The first video of the first playlist is the one to start with, so it gets the big slot.
                <div key={v.id} className={g === groups[0] && i === 0 ? "sm:col-span-2 lg:row-span-2" : ""}>
                  <YouTubeCard id={v.youtubeId} title={v.title} />
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
