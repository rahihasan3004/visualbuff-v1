import Image from "next/image";
import Link from "next/link";
import { DEVELOPER, SUPPORT_URL } from "@/lib/config";
import { getBrand } from "@/lib/settings";
import bg from "../../public/landing/footer-field.webp";
import { DiscordIcon } from "./discord-icon";
import { LogoMark } from "./site-header";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/pricing", label: "Pricing" },
      { href: "/styles", label: "Styles" },
      { href: "/effects", label: "Effects" },
    ],
  },
  {
    title: "Library",
    links: [
      { href: "/fonts", label: "Fonts" },
      { href: "/resources", label: "Resources" },
      { href: "/tutorials", label: "Tutorials" },
    ],
  },
  {
    title: "Support",
    links: [
      { href: "/docs", label: "Connect your AI" },
      { href: "/report", label: "Report a problem" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
    ],
  },
];

const link = "text-sm text-white/70 transition-colors hover:text-white";

// Torn paper edge: the black page above rips open onto the dusk field. Fixed points, so it never shifts.
const tear = (() => {
  const pts = Array.from({ length: 241 }, (_, i) => {
    const x = (i / 240) * 1000;
    const y = 34 + Math.sin(i * 0.11) * 9 + Math.sin(i * 0.47) * 4 + Math.sin(i * 2.9) * 1.6 + Math.cos(i * 7.3) * 1.2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `M0,0 L1000,0 L${pts.reverse().join(" L")} Z`;
})();

export async function SiteFooter() {
  const brand = await getBrand();
  return (
    <footer className="relative isolate overflow-hidden bg-black">
      {/* Dusk photo with the links over its calm sky; the man at his desk sits low and centred. */}
      <Image src={bg} alt="" fill sizes="100vw" placeholder="blur" className="-z-20 object-cover object-bottom" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/30 via-transparent to-black/40 max-sm:from-black/60 max-sm:via-black/40" />
      <svg aria-hidden viewBox="0 0 1000 60" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[clamp(2.5rem,6vw,5rem)] w-full">
        {/* A strip of white paper fibre shows under the black edge, like a real rip. */}
        <path d={tear} fill="#ecebe6" transform="translate(0 3.5)" />
        <path d={tear} fill="#000" />
      </svg>

      <div className="mx-auto flex min-h-[clamp(34rem,48vw,46rem)] max-w-6xl flex-col px-4 pb-8 pt-[clamp(6rem,10vw,9rem)] sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-white">
              <LogoMark logo={brand.logo} size={26} />
              {brand.name}
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">Your AI directs the video. Your computer renders it.</p>
            {/* Raised 3D tile (gradient face, lit top edge, solid underside) so the community link is the footer's focal point. */}
            <a href={SUPPORT_URL} target="_blank" rel="noopener" className="group mt-6 inline-flex items-center gap-3.5 text-sm font-medium text-white">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-b from-[#7984ff] to-[#4752e0] shadow-[inset_0_1.5px_0_rgb(255_255_255/0.45),inset_0_-3px_6px_rgb(0_0_0/0.25),0_5px_0_#2c339a,0_14px_24px_-6px_rgb(40_48_160/0.8)] transition-transform duration-200 group-hover:-translate-y-0.5 group-active:translate-y-1">
                <DiscordIcon className="h-6 w-6 text-white drop-shadow-[0_2px_1px_rgb(0_0_0/0.35)]" />
              </span>
              <span>Join us on Discord<span className="block text-xs font-normal text-white/60">Help, ideas and new releases</span></span>
            </a>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            {columns.map((c) => (
              <div key={c.title}>
                <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-white">{c.title}</h2>
                <ul className="mt-4 space-y-2.5">
                  {c.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={link}>{l.label}</Link>
                    </li>
                  ))}
                  {c.title === "Support" && (
                    <li>
                      <Link href="/#earn" className={link}>Earn 30%</Link>
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-auto flex flex-col items-center gap-1 pt-16 text-center text-xs text-white/60 sm:flex-row sm:justify-between sm:text-left">
          <p>© {new Date().getFullYear()} {brand.name}. Developed by <a href={DEVELOPER.url} target="_blank" rel="author noopener" className="hover:text-white">{DEVELOPER.name}</a>.</p>
          {brand.supportEmail && <a href={`mailto:${brand.supportEmail}`} className="hover:text-white">{brand.supportEmail}</a>}
        </div>
      </div>
    </footer>
  );
}
