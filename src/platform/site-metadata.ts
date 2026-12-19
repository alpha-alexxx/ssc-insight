import "server-only";

import { serverEnv } from "@/platform/env";

/**
 * One canonical public origin for document metadata. SITE_URL wins; hosted
 * deployments fall back to Vercel's stable production host, then the local
 * development origin. Paths and trailing characters are discarded so callers
 * can resolve root-relative canonical and social-image URLs safely.
 */
export function siteOrigin(): URL {
  const env = serverEnv();
  const configured = env.SITE_URL?.trim();
  if (configured) return new URL(new URL(configured).origin);

  const hosted = env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || env.VERCEL_URL?.trim();
  if (hosted) {
    const url = new URL(/^https?:\/\//i.test(hosted) ? hosted : `https://${hosted}`);
    return new URL(url.origin);
  }

  return new URL("http://localhost:3000");
}
