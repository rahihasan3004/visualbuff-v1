import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/app/(auth)/auth-shell";
import { getCurrentUser } from "@/lib/auth";
import { getPendingMembership, readClaimToken } from "@/lib/whop";
import { ClaimForm } from "./claim-form";

export const metadata: Metadata = { title: "Activate your plan" };

type Search = { token?: string | string[]; email?: string | string[] };

export default async function ClaimPage({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  if (await getCurrentUser()) redirect("/dashboard");

  const token = typeof q.token === "string" ? q.token : "";
  // The token, not the email in the address bar, says which purchase the link belongs to.
  const claim = readClaimToken(token);
  const pending = claim ? await getPendingMembership(claim.membershipId, claim.email) : null;

  return (
    <AuthShell>
      {claim && pending ? (
        <ClaimForm token={token} email={claim.email} />
      ) : (
        <div className="w-full max-w-sm">
          <h1 className="text-4xl font-medium tracking-tight">This link is no longer active</h1>
          <p className="mt-3 text-sm text-muted">
            {claim
              ? "This purchase is already on an account. Log in to use your plan."
              : "The link is not valid or is older than 24 hours."}
          </p>
          <Link href="/login" className="btn-primary mt-8 w-full">Log in</Link>
          <p className="mt-6 text-center text-sm text-muted">
            Need a new link? <a href="/report" className="text-paper underline">Contact support</a>.
          </p>
        </div>
      )}
    </AuthShell>
  );
}
