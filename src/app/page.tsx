import { Earn } from "@/components/landing/earn";
import { HowItWorks } from "@/components/landing/how-it-works";
import { VideoTypes } from "@/components/landing/video-types";
import { InTheBox } from "@/components/landing/in-the-box";
import { SectionHead } from "@/components/landing/section-head";
import { stagger } from "@/components/landing/motion";
import { Scene } from "@/components/landing/scene";
import { PriceHeadline } from "@/components/landing/price-headline";
import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { AsciiHead } from "@/components/ascii-head";
import { HeroCard } from "@/components/hero-card";
import { ShowcaseRing } from "@/components/showcase-ring";
import { getBrand } from "@/lib/settings";
import { librarySummary, savingsOf } from "@/lib/access";
import { PlanCard, planButton } from "@/components/plan-card";
import { adminExists } from "@/lib/setup";
import { SUPPORT_URL } from "@/lib/config";
import { DiscordIcon } from "@/components/discord-icon";
import { TutorialNudge } from "@/components/tutorial-nudge";
import { listTutorials } from "@/lib/tutorials";


// Hero cards: frames cropped from the style contact sheets and a talking-head reel.
const heroCards = [
  { title: "SaaS Launch", img: "/hero-card-saas.webp" },
  { title: "Vox Explainer", img: "/hero-card-vox.webp" },
  { title: "Talking Head Videos", img: "/hero-card-talking.webp" },
];

// Cuts from real projects made with the engine (vertical demo clips mixed in with the 16:9 ones).
const showcase = ["banger-1", "talk-1", "demo-ui", "claude-ad", "talk-2", "banger-2", "demo-3d", "laptop", "talk-3", "banger-3", "demo-keys", "talk-real"];

const faqs = (name: string) => [
  {
    q: `What is ${name}?`,
    a: `A subscription that teaches your AI to make motion-graphics videos. ${name} gives it video engines, styles, effects, sound effects, fonts and voice-over, and your AI animates and renders the video on your computer.`,
  },
  {
    q: "Do I need editing or coding skills?",
    a: "No. Describe the video in plain words, drop in references if you have them, and your AI does the rest: the setup, the animation, the sound and the export.",
  },
  {
    q: "Which AI apps work?",
    a: `Any MCP-capable agent with file and terminal access: Claude Code, Cursor, Windsurf and similar. Claude Desktop works with the free ${name} Companion, which gives it a workspace folder to render in.`,
  },
  {
    q: "What type of videos can it make?",
    a: "SaaS launches and product promos, documentary-style explainers, talking-head edits with captions, ads and hooks for social media, data stories and logo reveals, in vertical, square or landscape.",
  },
  {
    q: "What's included in the package?",
    a: "Every video engine, the style library, 40+ named effects, a sound design framework with sound effects, fonts and textures. New engines and packs are added to your subscription as they ship.",
  },
  {
    q: "Where does the video get rendered?",
    a: `On your own computer. ${name} sends the instructions to your AI; rendering uses your machine. We never see your footage or references.`,
  },
  {
    q: "What do I need installed?",
    a: "Nothing up front. The first time you connect, your AI sets up your computer itself: FFmpeg, a headless browser for rendering, and Python with the analysis and speech models.",
  },
  {
    q: "Can I choose the look?",
    a: "Yes. Pick a style from the library, or send your AI a reference video or a link to one and it builds your video in that look.",
  },
  {
    q: "Can I change the video afterwards?",
    a: "Yes, any time, and it's no big deal. Just tell your AI what you'd like different (a word, a colour, the timing, a sound) and it updates the video for you.",
  },
  {
    q: "How does voice-over work?",
    a: "With ElevenLabs. Connect ElevenLabs to Claude (Settings → Connectors) and your AI voices your videos with your own ElevenLabs voices.",
  },
  {
    q: "Who owns the videos I make?",
    a: "You do. Finished videos can be used for personal and commercial work, depending on your plan. The engines stay licensed to your account and can't be shared or resold.",
  },
  {
    q: "Can I cancel any time?",
    a: "Yes. Manage or cancel your subscription from the dashboard. Access continues until the end of the period you paid for.",
  },
];



