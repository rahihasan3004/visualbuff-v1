import type { Metadata } from "next";
import Link from "next/link";
import { ConnectGuide } from "@/components/connect-guide";
import { getCurrentUser } from "@/lib/auth";
import { getBrand } from "@/lib/settings";

export const metadata: Metadata = { title: "Connect your AI", description: "Connect Claude, Claude Code, Codex, Cursor or Antigravity to the MotionSmith MCP and start making motion graphics with AI." };

export default async function DocsPage() {
  const [user, brand] = await Promise.all([getCurrentUser(), getBrand()]);
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-28 lg:self-start">
      <h1 className="headline">Connect your AI</h1>
      <p className="mt-5 text-muted">
        Add {brand.name} to your AI app once. Every video you ask for after that uses it. Needs an active plan.
        {!user && (
          <>
            {" "}
            <Link href="/signup" className="text-paper underline">Create an account</Link> first.
          </>
        )}
      </p>
      <div aria-hidden className="relative mt-8 h-px bg-white/15"><span className="absolute inset-y-0 left-0 w-16 bg-ember" /></div>
      <p className="mt-4 text-sm text-muted">About two minutes. Works with Claude, Claude Code, Codex, Cursor and Antigravity.</p>
      </div>
      <div className="min-w-0">
        <ConnectGuide />
      </div>
    </div>
  );
}
