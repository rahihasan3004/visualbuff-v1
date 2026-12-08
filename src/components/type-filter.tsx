import Link from "next/link";
import { VIDEO_TYPE_LABELS, VIDEO_TYPES, type VideoType } from "@/lib/video-types";

// "All" first; current is null when nothing is filtered.
export function TypeFilter({ path, current }: { path: string; current: VideoType | null }) {
  const pills: { label: string; href: string; on: boolean }[] = [
    { label: "All", href: path, on: current === null },
    ...VIDEO_TYPES.map((t) => ({ label: VIDEO_TYPE_LABELS[t], href: `${path}?type=${t}`, on: t === current })),
  ];
  return (
    <nav className="mt-10 flex flex-wrap gap-1.5" aria-label="Video type">
      {pills.map((p) => (
        <Link key={p.label} href={p.href} aria-current={p.on ? "page" : undefined} className={`pill ${p.on ? "border-paper text-paper" : "border-line text-muted hover:text-paper"}`}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

export const parseType = (t: unknown): VideoType | null => (VIDEO_TYPES.includes(t as VideoType) ? (t as VideoType) : null);
