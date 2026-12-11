import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Skeleton } from "@/components/skeleton";
import { Spinner as SpinnerGlyph } from "@/components/spinner";

/**
 * Loading placeholders. The skeleton sheen uses the registry `ui-skeleton`
 * keyframes and is killed by the global reduced-motion switch; the spinner is
 * `motion-reduce:animate-none` by class. Never animate layout-critical content.
 */
const meta: Meta<typeof Skeleton> = {
  title: "Design system/Loading",
  tags: ["autodocs"],
};
export default meta;
type Story = StoryObj;

export const Skeletons: Story = {
  render: () => (
    <div className="max-w-sm space-y-3">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-24 w-full" />
      <p className="text-xs text-muted-foreground">
        Mirrors the real route geometry — loading states never ship a bare spinner where the content
        has shape.
      </p>
    </div>
  ),
};

export const Spinner: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <SpinnerGlyph />
      <span className="text-sm text-muted-foreground">Checking the AI connection…</span>
    </div>
  ),
};
