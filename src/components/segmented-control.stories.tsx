import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SegmentedControl } from "@/components/segmented-control";
import React from "react";

/**
 * One-of-a-few selector. Keyboard: arrow keys move between segments, the
 * selected segment is the roving tabindex target. Chosen for scope switching
 * across the workspace.
 */
const meta: Meta<typeof SegmentedControl> = {
  title: "Design system/SegmentedControl",
  component: SegmentedControl,
  tags: ["autodocs"],
};
export default meta;
type Story = StoryObj<typeof SegmentedControl>;

const Demo = () => {
  const [value, setValue] = React.useState("week");
  return (
    <SegmentedControl
      label="Range"
      options={[
        { value: "day", label: "Day" },
        { value: "week", label: "Week" },
        { value: "month", label: "Month" },
        { value: "all", label: "All time", disabled: true },
      ]}
      value={value}
      onValueChange={setValue}
    />
  );
};

export const Default: Story = { render: () => <Demo /> };
