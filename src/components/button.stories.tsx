import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/button";

/**
 * The primary action control. Sizes resolve through the component tokens
 * (`--control-height` 32px md / `--control-height-lg` 36px / 44px phone floor),
 * radius through `--radius-control`. Every variant keeps a visible focus ring
 * (`--focus-ring`) and honors reduced motion for its state morphs.
 */
const meta: Meta<typeof Button> = {
  title: "Design system/Button",
  component: Button,
  tags: ["autodocs"],
  args: { children: "Continue" },
  argTypes: {
    variant: {
      control: "radio",
      options: ["primary", "brand", "secondary", "outline", "ghost", "destructive", "link"],
    },
    size: { control: "radio", options: ["xs", "sm", "md", "lg", "icon"] },
    status: { control: "radio", options: ["idle", "pending", "success", "error"] },
  },
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary">Primary</Button>
      <Button variant="brand">Brand</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Delete</Button>
      <Button variant="link">Link</Button>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="xs">Extra small</Button>
      <Button size="sm">Small</Button>
      <Button size="md">Medium</Button>
      <Button size="lg">Large</Button>
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled>Disabled</Button>
      <Button loading>Pending</Button>
      <Button status="success">Saved</Button>
      <Button status="error">Failed</Button>
    </div>
  ),
};

export const DestructiveConfirmation: Story = {
  name: "Usage — destructive confirmation",
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="destructive">Empty trash</Button>
      <Button variant="ghost">Cancel</Button>
    </div>
  ),
};
