import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon, type IconName } from "@/components/ui/icon";
import { useJournal } from "./use-journal-workspace";

/** Compact icon or icon-and-label action used across the Journal workspace. */
export function Tool({
  icon,
  label,
  onClick,
  disabled,
  children,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <Button
      size={children ? "sm" : "icon"}
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={16} />
      {children}
    </Button>
  );
}

/** Paper-section heading with an optional trailing action. */
export function Heading({
  icon,
  children,
  action,
}: {
  icon: IconName;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <h2>
        <Icon name={icon} size={17} />
        {children}
      </h2>
      {action}
    </div>
  );
}

/** Explicit save control reflecting the shared Journal draft queue status. */
export function SaveButton() {
  const { save, status } = useJournal();
  const label = {
    saved: "Saved",
    saving: "Saving…",
    unsaved: "Save now",
    conflict: "Resolve conflict",
    error: "Retry save",
  }[status];
  return (
    <Button
      size="sm"
      variant={status === "saved" ? "ghost" : "secondary"}
      disabled={["saving", "saved"].includes(status)}
      aria-label={label}
      onClick={() => void save()}
      icon={
        <Icon
          name={status === "saved" ? "check" : status === "saving" ? "loading" : "save"}
          size={14}
        />
      }
    >
      <span role="status">{label}</span>
    </Button>
  );
}
