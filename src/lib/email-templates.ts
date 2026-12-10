import { SUPPORT_EMAIL, SUPPORT_EMAIL_URL } from "./config";
import { emailCard } from "./email-shell";

// Emails the site sends by itself. Admin → Emails can override subject, heading and body; the layout stays here.
export const EMAIL_TEMPLATES = {
  verifyEmail: {
    label: "Verify email",
    when: "Someone creates an account and must confirm their email.",
    subject: "Your VisualBuff code: {code}",
    heading: "Hi {name}, confirm your email",
    body: "Your 6-digit code is {code}. Enter it on the site to finish creating your account. The code works for 15 minutes.",
    button: "Enter your code",
    path: "/verify-email",
  },
  welcome: {
    label: "Welcome",
    when: "A new account is created (email or Google).",
    subject: "{name}, welcome to VisualBuff",
    heading: "Hi {name}, welcome to VisualBuff",
    body: "Your account is ready. Pick a plan, connect your AI, then describe your first video. It renders on your own computer.",
    button: "Connect your AI",
    path: "/docs",
  },
  claimPurchase: {
    label: "Claim a purchase",
    when: "A plan was bought on Whop with an email that has no account yet.",
    subject: "Your VisualBuff payment was successful",
    heading: "Your plan is waiting, {name}",
    body: "Your payment went through. Click the button to verify your email, create a password and activate your plan. The link works for 24 hours.",
    button: "Verify my email and activate my plan",
    path: "/claim",
  },
  planActive: {
    label: "Plan active",
    when: "A payment turns a plan on.",
    subject: "Your {plan} plan is active",
    heading: "You're on {plan}, {name}",
    body: "Your plan is active and your library is unlocked. Connect your AI and start your next video.",
    button: "Open your dashboard",
    path: "/dashboard",
  },
  planEnded: {
    label: "Plan ended",
    when: "A plan is cancelled, expires or a payment fails.",
    subject: "Your VisualBuff plan has ended",
    heading: "Your plan has ended, {name}",
    body: "Your access to the library has stopped. Your account is still here, and you can pick a plan any time to continue.",
    button: "Renew your plan",
    path: "/pricing",
  },
  planRenewing: {
    label: "Renewal reminder",
    when: "3 days before a plan renews automatically.",
    subject: "Your VisualBuff plan renews on {date}",
    heading: "Your plan renews on {date}",
    body: "Hi {name}, this is a reminder that your plan renews automatically on {date}. You don't need to do anything. To change it, open your dashboard.",
    button: "Open your dashboard",
    path: "/dashboard",
  },
  planEnding: {
    label: "Ending reminder",
    when: "3 days before a cancelled plan ends.",
    subject: "Your VisualBuff plan ends on {date}",
    heading: "Your plan ends on {date}",
    body: "Hi {name}, your plan is cancelled and your access stops on {date}. Renew to keep your library.",
    button: "Renew your plan",
    path: "/pricing",
  },
  reportReceived: {
    label: "Report received",
    when: "A user sends the Report a problem form.",
    subject: "We received your report",
    heading: "Thanks, {name}",
    body: "We received your report and will look into it. We'll email you if we need more details.",
    button: "Open your dashboard",
    path: "/dashboard",
  },
};

export type EmailKey = keyof typeof EMAIL_TEMPLATES;
export type EmailOverride = { subject?: string; heading?: string; body?: string };
export type EmailVars = { name?: string | null; plan?: string; date?: string; code?: string; link?: string };

export function renderEmail(key: EmailKey, site: string, vars: EmailVars, override: EmailOverride = {}) {
  const t = { ...EMAIL_TEMPLATES[key], ...Object.fromEntries(Object.entries(override).filter(([, v]) => v)) };
  const name = vars.name?.trim().split(/\s+/)[0].slice(0, 40) || "there";
  const fill = (s: string) =>
    s.replaceAll("{name}", name).replaceAll("{plan}", vars.plan ?? "your").replaceAll("{date}", vars.date ?? "soon").replaceAll("{code}", vars.code ?? "");
  const [subject, heading, body] = [fill(t.subject), fill(t.heading), fill(t.body)];
  // A claim link carries a token, so the caller can pass the whole address instead of a path.
  const url = vars.link ?? `${site}${t.path}`;
  return {
    subject,
    text: `${heading}\n\n${body}\n\n${t.button}: ${url}\n\nNeed help? Write to ${SUPPORT_EMAIL}`,
    html: `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#000">${emailCard({ site, support: SUPPORT_EMAIL_URL, heading, body, footer: "You got this email because you have a VisualBuff account.", button: { label: t.button, url } })}</body></html>`,
  };
}
