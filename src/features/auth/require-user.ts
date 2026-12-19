import "server-only";
import { auth } from "@/features/auth/server";
import { verifiedUser } from "@/features/auth/session-policy";
import { devAuthBypassActive, devBypassUser } from "@/features/auth/dev-bypass";

export function requireUser() {
  if (devAuthBypassActive()) return Promise.resolve(devBypassUser());
  return verifiedUser(() => auth().getSession({ query: { disableCookieCache: "true" } }));
}
