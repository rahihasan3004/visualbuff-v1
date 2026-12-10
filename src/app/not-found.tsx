import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6 py-24">
      <div className="mx-auto max-w-lg text-center">
        <p className="eyebrow">404</p>
        <h1 className="display mt-4 text-5xl">Page not found</h1>
        <p className="mt-5 text-muted">The page you are looking for does not exist, or it has moved.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="btn-primary">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
