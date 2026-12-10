import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { googleReady } from "@/lib/settings";
import { AuthForm } from "../auth-form";
import { AuthShell } from "../auth-shell";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage(props: PageProps<"/login">) {
  const q = await props.searchParams;
  const next = typeof q.next === "string" ? safeNext(q.next) : undefined;
  if (await getCurrentUser()) redirect(safeNext(next));
  const error =
    q.error === "google"
      ? "Google sign-in failed. Please try again."
      : q.error === "google_failed"
        ? "Google sign-in failed. Please try again."
        : undefined;
  return (
    <AuthShell>
      <AuthForm mode="login" next={next} googleEnabled={await googleReady()} error={error} />
    </AuthShell>
  );
}
