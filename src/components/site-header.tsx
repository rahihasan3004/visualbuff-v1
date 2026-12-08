"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logout } from "@/app/(auth)/actions";
import { SUPPORT_URL } from "@/lib/config";
import { DiscordIcon } from "./discord-icon";

export function LogoMark({ logo, size = 22 }: { logo: string | null; size?: number }) {
  if (logo) return <img src={logo} alt="" width={size} height={size} className="rounded object-contain" style={{ width: size, height: size }} />;
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden>
      <rect x="1" y="1" width="20" height="20" rx="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 6.5v9l8-4.5z" fill="var(--color-ember)" />
    </svg>
  );
}

// Library mega menu: a big featured card on the left, the sections with thumbnails on the right.
const library = [
  { href: "/styles", label: "Styles", note: "Complete looks with taste frames", img: "/hero-card-saas.webp" },
  { href: "/effects", label: "Effects", note: "Named effects your AI can use", img: "/effects/before-after-slider.webp" },
  { href: "/resources", label: "Resources", note: "Textures, overlays, maps, UI pieces", img: "/hero-card-vox.webp" },
  { href: "/fonts", label: "Fonts", note: "Licensed type for every video", img: "/hero-card-talking.webp", sub: true },
];

// Small hover previews for the main links: a picture strip plus quick links, same look as the Explore menu.
const menus: Record<string, { imgs: string[]; items: { href: string; label: string; note: string }[] }> = {
  "/styles": {
    imgs: ["/hero-card-saas.webp", "/hero-card-vox.webp", "/hero-card-talking.webp"],
    items: [
      { href: "/styles", label: "All styles", note: "Every look in one place" },
      { href: "/styles/kinetic-edit", label: "Kinetic Edit", note: "Bold creator type" },
      { href: "/styles/saas-launch", label: "SaaS Launch", note: "Product and app reels" },
      { href: "/styles/talking-head", label: "Talking Head", note: "Presenter and podcast edits" },
    ],
  },
  "/effects": {
    imgs: ["/effects/before-after-slider.webp", "/effects/crt-graph.webp", "/effects/digital-punch-in.webp"],
    items: [{ href: "/effects", label: "All effects", note: "Copy a name, your AI builds it" }],
  },
  "/resources": {
    imgs: ["/hero-card-vox.webp", "/effects/color-dial-grade.webp", "/hero-card-talking.webp"],
    items: [
      { href: "/resources", label: "Resource packs", note: "Textures, overlays, maps, UI" },
      { href: "/fonts", label: "Fonts", note: "Licensed type for every video" },
    ],
  },
  "/tutorials": {
    imgs: ["/effects/focus-pull-label.webp", "/effects/beat-track-markers.webp", "/effects/comment-bubble-reply.webp"],
    items: [
      { href: "/tutorials", label: "Video tutorials", note: "Watch, then make your own" },
      { href: "/docs", label: "Connect your AI", note: "Claude, Codex, Cursor setup" },
    ],
  },
};

const navLink = "rounded-lg px-3 py-2 font-medium text-paper/70 transition-colors hover:bg-white/[0.06] hover:text-paper";

// Wide black bar with a dotted frame: logo left, links centred, actions right.
// Pages are cached for everyone, so who is signed in comes from the browser. Asked again after each navigation
// because logging in or out moves to another page.
function useMe() {
  const pathname = usePathname();
  const [me, setMe] = useState<{ signedIn: boolean; admin: boolean; name?: string | null; email?: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((m) => live && setMe(m))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [pathname]);
  return [me, setMe] as const;
}

