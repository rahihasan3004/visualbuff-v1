import { requireAdmin } from "@/lib/auth";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { SaveButton } from "@/components/save-button";
import { removeAnnouncement, saveAnnouncement, stopAnnouncement } from "./actions";

export default async function AdminAnnouncements() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const rows = await db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(50);
  const now = new Date();
  return (
    <div className="space-y-5">
      <section className="card">
        <h2 className="display text-3xl">New announcement</h2>
        <p className="mb-5 text-sm text-muted">Shows at the top of every page for all visitors, right away. If several are live, the newest shows. Visitors can close it.</p>
        <form action={saveAnnouncement} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label" htmlFor="message">Message</label>
            <input id="message" name="message" required maxLength={200} className="input" placeholder="New: 20 more resource packs are in the library" />
          </div>
          <div>
            <label className="label" htmlFor="linkUrl">Link (optional)</label>
            <input id="linkUrl" name="linkUrl" type="url" className="input" placeholder="https://…" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="amount">Show for</label>
              <input id="amount" name="amount" type="number" min="1" step="1" defaultValue="7" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="unit">Unit</label>
              <select id="unit" name="unit" defaultValue="days" className="input">
                <option value="days">Days</option>
                <option value="hours">Hours</option>
              </select>
            </div>
          </div>
          <p className="text-xs text-faint">Leave “Show for” empty to keep it up until you stop it.</p>
          <div className="text-right">
            <SaveButton>Publish</SaveButton>
          </div>
        </form>
      </section>

      <section className="card overflow-x-auto">
        <p className="label">All announcements</p>
        <table className="data-table">
          <thead>
            <tr>
              <th>Message</th>
              <th>Status</th>
              <th>Ends</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const live = !a.endsAt || a.endsAt > now;
              return (
                <tr key={a.id}>
                  <td>{a.message}</td>
                  <td><span className={`pill ${live ? "border-ok/40 text-ok" : "border-line text-muted"}`}>{live ? "live" : "ended"}</span></td>
                  <td className="whitespace-nowrap text-muted">{a.endsAt ? a.endsAt.toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC" : "When stopped"}</td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      {live && (
                        <form action={stopAnnouncement}>
                          <input type="hidden" name="id" value={a.id} />
                          <button className="pill border-line text-faint hover:text-paper">Stop</button>
                        </form>
                      )}
                      <form action={removeAnnouncement}>
                        <input type="hidden" name="id" value={a.id} />
                        <button className="pill border-line text-faint hover:text-paper">Delete</button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="text-muted">No announcements yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