export default async function Home() {
  // A fresh install has no admin yet: send the owner to first-run setup.
  if (!(await adminExists())) redirect("/setup");
  const [plansList, brand, library, tutorials] = await Promise.all([
    db.select().from(plans).where(eq(plans.active, true)).orderBy(asc(plans.sort), asc(plans.name)),
    getBrand(),
    librarySummary(),
    listTutorials({ published: true }),
  ]);
  const firstTutorial = tutorials.videos[0];
  const name = brand.name;
  const packageNumbers = [
    { value: library.styles, title: "Styles" },
    { value: library.fonts, title: "Fonts" },
    { value: library.resources, title: "Resource packs" },
    { value: library.sounds, title: "Sound effects" },
    { value: 1, title: "Sound design framework" },
    { value: library.effects, title: "Effects" },
  ];
  return (
    <div>
      <section className="hero-panel relative isolate overflow-hidden px-4 pt-[6vh] text-center">
        {/* Editorial grid behind the headline, plus a deep violet floor the head rises out of. */}
        <div aria-hidden className="scene-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_50%_30%,#000_15%,transparent_65%)]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[radial-gradient(70%_60%_at_50%_75%,color-mix(in_oklab,var(--color-ember)_22%,transparent),transparent_70%)]" />
        <h1 className="hero-word !block text-[clamp(2.5rem,min(10vh,12vw),5.5rem)] font-semibold leading-[0.92] tracking-[-0.05em] text-white">
          Meet {name}<span className="text-ember">.</span>
        </h1>
        <p className="hero-word !block mx-auto mt-4 max-w-md text-base text-muted" style={{ animationDelay: "0.12s" }}>
          The motion design MCP. Your AI directs videos you didn&apos;t know it could make.
        </p>
        <div className="hero-word mt-[3vh]" style={{ animationDelay: "0.24s" }}>
          <Link href="/signup" className="btn-chrome !rounded-lg">
            <span aria-hidden>▶</span> Start creating
          </Link>
          <a
            href="#earn"
            className="mx-auto mt-4 flex w-fit items-center gap-2 text-sm text-muted transition-colors hover:text-paper"
          >
            <span className="font-semibold text-ember">Earn 30%</span> of every payment you bring in <span aria-hidden>→</span>
          </a>
        </div>

        <div className="relative mx-auto mt-[2vh] w-full max-w-[min(40rem,72vh)]">
          <div className="relative z-10 flex items-end justify-center gap-2 sm:gap-8">
            {heroCards.map((c, i) => (
              // Wrapper holds the tilt, the link plays the intro and float, HeroCard follows the cursor.
              <div key={c.title} className={`relative w-[31%] max-w-52 hover:z-20 ${["-rotate-[9deg] translate-y-6", "-translate-y-1", "rotate-[9deg] translate-y-6"][i]}`}>
                <Link href="/styles" className="hero-card !block" style={{ animationDelay: `${0.95 + i * 0.12}s, ${2.05 + i * 0.12}s` }}>
                  <HeroCard className="overflow-hidden rounded-xl border border-white/10 bg-black text-left shadow-[0_25px_50px_-12px_rgb(0_0_0/0.45)] will-change-transform">
                    <div className="aspect-[16/10] overflow-hidden">
                      <img src={c.img} alt="" className="h-full w-full object-cover" />
                    </div>
                    <p className="flex items-baseline gap-2 px-2 py-1.5 sm:whitespace-nowrap sm:px-3 sm:py-2 text-[clamp(0.7rem,2vh,0.95rem)] font-medium leading-tight text-white"><span className="hidden font-mono text-[0.75em] text-ember sm:inline">0{i + 1}</span>{c.title}</p>
                  </HeroCard>
                </Link>
              </div>
            ))}
          </div>
          {/* Head in two layers with small "more styles" cards between: the back layer is only the hole, the face in front is drawn as ASCII. */}
          <div className="hero-word !block relative mx-auto mt-[1%] w-[58%]" style={{ animationDelay: "0.36s" }}>
            <img src="/hero-head-back.webp" alt="" className="block w-full" />
            {[
              { left: "19%", top: "0%", rot: "-5deg", n: false },
              { left: "35%", top: "-4%", rot: "-2deg", n: false },
              { left: "51%", top: "-3%", rot: "2deg", n: true },
              { left: "67%", top: "1%", rot: "5deg", n: false },
            ].map((c, i) => (
              <div
                key={c.left}
                className="hero-pop absolute aspect-[4/3] w-[14%] overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b from-[#3d3a36] to-[#1c1b19] shadow-lg"
                style={{ left: c.left, top: c.top, rotate: c.rot, animationDelay: `${0.75 + i * 0.07}s` }}
              >
                {c.n ? (
                  <span className="absolute inset-0 flex items-center justify-center font-display text-[clamp(0.6rem,2.2vh,1.1rem)] text-white/90">5+</span>
                ) : (
                  <>
                    <span className="absolute left-1/2 top-[24%] h-[26%] w-[20%] -translate-x-1/2 rounded-full bg-[#6f6a64]" />
                    <span className="absolute left-1/2 top-[52%] h-[48%] w-[46%] -translate-x-1/2 rounded-t-[45%] bg-[#6f6a64]" />
                  </>
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent to-60%" />
              </div>
            ))}
            <AsciiHead src="/hero-head-front.webp" className="absolute inset-0 block h-full w-full" />
          </div>
        </div>
      </section>

      <section className="relative overflow-x-clip pb-10 pt-24">
        <div className="reveal px-4 text-center">
          <h2 className="text-[clamp(2.5rem,5.5vw,4.75rem)] font-semibold leading-[0.92] tracking-[-0.05em]">Made with {name}</h2>
          <p className="mt-4 text-sm text-muted">Real videos, directed by AI. Rendered on a laptop.</p>
          <Link href="/styles" className="btn mt-6 border border-line text-paper hover:border-paper">
            Browse styles <span aria-hidden>→</span>
          </Link>
        </div>
        <ShowcaseRing clips={showcase} />
      </section>

      <HowItWorks name={name} />

      <VideoTypes />

      <InTheBox counts={packageNumbers} />

      <Scene img="/landing/scene-price.webp" position="50% 70%" className="py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <PriceHeadline as="h2" />
        {plansList.length === 0 ? (
          <p className="mt-8 text-muted">Plans are being finalised. Check back soon.</p>
        ) : (
          <div className="mx-auto mt-14 grid max-w-5xl items-center gap-5 md:grid-cols-[1fr_1.15fr_1fr]">
            {plansList.map((p, i) => {
              const save = savingsOf(p, plansList);
              return (
                <div key={p.id} style={stagger(i)} className="reveal">
                  <PlanCard plan={p} save={save} library={library} tone={i}>
                    <Link href="/pricing" className={planButton(Boolean(save))}>
                      Get {p.name}
                    </Link>
                  </PlanCard>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </Scene>

      <Earn name={name} />

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <SectionHead title="Questions, answered." />
        <div className="mt-12 border-b border-line">
          {faqs(name).map((f, i) => (
            <details key={f.q} className="faq reveal border-t border-line" style={stagger(i % 4)}>
              <summary className="flex cursor-pointer list-none items-center gap-6 py-5 text-lg transition-[padding,color] duration-300 hover:pl-2 hover:text-white">
                <span className="flex-1">{f.q}</span>
                <span aria-hidden className="faq-icon text-2xl leading-none text-muted">+</span>
              </summary>
              <p className="faq-body max-w-2xl pb-6 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
        <a
          href={SUPPORT_URL}
          target="_blank"
          rel="noopener"
          className="group mt-10 flex items-center gap-5 rounded-2xl border border-[#5865f2]/30 bg-[#5865f2]/[0.08] p-5 transition-colors hover:border-[#5865f2]/60 hover:bg-[#5865f2]/[0.14] sm:p-6"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#5865f2] text-white">
            <DiscordIcon className="h-6 w-6" />
          </span>
          <span className="flex-1">
            <span className="block text-lg font-medium">Still have a question?</span>
            <span className="block text-sm text-muted">Ask us on Discord and we&apos;ll help you out.</span>
          </span>
          <span aria-hidden className="text-xl text-muted transition-transform group-hover:translate-x-1 group-hover:text-paper">→</span>
        </a>
      </section>
      {firstTutorial && <TutorialNudge youtubeId={firstTutorial.youtubeId} />}
    </div>
  );
}
