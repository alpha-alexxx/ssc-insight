import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Tabs } from "@/components/tabs";
import { PlainIcon } from "@/components/icon";

/**
 * Tabbed panels with keyboard roving focus and an accessible tablist name.
 * Variants: `underline` (document surfaces) and `pills` (in-card switching).
 * Counts render as text, not badges, so screen readers read them inline.
 */
const meta: Meta<typeof Tabs> = {
  title: "Design system/Tabs",
  component: Tabs,
  tags: ["autodocs"],
};
export default meta;
type Story = StoryObj<typeof Tabs>;

const items = [
  { value: "attempts", label: "Attempts", icon: <PlainIcon name="history" size={14} />, count: 24 },
  { value: "plan", label: "Plan" },
  { value: "notes", label: "Notes", disabled: true },
];

export const Underline: Story = {
  args: { label: "History sections", items, defaultValue: "attempts" },
};

export const Pills: Story = {
  args: { label: "History sections", items, defaultValue: "attempts", variant: "pills" },
};
