import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "@/components/badge";

/**
 * Status, tag or count. Tones map to semantic tokens (primary/success/warning/
 * danger); the dot variant animates a ping until `pulse` is false. Text is the
 * only content (strings by contract) so screen readers never hit nested
 * interactive elements.
 */
const meta: Meta<typeof Badge> = {
  title: "Design system/Badge",
  component: Badge,
  tags: ["autodocs"],
  argTypes: {
    tone: { control: "radio", options: ["neutral", "primary", "success", "warning", "danger"] },
    outline: { control: "boolean" },
    dot: { control: "radio", options: [false, true, "pulse"] },
    count: { control: "number" },
  },
};
export default meta;
type Story = StoryObj<typeof Badge>;

export const Default: Story = { args: { children: "Pending" } };

export const Tones: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Badge tone="neutral">Draft</Badge>
      <Badge tone="primary">Plan</Badge>
      <Badge tone="success">Qualified</Badge>
      <Badge tone="warning">Expiring</Badge>
      <Badge tone="danger">Rejected</Badge>
    </div>
  ),
};

export const OutlineAndCounts: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Badge tone="success" outline>
        Outline
      </Badge>
      <Badge tone="primary" count={12}>
        Overdue
      </Badge>
      <Badge tone="danger" dot="pulse">
        Live
      </Badge>
    </div>
  ),
};
