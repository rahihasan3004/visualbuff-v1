import { PageBackdrop } from "@/components/page-backdrop";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { AnnouncementBar } from "@/components/announcement-bar";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getAnnouncement } from "@/lib/announcements";
import { getBrand } from "@/lib/settings";
import { baseUrl, DEVELOPER } from "@/lib/config";

// Pages that don't depend on who is visiting (home, terms, tutorials...) are built once and refreshed at most every
// once a day (admin saves refresh them at once via revalidatePath), instead of rendering on every visit. Pages that read the visitor's session still render per request.
export const revalidate = 86400;

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const instrumentSerif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  return {
    // Makes the social preview image (opengraph-image.jpg / twitter-image.jpg) URLs absolute.
    metadataBase: new URL(baseUrl()),
    title: { default: `${brand.name} — AI Motion Design MCP for Claude, Cursor and Codex`, template: `%s · ${brand.name}` },
    description: `${brand.name} is an AI motion design MCP. Connect Claude, Cursor, Codex or any MCP agent, describe a video, and your AI makes motion graphics and renders them on your own computer.`,
    authors: [{ name: DEVELOPER.name, url: DEVELOPER.url }],
    creator: DEVELOPER.name,
    alternates: { canonical: "./" },
    openGraph: { siteName: brand.name, type: "website" },
    twitter: { card: "summary_large_image" },
    ...(brand.logo ? { icons: { icon: brand.logo } } : {}),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [brand, announcement] = await Promise.all([getBrand(), getAnnouncement()]);
  // Tells search engines what the site is and who built it.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: brand.name,
    url: baseUrl(),
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Windows, macOS, Linux",
    description: "AI motion design MCP that lets Claude, Cursor, Codex and other AI agents make motion graphics videos.",
    author: { "@type": "Person", name: DEVELOPER.name, url: DEVELOPER.url },
  };
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
      // Keeps the admin accent's hue but makes it vivid (the stored one looked faded).
      style={{ "--color-ember": `oklch(from ${brand.accent} 0.64 max(c, 0.2) h)` } as CSSProperties}
    >
      <body className="flex min-h-full flex-col">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\u003c") }} />
        {announcement && <AnnouncementBar id={announcement.id} message={announcement.message} url={announcement.linkUrl} />}
        <SiteHeader brand={{ name: brand.name, logo: brand.logo }} />
        <main className="relative isolate flex-1">
          <PageBackdrop />
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
