import Link from "next/link";

const githubIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.2.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .4.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
  </svg>
);

const linkedinIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.7-2 4 0 4.4 2.6 4.4 6V21h-4v-5.6c0-1.4 0-3.1-1.9-3.1s-2.1 1.5-2.1 3V21H9z" />
  </svg>
);

// Login and signup share one card. Only OAuth works: password sign-in is turned off.
export function AuthForm({
  mode,
  next,
  googleEnabled,
  error,
}: {
  mode: "login" | "signup";
  next?: string;
  googleEnabled: boolean;
  error?: string;
}) {
  const googleHref = `/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const suffix = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-4xl font-medium tracking-tight">{mode === "login" ? "Log in" : "Create account"}</h1>
      <p className="mt-3 text-sm text-muted">
        {mode === "login" ? "Continue to your dashboard." : "Then pick a plan and connect your AI."}
      </p>

      <div className="mt-8 space-y-3">
        <a href={googleHref} className="btn-ghost w-full">
          <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          {mode === "signup" ? "Sign up with Google" : "Continue with Google"}
        </a>

        <button type="button" className="btn-ghost w-full" title="Coming soon" disabled>
          {githubIcon}
          {mode === "signup" ? "Sign up with GitHub" : "Continue with GitHub"}
        </button>

        <button type="button" className="btn-ghost w-full" title="Coming soon" disabled>
          {linkedinIcon}
          {mode === "signup" ? "Sign up with LinkedIn" : "Continue with LinkedIn"}
        </button>
      </div>

      {!googleEnabled && (
        <p className="mt-6 rounded-lg border border-line bg-white/5 px-3 py-2 text-sm text-muted">
          Google sign-in is not set up yet. Add the Google client ID and secret in the admin settings.
        </p>
      )}
      {message(error)}

      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href={`/signup${suffix}`} className="text-paper underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Have an account?{" "}
            <Link href={`/login${suffix}`} className="text-paper underline">
              Log in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

function message(text?: string) {
  if (!text) return null;
  return <p className="mt-6 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{text}</p>;
}
