import type { Task } from "@/features/auth/client/transition";
export type Screen =
  | Task
  | "request"
  | "email"
  | "totp"
  | "reset-code"
  | "password"
  | "error"
  | "loading"
  | "success"
  | "created"
  | "changed";

export function taskOf(screen: Screen): Task {
  if (["reset", "reset-code", "password", "changed"].includes(screen)) return "reset";
  return screen === "sign-up" || screen === "created" ? "sign-up" : "sign-in";
}

export function switchesSides(from: Screen, to: Screen) {
  return (from === "sign-in" && to === "sign-up") || (from === "sign-up" && to === "sign-in");
}
