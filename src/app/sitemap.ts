import type { MetadataRoute } from "next";
import { siteOrigin } from "@/platform/site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();

  return [
    {
      url: origin.toString(),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
