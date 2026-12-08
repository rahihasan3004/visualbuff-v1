import "server-only";
import { compress } from "wawoff2";

// Reserved-name fonts must not be altered, so they keep their original file as the preview.
export async function fontPreview(font: Buffer, reservedName: boolean) {
  if (reservedName) return { path: "preview.ttf", data: font, contentType: "font/ttf" };
  return { path: "preview.woff2", data: Buffer.from(await compress(font)), contentType: "font/woff2" };
}
