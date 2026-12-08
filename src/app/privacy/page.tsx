import type { Metadata } from "next";
import { SUPPORT_URL } from "@/lib/config";
import { getBrand } from "@/lib/settings";

export const metadata: Metadata = { title: "Privacy policy" };

const H = ({ children }: { children: string }) => <h2 className="pt-4 text-lg font-medium text-paper">{children}</h2>;

export default async function PrivacyPage() {
  const brand = await getBrand();
  const name = brand.name;
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      <h1 className="headline">Privacy policy</h1>
      <div className="mt-8 space-y-4 text-sm leading-relaxed text-muted">
        <p>Last updated 1 November 2026. This policy explains what {name} collects and how it is used.</p>
        <H>What we collect</H>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your account details: email address, name, and a protected form of your password if you set one.</li>
          <li>If you sign in with Google: your name, email address and profile picture from your Google account.</li>
          <li>Your plan and its status, and the styles and effects you pick. Payments are handled by Whop; we never see your card details.</li>
          <li>Activity from your AI tools on {name}, such as which tools were used and the video brief sent to start a project.</li>
          <li>An ElevenLabs API key, only if you saved one. It is stored encrypted.</li>
          <li>Cookies that keep you signed in, and one that records an affiliate link you arrived through.</li>
        </ul>
        <H>How we use it</H>
        <p>We use this information to sign you in, give you what your plan includes, provide support, keep the service secure and understand how it is used. We don&apos;t sell your data and don&apos;t use it for advertising.</p>
        <H>Google user data</H>
        <p>Data from Google is used only to create your account and sign you in. It is not sold, not shared with others except the providers below, and not used for advertising or to train AI models.</p>
        <H>Who handles it for us</H>
        <p>Vercel hosts the site, Supabase stores the data, Whop processes payments, and Google provides Google sign-in. Each handles data only as needed to provide its service.</p>
        <H>Keeping and deleting your data</H>
        <p>We keep your data while your account exists. To see, correct or delete it, contact us and we&apos;ll do so, except for records we must keep by law.</p>
        <H>Contact</H>
        <p>
          {brand.supportEmail && <>Email <a className="underline" href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a> or ask </>}
          {!brand.supportEmail && "Ask "}on our <a className="underline" href={SUPPORT_URL}>Discord</a>.
        </p>
      </div>
    </div>
  );
}
