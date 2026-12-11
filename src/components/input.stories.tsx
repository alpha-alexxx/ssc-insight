import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Input } from "@/components/input";

/**
 * Text input on the shared field surface. Height follows `--control-height`
 * (44px on phones via the tap floor + iOS 16px zoom guard). Error and disabled
 * states are announced: `error` renders message text tied to the field.
 */
const meta: Meta<typeof Input> = {
  title: "Design system/Input",
  component: Input,
  tags: ["autodocs"],
  argTypes: {
    label: { control: "text" },
    placeholder: { control: "text" },
    hint: { control: "text" },
    error: { control: "text" },
    size: { control: "radio", options: ["sm", "md"] },
    disabled: { control: "boolean" },
  },
};
export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
  args: { label: "Mock name", placeholder: "CGL Tier 2 full mock 04" },
};

export const WithHint: Story = {
  args: { label: "Completed on", hint: "Dates are read in IST (Asia/Kolkata)." },
};

export const ErrorState: Story = {
  args: { label: "Score", error: "Enter a number between 0 and 390." },
};

export const CompactAndDisabled: Story = {
  render: () => (
    <div className="grid max-w-sm gap-4">
      <Input size="sm" label="Filter" placeholder="Compact (sm)" />
      <Input label="Locked" placeholder="Disabled" disabled />
    </div>
  ),
};