export function SiteHeader({ brand }: { brand: { name: string; logo: string | null } }) {
  const [me, setMe] = useMe();
  const user = me?.signedIn ? me : null;
  const signOut = () => setMe({ signedIn: false, admin: false });
  const links = [
    { href: "/styles", label: "Styles" },
    { href: "/effects", label: "Effects" },
    { href: "/resources", label: "Resources" },
    { href: "/tutorials", label: "Tutorials" },
    { href: "/docs", label: "Connect" },
    { href: "/pricing", label: "Pricing" },
    ...(user?.admin ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-black/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <LogoMark logo={brand.logo} />
          <img src="/brand/wordmark.png" alt={brand.name} className="max-w-none" style={{ height: 18, width: "auto" }} />
        </Link>
        <nav className="flex flex-1 items-center gap-0.5 whitespace-nowrap text-sm lg:ml-4">
          {/* Opens on hover and on keyboard focus. The padding bridges the gap so the pointer can reach the panel. */}
          <div className="group/library relative hidden lg:block">
            <button type="button" aria-haspopup="true" className={`flex items-center gap-1.5 border border-white/15 bg-white/[0.05] ${navLink}`}>
              Explore
              <svg viewBox="0 0 12 12" aria-hidden className="h-3 w-3 transition-transform group-hover/library:rotate-180 group-has-[:focus-visible]/library:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
            </button>
            <div className="invisible absolute left-0 top-full pt-3 opacity-0 transition duration-150 group-hover/library:visible group-hover/library:opacity-100 group-has-[:focus-visible]/library:visible group-has-[:focus-visible]/library:opacity-100">
              <div className="grid w-[44rem] grid-cols-[1.1fr_1fr] gap-3 rounded-2xl border border-white/10 bg-ink-2/95 p-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.95)] backdrop-blur-xl">
                <Link href="/styles" className="group/feat relative overflow-hidden rounded-xl border border-white/10">
                  <img src="/hero-card-saas.webp" alt="" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover/feat:scale-105" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-4 pt-12">
                    <p className="text-lg font-semibold text-paper">Styles</p>
                    <p className="text-sm text-paper/70">Pick frames, copy one prompt, get the look.</p>
                  </div>
                </Link>
                <div className="flex flex-col gap-1">
                  {library.map((l) => (
                    <Link key={l.href} href={l.href} className={`flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-white/[0.07] ${l.sub ? "ml-6" : ""}`}>
                      <img src={l.img} alt="" className={`${l.sub ? "h-9 w-14" : "h-12 w-20"} shrink-0 rounded-lg border border-white/10 object-cover`} />
                      <span>
                        <span className="block font-medium text-paper">{l.label}</span>
                        <span className="block text-xs text-muted">{l.note}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
          {links.map((l) => {
            const m = menus[l.href];
            if (!m) return <Link key={l.href} href={l.href} className={`hidden lg:block ${navLink}`}>{l.label}</Link>;
            return (
              <div key={l.href} className="group/menu relative hidden lg:block">
                <Link href={l.href} className={`block ${navLink}`}>{l.label}</Link>
                <div className="invisible absolute left-1/2 top-full w-[22rem] -translate-x-1/2 pt-3 opacity-0 transition duration-150 group-hover/menu:visible group-hover/menu:opacity-100 group-has-[:focus-visible]/menu:visible group-has-[:focus-visible]/menu:opacity-100">
                  <div className="rounded-2xl border border-white/10 bg-ink-2/95 p-2 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.95)] backdrop-blur-xl">
                    <Link href={l.href} className="grid grid-cols-3 gap-1.5 overflow-hidden rounded-xl">
                      {m.imgs.map((src) => <img key={src} src={src} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />)}
                    </Link>
                    <div className="mt-1.5 flex flex-col">
                      {m.items.map((it) => (
                        <Link key={it.href} href={it.href} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-white/[0.07]">
                          <span className="font-medium text-paper">{it.label}</span>
                          <span className="text-xs text-muted">{it.note}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <a href={SUPPORT_URL} target="_blank" rel="noopener" className={`hidden items-center gap-1.5 lg:flex ${navLink}`}>
            <DiscordIcon className="h-4 w-4 text-[#8b93ff]" /> Support
          </a>
        </nav>
        {/* Hidden (not removed) until the browser knows who is signed in, so the bar doesn't jump or flash the wrong links. */}
        <div className={`flex items-center gap-1 whitespace-nowrap text-sm transition-opacity ${me ? "" : "opacity-0"}`}>
          {user ? (
            <>
              <Link href="/dashboard" className="btn-chrome !px-3.5 !py-2 sm:!px-5">Dashboard</Link>
              {/* Profile menu: opens on hover and keyboard focus, like Explore. */}
              <div className="group/me relative ml-1.5">
                <Link href="/account" aria-label="Your account" className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-gradient-to-br from-[#FF6619] to-[#a8360a] text-sm font-semibold uppercase text-white ring-offset-2 ring-offset-black transition hover:ring-2 hover:ring-white/30">
                  {(user.name || user.email || "?").trim()[0]}
                </Link>
                <div className="invisible absolute right-0 top-full pt-3 opacity-0 transition duration-150 group-hover/me:visible group-hover/me:opacity-100 group-has-[:focus-visible]/me:visible group-has-[:focus-visible]/me:opacity-100">
                  <div className="w-64 rounded-2xl border border-white/10 bg-ink-2/95 p-1.5 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.95)] backdrop-blur-xl">
                    <div className="border-b border-white/10 px-3 pb-2.5 pt-2">
                      <p className="truncate font-medium text-paper">{user.name || "Your account"}</p>
                      <p className="truncate text-xs text-paper/50">{user.email}</p>
                    </div>
                    <Link href="/account" className="mt-1 block rounded-lg px-3 py-2 text-paper/80 hover:bg-white/[0.07] hover:text-paper">Account &amp; billing</Link>
                    <Link href="/dashboard" className="block rounded-lg px-3 py-2 text-paper/80 hover:bg-white/[0.07] hover:text-paper">Dashboard</Link>
                    <form action={logout} onSubmit={signOut} className="mt-1 border-t border-white/10 pt-1">
                      <button className="w-full rounded-lg px-3 py-2 text-left text-paper/60 hover:bg-white/[0.07] hover:text-paper">Log out</button>
                    </form>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className={`hidden sm:block ${navLink}`}>Log in</Link>
              <Link href="/signup" className="btn-chrome !px-3.5 !py-2 sm:!px-5">Start creating</Link>
            </>
          )}
          {/* Phones and tablets: the links don't fit in the bar, so they live in a menu. */}
          <details className="group relative lg:hidden">
            <summary aria-label="Menu" className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-lg text-muted hover:text-paper [&::-webkit-details-marker]:hidden">
              <svg viewBox="0 0 20 20" aria-hidden className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M3 6h14M3 10h14M3 14h14" className="group-open:hidden" />
                <path d="M5 5l10 10M15 5L5 15" className="hidden group-open:block" />
              </svg>
            </summary>
            <div className="absolute right-0 top-12 flex w-56 flex-col rounded-xl border border-white/10 bg-ink-2 p-1.5 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.9)]">
              {[...library.filter((l) => l.sub), ...links].map((l) => (
                <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2.5 text-muted hover:bg-white/[0.05] hover:text-paper">{l.label}</Link>
              ))}
              <a href={SUPPORT_URL} target="_blank" rel="noopener" className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-muted hover:bg-white/[0.05] hover:text-paper">
                <DiscordIcon className="h-4 w-4 text-[#8b93ff]" /> Support on Discord
              </a>
              {!user && (
                <Link href="/login" className="mt-1.5 rounded-lg border-t border-line px-3 py-2.5 text-muted hover:bg-white/[0.05] hover:text-paper sm:hidden">Log in</Link>
              )}
              {user && (
                <form action={logout} onSubmit={signOut} className="border-t border-line pt-1.5 mt-1.5">
                  <button className="w-full rounded-lg px-3 py-2.5 text-left text-muted hover:bg-white/[0.05] hover:text-paper">Log out</button>
                </form>
              )}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
