import { createRoot } from "react-dom/client";
import { JournalPreview } from "@/app/(workspace)/journal/_journal/new/preview";
import { Sample } from "@/components/landing/orbit/sample";
import { LANDING_PLAN } from "@/components/landing/plan-data";

const device = new URLSearchParams(location.search).get("device");
const root = document.getElementById("root")!;
root.style.height = "100dvh";
createRoot(root).render(
  device === "tablet" ? (
    <JournalPreview />
  ) : (
    <Sample plan={LANDING_PLAN} initial={device === "phone" ? "plan" : "performance"} />
  ),
);
