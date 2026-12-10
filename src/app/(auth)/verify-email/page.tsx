import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthShell } from "../auth-shell";
import { VerifyForm } from "../verify-form";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage(props: PageProps<"/verify-email">) {
  const q = await props.searchParams;
  if (await getCurrentUser()) redirect("/dashboard");
  const email = typeof q.email === "string" ? q.email.slice(0, 200) : "";
  return (
    <AuthShell>
      <VerifyForm email={email} />
    </AuthShell>
  );
}
