import * as React from "react";
import { PlainIcon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";

/**
 * A quotation whose decorative mark lives in the reserved gutter. The SVG is
 * painted outside the text flow, so selection, copying and assistive text
 * contain only the quotation itself.
 */
export function Blockquote({
  children,
  className,
  contentClassName,
}: {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <blockquote className={cn("relative min-w-0 pl-7 text-[14px] text-foreground/85", className)}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 flex size-5 items-start text-primary/55 select-none"
      >
        <PlainIcon name="quote" size={18} animated={false} aria-hidden="true" />
      </span>
      <div className={cn("min-w-0 [&>p]:text-pretty", contentClassName)}>{children}</div>
    </blockquote>
  );
}
