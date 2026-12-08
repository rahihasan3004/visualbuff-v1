// Shown instantly on every navigation (Next prefetches it), while the page renders on the server.
export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-20 sm:px-6" aria-busy="true" aria-label="Loading">
      <div className="h-14 w-2/3 max-w-xl bg-ink-3" />
      <div className="mt-5 h-4 w-80 max-w-full bg-ink-2" />
      <div className="mt-12 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="aspect-square border border-line bg-ink-2" />
        ))}
      </div>
    </div>
  );
}
