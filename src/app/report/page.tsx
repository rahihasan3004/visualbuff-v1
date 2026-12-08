import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report a problem", robots: { index: false } };

export default async function ReportPage() {
  await requireUser("/report");
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
      <h1 className="headline">Report a problem</h1>
      <p className="mt-4 text-sm text-muted">Tell us what went wrong. Screenshots help us fix it faster.</p>
      <ReportForm />
    </div>
  );
}
