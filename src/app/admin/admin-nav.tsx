"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const groups = [
  { label: "Overview", tabs: [{ href: "/admin", label: "Analytics" }] },
  {
    label: "Library",
    tabs: [
      { href: "/admin/packs", label: "Packs" },
      { href: "/admin/effects", label: "Effects" },
      { href: "/admin/styles", label: "Styles" },
      { href: "/admin/engines", label: "Engines" },
      { href: "/admin/tutorials", label: "Tutorials" },
    ],
  },
  {
    label: "Business",
    tabs: [
      { href: "/admin/users", label: "Users" },
      { href: "/admin/plans", label: "Plans" },
      { href: "/admin/reports", label: "Reports" },
      { href: "/admin/announcements", label: "Announcements" },
      { href: "/admin/emails", label: "Emails" },
      { href: "/admin/settings", label: "Settings" },
    ],
  },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-5 overflow-x-auto rounded-xl border border-line bg-ink-2 p-3 md:sticky md:top-24 md:max-h-[calc(100vh-7rem)] md:flex-col md:self-start md:overflow-y-auto">
      {groups.map((g) => (
        <div key={g.label} className="shrink-0">
          <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-faint">{g.label}</p>
          <div className="flex gap-0.5 md:flex-col">
            {g.tabs.map((t) => {
              const on = t.href === "/admin" ? path === t.href : path.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`whitespace-nowrap rounded-lg border-l-2 px-3 py-1.5 text-sm transition-colors ${on ? "border-ember bg-white/10 font-medium text-paper" : "border-transparent text-muted hover:bg-white/[0.06] hover:text-paper"}`}>
                  {t.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
