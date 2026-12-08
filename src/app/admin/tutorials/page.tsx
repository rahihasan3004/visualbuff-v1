import { requireAdmin } from "@/lib/auth";
import { SaveButton } from "@/components/save-button";
import type { Tutorial, TutorialFolder } from "@/db/schema";
import { listTutorials } from "@/lib/tutorials";
import { DeleteItemButton } from "../library-forms";
import { removeFolder, removeTutorial, saveFolder, saveTutorial } from "./actions";

function TutorialForm({ tutorial, folders }: { tutorial?: Tutorial; folders: TutorialFolder[] }) {
  return (
    <form action={saveTutorial} className="grid gap-4 md:grid-cols-2">
      {tutorial && <input type="hidden" name="id" value={tutorial.id} />}
      <div>
        <label className="label">Title</label>
        <input name="title" required defaultValue={tutorial?.title} className="input" placeholder="Make your first video" />
      </div>
      <div>
        <label className="label">YouTube link</label>
        <input
          name="url"
          required
          defaultValue={tutorial ? `https://youtu.be/${tutorial.youtubeId}` : undefined}
          className="input"
          placeholder="https://www.youtube.com/watch?v=…"
        />
      </div>
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <div>
          <label className="label">Folder</label>
          <select name="folderId" defaultValue={tutorial?.folderId ?? ""} className="input">
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Sort</label>
          <input name="sort" type="number" defaultValue={tutorial?.sort ?? 0} className="input" />
        </div>
      </div>
      <div className="flex items-end justify-between gap-4">
        <label className="flex items-center gap-2 pb-2.5 text-sm text-muted">
          <input type="checkbox" name="published" defaultChecked={tutorial?.published ?? true} className="accent-[var(--color-ember)]" /> Published
        </label>
        <SaveButton>{tutorial ? "Save" : "Add video"}</SaveButton>
      </div>
    </form>
  );
}

export default async function AdminTutorials() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const { folders, videos } = await listTutorials();
  const groups = [...folders.map((f) => ({ folder: f, rows: videos.filter((v) => v.folderId === f.id) })), { folder: null, rows: videos.filter((v) => !v.folderId) }];
  return (
    <div className="space-y-5">
      <p className="display text-3xl">
        {videos.length} videos <span className="text-base text-muted">· {folders.length} folders</span>
      </p>
      <p className="max-w-3xl text-sm text-muted">
        Tutorial videos on the public Tutorials page. Paste any YouTube link (the video can be unlisted). Folders show like playlists; videos
        without a folder are listed after them.
      </p>

      <div className="grid gap-5 md:grid-cols-2">
        <details className="card" open={videos.length === 0}>
          <summary className="label cursor-pointer">Add a video</summary>
          <div className="mt-4">
            <TutorialForm folders={folders} />
          </div>
        </details>
        <details className="card">
          <summary className="label cursor-pointer">Add a folder</summary>
          <form action={saveFolder} className="mt-4 grid grid-cols-[1fr_5rem_auto] items-end gap-3">
            <div>
              <label className="label">Name</label>
              <input name="name" required className="input" placeholder="Getting started" />
            </div>
            <div>
              <label className="label">Sort</label>
              <input name="sort" type="number" defaultValue={0} className="input" />
            </div>
            <SaveButton>Add</SaveButton>
          </form>
        </details>
      </div>

      {groups.map(({ folder, rows }) =>
        !folder && !rows.length ? null : (
          <section key={folder?.id ?? "none"} className="space-y-3">
            {folder ? (
              <details className="card">
                <summary className="flex cursor-pointer items-baseline justify-between gap-2">
                  <span className="display text-2xl">
                    {folder.name} <span className="text-base text-muted">{rows.length}</span>
                  </span>
                  <span className="text-xs text-faint">Edit folder</span>
                </summary>
                <form action={saveFolder} className="mt-4 grid grid-cols-[1fr_5rem_auto] items-end gap-3">
                  <input type="hidden" name="id" value={folder.id} />
                  <div>
                    <label className="label">Name</label>
                    <input name="name" required defaultValue={folder.name} className="input" />
                  </div>
                  <div>
                    <label className="label">Sort</label>
                    <input name="sort" type="number" defaultValue={folder.sort} className="input" />
                  </div>
                  <SaveButton />
                </form>
                <div className="mt-3 flex justify-end">
                  <DeleteItemButton
                    id={folder.id}
                    name={folder.name}
                    action={removeFolder}
                    message={`Delete the folder "${folder.name}"? Its videos stay, without a folder.`}
                  />
                </div>
              </details>
            ) : (
              <h2 className="display text-2xl">
                No folder <span className="text-base text-muted">{rows.length}</span>
              </h2>
            )}
            {rows.map((v) => (
              <details key={v.id} className="card">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-3">
                    <img src={`https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg`} alt="" className="h-9 w-16 rounded object-cover" />
                    <span className="font-medium text-paper">{v.title}</span>
                  </span>
                  <span className={`pill ${v.published ? "border-ok/40 text-ok" : "border-line text-muted"}`}>{v.published ? "published" : "hidden"}</span>
                </summary>
                <div className="mt-4">
                  <TutorialForm tutorial={v} folders={folders} />
                </div>
                <div className="mt-3 flex justify-end">
                  <DeleteItemButton id={v.id} name={v.title} action={removeTutorial} message={`Delete the video "${v.title}" from the site?`} />
                </div>
              </details>
            ))}
          </section>
        ),
      )}
    </div>
  );
}
