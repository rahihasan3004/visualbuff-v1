import { requireAdmin } from "@/lib/auth";
import { SaveButton } from "@/components/save-button";
import { baseUrl, SUPPORT_EMAIL_URL } from "@/lib/config";
import { EMAIL_TEMPLATES, renderEmail, type EmailKey } from "@/lib/email-templates";
import { getSettings } from "@/lib/settings";
import { saveEmail, sendTestEmail } from "./actions";
import { BroadcastForm } from "./broadcast-form";

export default async function AdminEmails() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const saved = (await getSettings()).emails;
  const keys = Object.keys(EMAIL_TEMPLATES) as EmailKey[];
  return (
    <div className="space-y-5">
      <section className="card">
        <h2 className="display text-3xl">Send an update</h2>
        <p className="mb-5 text-sm text-muted">Goes through Kit to everyone who opted in, with an unsubscribe link added by Kit. Blank lines start a new paragraph.</p>
        <BroadcastForm site={baseUrl()} support={SUPPORT_EMAIL_URL} />
      </section>
      <p className="max-w-3xl text-sm text-muted">
        Emails the site sends by itself. Use {"{name}"} for the person&apos;s first name, {"{plan}"} for their plan and {"{date}"} for the reminder date. Empty a field to go back to the original text.
      </p>
      {keys.map((key) => {
        const t = EMAIL_TEMPLATES[key];
        const o = saved[key] ?? {};
        return (
          <details key={key} className="card">
            <summary className="cursor-pointer">
              <span className="text-lg font-medium">{t.label}</span>
              <span className="ml-3 text-sm text-muted">{t.when}</span>
            </summary>
            <div className="mt-5">
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-4">
                <form action={saveEmail} className="space-y-4">
                  <input type="hidden" name="key" value={key} />
                  <div>
                    <label className="label" htmlFor={`${key}-subject`}>Subject</label>
                    <input id={`${key}-subject`} name="subject" defaultValue={o.subject || t.subject} className="input" />
                  </div>
                  <div>
                    <label className="label" htmlFor={`${key}-heading`}>Heading</label>
                    <input id={`${key}-heading`} name="heading" defaultValue={o.heading || t.heading} className="input" />
                  </div>
                  <div>
                    <label className="label" htmlFor={`${key}-body`}>Text</label>
                    <textarea id={`${key}-body`} name="body" rows={5} defaultValue={o.body || t.body} className="input" />
                  </div>
                  <SaveButton />
                </form>
                <form action={sendTestEmail}>
                  <input type="hidden" name="key" value={key} />
                  <SaveButton>Send me a test</SaveButton>
                </form>
              </div>
              <iframe title={`${t.label} preview`} sandbox="" srcDoc={renderEmail(key, baseUrl(), { name: "Alex", plan: "Pro", date: "12 December" }, o).html} className="h-[34rem] w-full rounded-lg border border-line bg-black" />
            </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}
