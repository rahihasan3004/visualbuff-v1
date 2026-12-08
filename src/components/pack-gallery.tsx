"use client";

import { useEffect, useState } from "react";
import JSZip from "jszip";

const IMAGE = /\.(png|jpe?g|webp|gif)$/i;

// Unpacks the pack in the browser: one download instead of a server request per image.
export function PackGallery({ zipUrl }: { zipUrl: string }) {
  const [images, setImages] = useState<{ name: string; url: string }[] | null>(null);
  const [others, setOthers] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const urls: string[] = [];
    (async () => {
      const res = await fetch(zipUrl);
      if (!res.ok) throw new Error(String(res.status));
      const zip = await JSZip.loadAsync(await res.arrayBuffer());
      const files = Object.values(zip.files).filter((f) => !f.dir && !f.name.startsWith("__MACOSX/"));
      const shown = [];
      for (const f of files.filter((x) => IMAGE.test(x.name))) {
        const url = URL.createObjectURL(await f.async("blob"));
        urls.push(url);
        shown.push({ name: f.name.split("/").pop()!, url });
      }
      setImages(shown);
      setOthers(files.filter((x) => !IMAGE.test(x.name)).map((x) => x.name.split("/").pop()!));
    })().catch(() => setFailed(true));
    return () => urls.forEach(URL.revokeObjectURL);
  }, [zipUrl]);

  if (failed) return <p className="mt-10 text-sm text-bad">Couldn&apos;t open this pack. Refresh the page or use Download.</p>;
  if (!images) return <p className="mt-10 text-sm text-muted" role="status">Opening the pack…</p>;
  return (
    <>
      <div className="mt-10 grid grid-cols-2 gap-1.5 md:grid-cols-3 lg:grid-cols-4">
        {images.map((i) => (
          <figure key={i.url} className="panel !p-0 overflow-hidden">
            <img src={i.url} alt={i.name} className="aspect-square w-full object-contain" />
            <figcaption className="truncate px-3 py-2 text-xs text-faint">{i.name}</figcaption>
          </figure>
        ))}
      </div>
      {others.length > 0 && (
        <ul className="mt-6 grid gap-1 text-sm text-muted sm:grid-cols-2 lg:grid-cols-3">
          {others.map((o) => <li key={o} className="truncate">{o}</li>)}
        </ul>
      )}
    </>
  );
}
