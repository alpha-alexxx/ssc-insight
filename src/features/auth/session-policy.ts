export type AccountUser = {
  id: string;
  name?: string;
  email?: string;
  image?: string | null;
  emailVerified?: boolean;
  /** Better Auth admin plugin role (fixed set in `roles.ts`); optional on legacy payloads. */
  role?: string | null;
  banned?: boolean | null;
  banExpires?: Date | string | null;
};

export class SessionError extends Error {
  constructor(
    public code: "UNAUTHENTICATED" | "AUTH_UNAVAILABLE",
    public status: 401 | 503,
  ) {
    super(
      code === "UNAUTHENTICATED"
        ? "Please sign in to continue."
        : "Sign-in could not be verified. Please retry.",
    );
  }
}

type LookupResult = {
  data?: { user?: AccountUser | null } | null;
  error?: unknown;
};

/** True while a ban is in force; an expired ban no longer blocks the account. */
export function banIsActive(user: Pick<AccountUser, "banned" | "banExpires">, now = new Date()) {
  if (user.banned !== true) return false;
  if (!user.banExpires) return true;
  const expiresAt = user.banExpires instanceof Date ? user.banExpires : new Date(user.banExpires);
  return Number.isFinite(expiresAt.getTime()) ? expiresAt.getTime() > now.getTime() : true;
}

export async function verifiedUser(lookup: () => Promise<LookupResult>): Promise<AccountUser> {
  let result: LookupResult;
  try {
    result = await lookup();
  } catch {
    throw new SessionError("AUTH_UNAVAILABLE", 503);
  }
  if (result.error) {
    const status =
      typeof result.error === "object" && "status" in result.error ? result.error.status : null;
    if (status === 401 || status === 403) throw new SessionError("UNAUTHENTICATED", 401);
    throw new SessionError("AUTH_UNAVAILABLE", 503);
  }
  const user = result.data?.user;
  if (!user?.id?.trim()) throw new SessionError("UNAUTHENTICATED", 401);
  // A banned account is indistinguishable from a signed-out visitor.
  if (banIsActive(user)) throw new SessionError("UNAUTHENTICATED", 401);
  return user;
}
