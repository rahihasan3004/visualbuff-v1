import type { MetadataRoute } from "next";
import { baseUrl } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/pricing", "/styles", "/effects", "/fonts", "/resources", "/tutorials", "/docs", "/terms", "/privacy"].map((path) => ({ url: `${baseUrl()}${path}` }));
}
