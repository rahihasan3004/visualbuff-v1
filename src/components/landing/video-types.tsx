import Link from "next/link";
import { Clip } from "./clip";
import { SectionHead } from "./section-head";
import { stagger } from "./motion";

// Bento of real clips made with the engine (public/showcase), so each tile is the result itself.
// Wide tiles take landscape clips, tall tiles take vertical ones. `img` = a still from the style library instead.
const types = [
  { title: "SaaS launches", line: "Your product UI, in motion.", clip: "claude-ad", span: "lg:col-span-2 lg:row-span-2" },
  { title: "Talking heads", line: "Cut, captioned, on the beat.", clip: "talk-real", span: "lg:row-span-2" },
  { title: "Reels & ads", line: "Hooks for Reels, TikTok, Shorts.", clip: "talk-2", span: "lg:row-span-2" },
  { title: "Explainers", line: "Collage stories, documentary style.", img: "/hero-card-vox.webp", span: "lg:col-span-2 lg:row-span-2" },
  { title: "3D reveals", line: "Products that build themselves.", clip: "demo-keys", span: "lg:row-span-2" },
  { title: "Data stories", line: "Numbers that count up and land.", clip: "talk-3", span: "lg:row-span-2" },
];

export function VideoTypes() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
      <SectionHead title="What can it make?" />
      <div className="mt-12 grid auto-rows-[11rem] sm:auto-rows-[13rem] gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {types.map((v, i) => (
          <Link
            key={v.title}
            href="/styles"
            className={`reveal group relative isolate flex flex-col justify-end overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-5 ${v.span} row-span-2`}
            style={stagger(i % 4)}
          >
            <div className="absolute inset-0 -z-10 transition-transform duration-700 ease-out group-hover:scale-[1.04]">
              {v.clip ? <Clip name={v.clip} /> : <img src={v.img} alt="" loading="lazy" className="h-full w-full object-cover" />}
            </div>
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/20 to-transparent to-55%" />
            <h3 className="text-xl font-semibold tracking-[-0.02em]">{v.title}</h3>
            <p className="mt-1 text-sm text-white/65">{v.line}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
