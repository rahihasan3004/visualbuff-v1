import Link from "next/link";

// Fonts live under Resources: one switch at the top of both pages.
export function ResourceTabs({ current }: { current: "packs" | "fonts" }) {
  return (
    <div className="mb-8 inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-1 text-sm">
      {([["packs", "/resources", "Packs"], ["fonts", "/fonts", "Fonts"]] as const).map(([k, href, label]) => (
        <Link key={k} href={href} className={`rounded-lg px-4 py-1.5 font-medium transition ${current === k ? "bg-ember text-white shadow" : "text-paper/70 hover:text-paper"}`}>{label}</Link>
      ))}
    </div>
  );
}
