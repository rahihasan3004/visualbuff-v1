import { requireAdmin } from "@/lib/auth";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { removeReport, setReportStatus } from "./actions";

export default async function AdminReports() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const rows = await db.select().from(reports).orderBy(desc(reports.createdAt)).limit(100);
  const open = rows.filter((r) => r.status === "open").length;
  return (
    <div className="space-y-5">
      <p className="display text-3xl">
        {open} open <span className="text-base text-muted">· {rows.length} shown</span>
      </p>
      {rows.length === 0 && <p className="text-sm text-muted">No reports yet.</p>}
      {rows.map((r) => (
        <section key={r.id} className={`card ${r.status === "resolved" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              <a href={`mailto:${r.email}`} className="underline">{r.email}</a>
              <span className="text-faint"> · {r.category} · {r.createdAt.toLocaleString("en-GB")}</span>
            </p>
            <div className="flex gap-1.5">
              <form action={setReportStatus}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={r.status === "open" ? "resolved" : "open"} />
                <button className="pill border-line text-faint hover:text-paper">{r.status === "open" ? "Mark resolved" : "Reopen"}</button>
              </form>
              <form action={removeReport}>
                <input type="hidden" name="id" value={r.id} />
                <button className="pill border-line text-faint hover:text-paper">Delete</button>
              </form>
            </div>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{r.message}</p>
          {r.images.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {r.images.map((_, i) => (
                <a key={i} href={`/api/admin/reports/image?id=${r.id}&i=${i}`} target="_blank" rel="noopener noreferrer">
                  <img src={`/api/admin/reports/image?id=${r.id}&i=${i}`} alt={`Screenshot ${i + 1} from ${r.email}`} loading="lazy" className="h-32 rounded-lg border border-line object-cover" />
                </a>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
