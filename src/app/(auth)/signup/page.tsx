import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { googleReady } from "@/lib/settings";
import { AuthForm } from "../auth-form";
import { AuthShell } from "../auth-shell";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage(props: PageProps<"/signup">) {
  const q = await props.searchParams;
  const next = typeof q.next === "string" ? safeNext(q.next) : undefined;
  if (await getCurrentUser()) redirect(safeNext(next));
  return (
    <AuthShell>
      <AuthForm mode="signup" next={next} googleEnabled={await googleReady()} />
      <p className="mt-6 max-w-sm text-xs text-faint">
        By creating an account you agree to the <a href="/terms" className="underline">terms and engine licence</a>.
      </p>
    </AuthShell>
  );
}
