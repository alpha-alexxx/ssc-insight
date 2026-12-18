import { AuthShell } from "@/features/auth/client/auth-shell";
import "@/features/auth/client/stage.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
