// The library stat under a page headline: a thin rule with a short accent mark, then a giant silver number.
export function BigCount({ value, label }: { value: number; label: string }) {
  return (
    <div className="mt-10 max-w-md">
      <div aria-hidden className="relative h-px bg-white/15"><span className="absolute inset-y-0 left-0 w-16 bg-ember" /></div>
      <p className="mt-5 flex items-end gap-4">
        <span className="silver-num text-[clamp(4rem,8vw,6.5rem)] font-semibold leading-[0.8] tracking-[-0.06em]">{value}</span>
        <span className="max-w-[12rem] pb-1 text-sm leading-snug text-muted">{label}</span>
      </p>
    </div>
  );
}
