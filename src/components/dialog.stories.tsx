import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/dialog";
import { Input } from "@/components/input";

/**
 * A decision that needs the whole screen. On phones it is a bottom sheet with
 * a grab handle; from `sm` a centered panel. The body is the one scroll region
 * — the hairlines above and below it fade in only once content is clipped —
 * and the footer stacks the primary action first on phones. Switch between the
 * phone and desktop viewports in the toolbar to see both postures.
 */
const meta: Meta<typeof Dialog> = {
  title: "Design system/Dialog",
  component: Dialog,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
};
export default meta;
type Story = StoryObj<typeof Dialog>;

/* A trigger plus a controlled dialog, so each story is one self-contained
   control on the canvas. */
function OpenDialog({
  size = "md",
  dismissible,
  label,
  children,
}: {
  size?: "sm" | "md" | "lg";
  dismissible?: boolean;
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{label}</Button>
      </DialogTrigger>
      <DialogContent size={size} dismissible={dismissible}>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function Filler({ paragraphs }: { paragraphs: number }) {
  return (
    <>
      {Array.from({ length: paragraphs }, (_, index) => (
        <p key={index} className={index > 0 ? "mt-3" : undefined}>
          This paragraph stands in for real content. The body is the dialog’s one scroll region, so
          everything here scrolls together while the header and the footer stay where they are.
        </p>
      ))}
    </>
  );
}

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      {(["sm", "md", "lg"] as const).map((size) => (
        <OpenDialog key={size} size={size} label={`Open ${size} dialog`}>
          <DialogHeader>
            <DialogTitle>Move this mock to Trash?</DialogTitle>
            <DialogDescription>
              It leaves your charts right away and stays recoverable in Trash for 15 days.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Filler paragraphs={2} />
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Keep mock</Button>
            </DialogClose>
            <Button variant="destructive">Move to Trash</Button>
          </DialogFooter>
        </OpenDialog>
      ))}
    </div>
  ),
};

export const LongBody: Story = {
  name: "Usage — long body",
  render: () => (
    <OpenDialog size="lg" label="Open a long dialog">
      <DialogHeader>
        <DialogTitle>Import a schedule from a document</DialogTitle>
        <DialogDescription>
          Scroll the body: a hairline fades in above and below it only once content is clipped.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Filler paragraphs={18} />
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button>Add 12 items</Button>
      </DialogFooter>
    </OpenDialog>
  ),
};

export const HeaderOnlyConfirm: Story = {
  name: "Usage — confirm with no body",
  render: () => (
    <OpenDialog size="sm" label="Discard changes?">
      <DialogHeader>
        <DialogTitle>Discard unsaved changes?</DialogTitle>
        <DialogDescription>
          You have edits in this section that have not been saved.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Keep editing</Button>
        </DialogClose>
        <Button variant="destructive">Discard and continue</Button>
      </DialogFooter>
    </OpenDialog>
  ),
};

export const FormOwnedFooter: Story = {
  name: "Usage — a form that owns its footer",
  render: () => (
    <OpenDialog size="sm" dismissible={false} label="Rename file">
      <DialogHeader>
        <DialogTitle>Rename file</DialogTitle>
        <DialogDescription>
          The footer’s button submits the form it lives in, and the veil does not close this one.
        </DialogDescription>
      </DialogHeader>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => event.preventDefault()}>
        <DialogBody>
          <Input label="File name" name="name" placeholder="e.g. November schedule.pdf" autoFocus />
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit">Rename</Button>
        </DialogFooter>
      </form>
    </OpenDialog>
  ),
};
