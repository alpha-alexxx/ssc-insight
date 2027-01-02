import type { MetadataRoute } from "next";
import { siteOrigin } from "@/platform/site-metadata";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/s/",
          "/auth/",
          "/sign-in",
          "/sign-up",
          "/forgot-password",
          "/maintenance",
          "/dashboard",
          "/history",
          "/performance",
          "/compare",
          "/add",
          "/calendar",
          "/plan",
          "/plans",
          "/my-tasks",
          "/journal",
          "/ask",
          "/storage",
          "/trash",
          "/error-log",
          "/status",
          "/settings",
        ],
      },
    ],
    sitemap: new URL("/sitemap.xml", origin).toString(),
  };
}
