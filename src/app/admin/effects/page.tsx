import { requireAdmin } from "@/lib/auth";
import type { Effect } from "@/db/schema";
import { ListSearch } from "@/components/list-search";
import { SaveButton } from "@/components/save-button";
import { EFFECT_CATEGORIES, EFFECT_LABELS, listEffects, type EffectCategory } from "@/lib/effects";
import { DeleteItemButton } from "../library-forms";
import { removeEffect, saveEffect } from "./actions";

function EffectForm({ effect }: { effect?: Effect }) {
  return (
    <form action={saveEffect} className="grid gap-4 md:grid-cols-2">
      {effect && <input type="hidden" name="id" value={effect.id} />}
      <div>
        <label className="label">Name</label>
        <input name="name" required defaultValue={effect?.name} className="input" placeholder="Text behind the subject" />
      </div>
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <div>
          <label className="label">Category</label>
          <select name="category" defaultValue={effect?.category ?? "other"} className="input">
            {EFFECT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {EFFECT_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Sort</label>
          <input name="sort" type="number" defaultValue={effect?.sort ?? 0} className="input" />
        </div>
      </div>
      <div className="md:col-span-2">
        <label className="label">Summary (one line: what the viewer sees)</label>
        <input name="summary" defaultValue={effect?.summary} className="input" />
      </div>
      <div className="md:col-span-2">
        <label className="label">Tags</label>
        <input name="tags" defaultValue={effect?.tags.join(", ")} className="input" placeholder="talking-head, saas, reel" />
      </div>
      <div className="md:col-span-2">
        <label className="label">Recipe (Markdown: how to build it, frame timings, sound)</label>
        <textarea name="recipe" rows={effect ? 10 : 6} defaultValue={effect?.recipe} className="input font-mono text-xs" />
      </div>
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" name="published" defaultChecked={effect?.published ?? true} className="accent-[var(--color-ember)]" /> Published
      </label>
      <div className="flex items-center justify-end md:col-span-1">
        <SaveButton>{effect ? "Save" : "Add effect"}</SaveButton>
      </div>
    </form>
  );
}

export default async function AdminEffects() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const all = await listEffects();
  return (
    <div className="space-y-5">
      <p className="display text-3xl">
        {all.length} effects <span className="text-base text-muted">· {all.filter((e) => e.published).length} published</span>
      </p>
      <p className="max-w-3xl text-sm text-muted">
        Effect recipes: named motion and editing effects written as build instructions with frame timings and the sounds that go with them.
        Customers&apos; AI finds them with list_effects and reads one with get_effect. Only published effects are shown to customers.
      </p>
      <details className="card">
        <summary className="label cursor-pointer">Add an effect</summary>
        <div className="mt-4">
          <EffectForm />
        </div>
      </details>
      {all.length === 0 && <p className="text-sm text-faint">No effects yet.</p>}
      <ListSearch placeholder="Search effects">
      {EFFECT_CATEGORIES.map((cat: EffectCategory) => {
        const rows = all.filter((e) => e.category === cat);
        if (!rows.length) return null;
        return (
          <section key={cat} data-search-group className="space-y-3">
            <h2 className="display text-2xl">
              {EFFECT_LABELS[cat]} <span className="text-base text-muted">{rows.length}</span>
            </h2>
            {rows.map((e) => (
              <details key={e.id} data-search={`${e.name} ${e.slug} ${e.summary} ${e.tags.join(" ")}`} className="card">
                <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <span className="font-medium text-paper">{e.name}</span> <span className="text-sm text-muted">· {e.summary}</span>
                  </span>
                  <span className={`pill ${e.published ? "border-ok/40 text-ok" : "border-line text-muted"}`}>{e.published ? "published" : "hidden"}</span>
                </summary>
                <p className="mt-2 font-mono text-xs text-faint">{e.slug}</p>
                <div className="mt-4">
                  <EffectForm effect={e} />
                </div>
                <div className="mt-3 flex justify-end">
                  <DeleteItemButton id={e.id} name={e.name} action={removeEffect} />
                </div>
              </details>
            ))}
          </section>
        );
      })}
      </ListSearch>
    </div>
  );
}
