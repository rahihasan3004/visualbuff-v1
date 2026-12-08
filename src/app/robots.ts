import type { MetadataRoute } from "next";
import { baseUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/dashboard", "/oauth", "/setup"] },
    sitemap: `${baseUrl()}/sitemap.xml`,
  };
}
