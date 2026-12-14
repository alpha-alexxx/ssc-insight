import { createRoot } from "react-dom/client";
import { JournalPreview } from "@/app/(workspace)/journal/_journal/new/preview";
import { Sample } from "./sample";

const device = new URLSearchParams(location.search).get("device");
const root = document.getElementById("root")!;
root.style.height = "100dvh";
createRoot(root).render(
  device === "tablet" ? (
    <JournalPreview />
  ) : (
    <Sample initial={device === "phone" ? "plan" : "performance"} />
  ),
);
