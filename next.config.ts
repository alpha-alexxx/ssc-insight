import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import {
  formatEnvCheckMessage,
  shouldCheckEnvForNextPhase,
  validateEnv,
} from "./src/platform/env-core";
import { parseStorageConfig, storageImageHost } from "./src/features/storage/config-core";

/**
 * Production-grade security headers. Next.js 16 dev mode requires
 * 'unsafe-inline' AND 'unsafe-eval' for scripts (the dev overlay and HMR
 * client use both), so the dev CSP is intentionally more permissive than
 * production. In production, dev-only scripts aren't shipped.
 */
const isDev = process.env.NODE_ENV !== "production";

/**
 * The storage origin, only when the feature is genuinely enabled.
 *
 * Large uploads PUT straight to the bucket and media/PDF previews read from
 * it, so the policy needs exactly one more origin — never a broad `https:`.
 * The env object is handed WHOLE to the storage contract's own parser (the
 * same pure `parseStorageConfig` the runtime env layer calls) rather than
 * reading `process.env.<NAME>` here — next.config keeps the env layer's
 * single-source rule (`tests/env.test.ts`). Because the parser demands all
 * five variables and honours STORAGE_DISABLED, an unconfigured or
 * half-configured deployment loosens nothing: the directives below are
 * byte-identical to the originals. The header manifest is baked by
 * `next build`, so storage variables must be present at build time.
 */
const storageOrigin = (() => {
  const parsed = parseStorageConfig(process.env);
  return parsed.enabled ? parsed.endpoint : null;
})();

/** The directives that differ once a bucket exists. */
const storageDirectives = storageOrigin
  ? [
      // Media and PDF previews read the private bucket's signed URLs.
      `media-src 'self' ${storageOrigin}`,
      `frame-src 'self' ${storageOrigin}`,
      // blob: covers previews assembled client-side from fetched bytes.
      "img-src 'self' data: https: blob:",
    ]
  : ["img-src 'self' data: https:"];

// Large uploads PUT straight to the bucket (presigned); dev also needs the
// HMR socket.
const connectSrc = `connect-src 'self'${storageOrigin ? ` ${storageOrigin}` : ""}${isDev ? " ws: wss:" : ""}`;

const cspProduction = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.gstatic.com",
  ...storageDirectives,
  connectSrc,
  "font-src 'self' data: https://fonts.gstatic.com",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

const cspDev = [
  "default-src 'self'",
  // Dev mode needs 'unsafe-eval' for HMR + 'unsafe-inline' for inline scripts/styles
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.gstatic.com",
  ...storageDirectives,
  connectSrc,
  "font-src 'self' data: https://fonts.gstatic.com",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
].join("; ");

const productionHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), payment=(), interest-cohort=()",
  },
  { key: "Content-Security-Policy", value: isDev ? cspDev : cspProduction },
];

/**
 * The thumbnail origin, for `next/image`.
 *
 * The library's grid renders every image through the optimizer at a low
 * quality, so exactly one remote host has to be allow-listed. `storageImageHost`
 * resolves it from the same parsed contract as the CSP above — including the
 * virtual-hosted/path-style split, which decides whether the bucket sits in the
 * hostname or in the path. Unconfigured means an empty allowlist, which is the
 * framework default: nothing is loosened on a deployment without a bucket.
 *
 * `qualities` is required in Next 16 (it defaults to `[75]`, and a `quality`
 * outside the list is silently coerced with only a dev warning). 40 is the
 * grid's thumbnail quality; 75 stays for anything that needs detail.
 *
 * `dangerouslyAllowLocalIP` is switched on ONLY for a private-network endpoint
 * (MinIO in development). It is what makes a `http://localhost:9000` bucket
 * optimizable instead of a 400 — and it is never set for a real deployment,
 * because it would let a crafted URL reach the internal network.
 */
const storageImage = (() => {
  const host = storageImageHost(parseStorageConfig(process.env));
  if (!host) return { qualities: [40, 75], remotePatterns: [], dangerousLocalIp: false };
  return {
    qualities: [40, 75],
    remotePatterns: [
      {
        protocol: host.protocol,
        hostname: host.hostname,
        ...(host.port ? { port: String(host.port) } : {}),
        pathname: "/**",
      },
    ],
    dangerousLocalIp: host.local,
  };
})();

const nextConfig: NextConfig = {
  images: {
    qualities: storageImage.qualities,
    remotePatterns: storageImage.remotePatterns,
    ...(storageImage.dangerousLocalIp ? { dangerouslyAllowLocalIP: true } : {}),
  },
  // Node-only document parsers used by a route handler. They ship pdf.js, a
  // zip reader and native-ish streaming helpers that webpack cannot bundle for
  // the server build, so Next loads them with `require` at runtime instead.
  serverExternalPackages: ["unpdf", "mammoth", "read-excel-file"],
  experimental: {
    // Keep security-advisory upgrade reminders enabled for this app.
    agentUpgrade: "security",
  },
  compiler: {
    // Production bundles must not carry stray console output. Warn/error stay
    // (server-side error reporting relies on them); log/debug/info are
    // stripped, so debug logging cannot leak into a deployed build.
    removeConsole: { exclude: ["warn", "error"] },
  },
  // Development only: allow the sandbox preview host to load dev assets.
  // Has no effect on production builds. `127.0.0.1` is the loopback form an
  // automated browser opens; without it the HMR client is refused and a
  // screenshot can catch the page before React has painted.
  allowedDevOrigins: [
    "preview-chat-a19176ee-6be0-49ad-af6d-08a36c117cb1.space-z.ai",
    "*.space-z.ai",
    "127.0.0.1",
  ],
  async redirects() {
    // Legacy/alias paths keep old links working. Real-world apps centralize
    // these in config so marketing emails, bookmarks and old docs never 404.
    // The dedicated auth pages are the sign-in surface now, so the retired
    // aliases collapse onto /sign-in. Next passes query values through, so a
    // stale "/signin?error=oauth" still arrives as "/sign-in?error=oauth".
    return [
      { source: "/login", destination: "/sign-in", permanent: true },
      { source: "/signin", destination: "/sign-in", permanent: true },
      // "/reset-password" is the old alias for the forgot-password flow.
      { source: "/reset-password", destination: "/forgot-password", permanent: true },
      { source: "/home", destination: "/dashboard", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: productionHeaders,
      },
    ];
  },
};

async function config(phase: string): Promise<NextConfig> {
  if (
    phase === PHASE_PRODUCTION_BUILD &&
    shouldCheckEnvForNextPhase({
      nodeEnv: process.env.NODE_ENV,
      nextPhase: phase,
    })
  ) {
    const message = formatEnvCheckMessage(validateEnv(process.env));
    if (message) console.warn(message);
  }

  return nextConfig;
}

export default withWorkflow(config);
