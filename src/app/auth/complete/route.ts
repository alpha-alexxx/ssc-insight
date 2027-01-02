import { NextResponse, type NextRequest } from "next/server";
import { publicUrl } from "@/platform/public-url";

export function GET(request: NextRequest) {
  // OAuth failures land here whenever an error redirect is missing; forward
  // the reason to the sign-in page instead of a silent 401 bounce later.
  if (
    request.nextUrl.searchParams.has("error") ||
    request.nextUrl.searchParams.has("error_description")
  ) {
    const normalized = request.nextUrl.searchParams.get("error")?.trim().toUpperCase() ?? "";
    // Only known codes pass through; the query is user-typed, so everything
    // else collapses to the generic OAuth failure and the redirect target is
    // always built from a fixed path.
    const code = forwardedErrorCode(normalized);
    return NextResponse.redirect(publicUrl(`/sign-in?error=${code}`, request));
  }
  // Success carries ?welcome=1 so the workspace can greet once; the param
  // strips itself after the toast.
  return NextResponse.redirect(publicUrl("/dashboard?welcome=1", request));
}

const FORWARDED_ERROR_CODES: Record<string, string> = {
  TWO_FACTOR_REQUIRED: "TWO_FACTOR_REQUIRED",
};

function forwardedErrorCode(normalized: string): string {
  return FORWARDED_ERROR_CODES[normalized] ?? "oauth";
}
