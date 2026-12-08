
// Shared by the landing page and /pricing so the offer reads the same everywhere.
export function PriceHeadline({ as: Tag }: { as: "h1" | "h2" }) {
  return (
    <div className="reveal text-center">
      <Tag className="mx-auto max-w-4xl text-[clamp(2.5rem,6vw,5.25rem)] font-semibold leading-[0.92] tracking-[-0.05em]">
        <span className="whitespace-nowrap">
          <img src="/landing/higgsfield-3d.webp" alt="" className="mr-[0.15em] inline-block h-[0.9em] w-[0.9em] -rotate-6 align-[-0.1em]" />
          Higgsfield-level
        </span>{" "}
        videos.
        <br />
        <span className="text-paper/55">A fraction of the price.</span>
      </Tag>
      <ul className="mt-8 inline-flex flex-wrap justify-center divide-x divide-white/15 rounded-full border border-white/15 bg-black/40 backdrop-blur">
        {["No credits", "No video limits", "Cancel any time"].map((t) => (
          <li key={t} className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold sm:text-base">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-ember text-[11px] text-white">✓</span>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
