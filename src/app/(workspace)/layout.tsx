import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { PrivateWorkspace } from "@/features/workspace/client/private-workspace";
import { WorkspaceChrome } from "@/app/(workspace)/_shell/workspace-chrome";
import { QueryProvider } from "@/components/ui/query-provider";
import { CloudUploadProvider } from "@/features/storage/client/cloud-upload-provider";
import { ExamScopeProvider } from "@/features/exams/client/exam-scope-provider";
import { AiWorkspaceProvider } from "@/features/ai/client/ai-workspace-provider";
import { AppearanceAccountSync } from "@/features/settings/client/appearance-sync";
import { requireUser } from "@/features/auth/require-user";
import { devAuthBypassActive } from "@/features/auth/dev-bypass";
import { SessionError } from "@/features/auth/session-policy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Auth gate and chrome host for every workspace route.
 *
 *  1. Authenticate. The proxy guards these paths too; this is the second line
 *     of defense (Server Components and direct handler calls can bypass the
 *     proxy matcher).
 *  2. Mount the providers that must outlive a route change: the TanStack cache
 *     (which dies with the session) and the exam scope. Toasts are app-wide
 *     (Sonner Toaster mounts in the root layout).
 *  3. Render the chrome once — sidebar, header, palette, AI drawer — and pass
 *     the routed page through as `children`.
 *
 * The layout does not re-render when only the page segment changes, which is
 * what keeps the sidebar mounted and the AI drawer's transcript alive while
 * /dashboard becomes /history.
 */
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof SessionError && error.status === 401) redirect("/sign-in");
    redirect("/sign-in?error=unavailable");
  }
  // `sidebar_state` records whether the panel is OPEN; the shell writes a bare
  // "true"/"false". A Hairline-sidebar build briefly wrote "<collapsed>:<width>"
  // ("true:240" folded, "false:240" open), so the two formats are read apart:
  // with a colon the first segment is COLLAPSED, without one it is OPEN. A
  // missing cookie opens the panel, and the next toggle rewrites the bare value.
  const raw = (await cookies()).get("sidebar_state")?.value ?? "";
  const defaultSidebarOpen = raw.includes(":") ? raw.split(":")[0] !== "true" : raw !== "false";
  return (
    <PrivateWorkspace key={user.id} userId={user.id} devBypass={devAuthBypassActive()}>
      <QueryProvider>
        <AppearanceAccountSync userId={user.id} />
        <CloudUploadProvider>
          <ExamScopeProvider>
            <AiWorkspaceProvider>
              <WorkspaceChrome
                defaultSidebarOpen={defaultSidebarOpen}
                userEmail={user.email ?? ""}
                userName={user.name ?? ""}
                userImage={user.image ?? ""}
              >
                {children}
              </WorkspaceChrome>
            </AiWorkspaceProvider>
          </ExamScopeProvider>
        </CloudUploadProvider>
      </QueryProvider>
    </PrivateWorkspace>
  );
}
