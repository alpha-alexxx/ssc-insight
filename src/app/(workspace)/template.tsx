import { PageTransition } from "@/components/page-transition";

export default function WorkspaceTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
