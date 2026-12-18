import "server-only";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import { serverEnv } from "@/platform/env";

let instance: ReturnType<typeof createNeonAuth> | undefined;

export function auth() {
  if (!instance) {
    const env = serverEnv();
    const baseUrl = env.NEON_AUTH_BASE_URL;
    const secret = env.NEON_AUTH_COOKIE_SECRET;
    if (!baseUrl || !secret || secret.length < 32) {
      throw new Error("AUTH_NOT_CONFIGURED");
    }
    instance = createNeonAuth({
      baseUrl,
      cookies: { secret },
      logLevel: "error",
    });
  }
  return instance;
}
