// Standard landing section head: one big headline. Add a line only if it says something new.
export function SectionHead({ title, line }: { title: string; line?: string }) {
  return (
    <div className="reveal">
      <h2 className="max-w-3xl text-[clamp(2.5rem,5.5vw,4.75rem)] font-semibold leading-[0.92] tracking-[-0.05em]">{title}</h2>
      {line && <p className="mt-4 text-muted">{line}</p>}
    </div>
  );
}
