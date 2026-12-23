import { appearancePreferencesSchema } from "@/features/settings/contracts";
import { loadUserAppearance, saveUserAppearance } from "@/features/settings/appearance";
import { readBody } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { audit } from "@/platform/audit";

/**
 * Account-synced appearance preferences.
 *
 * GET returns the account's stored palette, surface, density and color mode,
 * or `null` when the account has never saved one (the client then seeds the
 * account from the device's current choice).
 *
 * PUT replaces all four axes atomically — they are chosen together in Settings
 * → Appearance and one stale axis is worse than none. The device cache in
 * localStorage stays the pre-paint copy; this route is the account truth.
 */

export const runtime = "nodejs";

export const GET = defineRoute({ kind: "read" }, async ({ user }) => {
  return { data: { appearance: await loadUserAppearance(user.id) } };
});

export const PUT = defineRoute(
  {
    kind: "write",
    onError: (error, userId, startedAt) => {
      audit("appearance.save", userId, {
        outcome: "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, user, startedAt }) => {
    const input = appearancePreferencesSchema.parse(await readBody(request));
    const saved = await saveUserAppearance(user.id, input);
    audit("appearance.save", user.id, {
      ms: Date.now() - startedAt,
      meta: {
        theme: saved.theme,
        appearance: saved.appearance,
        density: saved.density,
        mode: saved.mode,
      },
    });
    return { data: { appearance: saved } };
  },
);
