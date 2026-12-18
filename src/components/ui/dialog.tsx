"use client";

import * as React from "react";
import { MODAL_ROOT, SCRIM, useModal } from "@/components/ui/modal";
import {
  EASE_OUT,
  INTERACTION_FOCUS,
  INTERACTION_PRESS,
  useInteractionReducedMotion,
} from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * DIALOG: a decision that needs the whole screen
 * ───────────────────────────────────────────────────────── */

const WIDTH = { sm: 400, md: 520, lg: 680 };

const PANEL_SHADOW =
  "shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-8px_rgb(0_0_0/0.16),0_32px_64px_-16px_rgb(0_0_0/0.14)]";

type Edges = { top: boolean; bottom: boolean };

/* ── Root context: shared by every part ─────────────────── */

interface DialogRootValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  close: () => void;
  titleId: string;
  descriptionId: string;
}

const DialogRootContext = React.createContext<DialogRootValue | null>(null);

function useDialogRoot(component: string) {
  const ctx = React.useContext(DialogRootContext);
  if (!ctx) throw new Error(`<${component}> must be rendered inside <Dialog>.`);
  return ctx;
}

interface DialogContentValue {
  showClose: boolean;
  edges: Edges;
  setEdges: React.Dispatch<React.SetStateAction<Edges>>;
}

const DialogContentContext = React.createContext<DialogContentValue | null>(null);

function useDialogContent(component: string) {
  const ctx = React.useContext(DialogContentContext);
  if (!ctx) throw new Error(`<${component}> must be rendered inside <DialogContent>.`);
  return ctx;
}

/** Call `close` from anywhere inside a dialog (e.g. a form's submit handler). */
export function useDialogClose() {
  return useDialogRoot("useDialogClose").close;
}

/* ── Root ───────────────────────────────────────────────── */

export interface DialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}

export function Dialog({
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  children,
}: DialogProps) {
  const [own, setOwn] = React.useState(defaultOpen);
  const open = controlled ?? own;
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (controlled === undefined) setOwn(next);
      onOpenChange?.(next);
    },
    [controlled, onOpenChange],
  );
  const close = React.useCallback(() => setOpen(false), [setOpen]);
  const titleId = React.useId();
  const descriptionId = React.useId();

  const ctx = React.useMemo<DialogRootValue>(
    () => ({ open, setOpen, close, titleId, descriptionId }),
    [open, setOpen, close, titleId, descriptionId],
  );

  return <DialogRootContext.Provider value={ctx}>{children}</DialogRootContext.Provider>;
}

/* ── Trigger ────────────────────────────────────────────── */

export interface DialogTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
}

export function DialogTrigger({ asChild, children, onClick, ...props }: DialogTriggerProps) {
  const { setOpen } = useDialogRoot("DialogTrigger");
  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    onClick?.(e as React.MouseEvent<HTMLButtonElement>);
    setOpen(true);
  };

  if (asChild && React.isValidElement(children)) {
    const childProps = children.props as { onClick?: (e: React.MouseEvent<HTMLElement>) => void };
    return React.cloneElement(children, {
      ...props,
      "aria-haspopup": "dialog",
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childProps.onClick?.(e);
        handleClick(e);
      },
    } as React.Attributes & { "aria-haspopup"?: string; onClick?: unknown });
  }

  return (
    <button type="button" aria-haspopup="dialog" onClick={handleClick} {...props}>
      {children}
    </button>
  );
}

/* ── Content (the panel) ────────────────────────────────── */

export interface DialogContentProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 400, 520 or 680px wide. */
  size?: "sm" | "md" | "lg";
  /** Press on the veil closes it. Turn off for forms that would lose work. */
  dismissible?: boolean;
  /** Render the ✕ at the top-right of the panel. */
  showClose?: boolean;
}

export function DialogContent({
  size = "md",
  dismissible = true,
  showClose = true,
  className = "",
  style,
  children,
  ...props
}: DialogContentProps) {
  const { open, close, titleId, descriptionId } = useDialogRoot("DialogContent");
  const reduced = useInteractionReducedMotion();
  const { dialog, mounted, shown } = useModal(open, close, 220);
  const [edges, setEdges] = React.useState<Edges>({ top: false, bottom: false });
  const ease = EASE_OUT;

  const contentCtx = React.useMemo<DialogContentValue>(
    () => ({ showClose, edges, setEdges }),
    [showClose, edges],
  );

  if (!mounted) return null;

  /* Closed-state pose lives in classes so mobile and desktop can differ. */
  const pose = reduced
    ? ""
    : [
        "data-[shown=false]:[translate:0_100%]",
        "sm:data-[shown=false]:[translate:0_8px]",
        "sm:data-[shown=false]:[scale:0.96]",
        "sm:data-[shown=false]:[filter:blur(4px)]",
      ].join(" ");

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={MODAL_ROOT}
    >
      <div
        className={SCRIM}
        onClick={() => dismissible && close()}
        style={{
          opacity: shown ? 1 : 0,
          transition: `opacity ${shown ? 260 : 200}ms ${ease}`,
        }}
      />

      <div
        data-slot="dialog-overlay"
        className="pointer-events-none absolute inset-0 flex items-end justify-center sm:items-center sm:p-6"
      >
        <div
          data-modal-panel=""
          data-slot="dialog-content"
          data-shown={shown}
          tabIndex={-1}
          className={[
            "fade-group pointer-events-auto relative flex w-full flex-col bg-background outline-none",
            "max-h-[90svh] rounded-t-3xl rounded-b-none",
            "sm:max-h-[min(85svh,760px)] sm:rounded-3xl",
            "pb-[env(safe-area-inset-bottom)] sm:pb-0",
            PANEL_SHADOW,
            pose,
            className,
          ].join(" ")}
          style={{
            maxWidth: WIDTH[size],
            opacity: shown ? 1 : 0,
            transition: reduced
              ? "opacity 160ms ease-out"
              : shown
                ? `opacity 240ms ${ease}, translate 420ms ${ease}, scale 420ms ${ease}, filter 240ms ${ease}`
                : `opacity 180ms ${ease}, translate 220ms ${ease}, scale 220ms ${ease}, filter 180ms ${ease}`,
            ...style,
          }}
          {...props}
        >
          {/* Grab handle: a sheet affordance, mobile only */}
          <div aria-hidden className="flex shrink-0 justify-center pt-related sm:hidden">
            <span className="h-1 w-9 rounded-full bg-border" />
          </div>

          <DialogContentContext.Provider value={contentCtx}>
            {children}
          </DialogContentContext.Provider>

          {showClose && (
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              data-slot="dialog-close"
              className={`absolute right-grouped top-grouped flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent/60 text-muted-foreground hover:bg-accent hover:text-foreground sm:right-region sm:top-region pointer-coarse:size-11 ${INTERACTION_PRESS} ${INTERACTION_FOCUS}`}
            >
              <svg viewBox="0 0 16 16" fill="none" className="size-3.5" aria-hidden>
                <path
                  d="M4 4l8 8M12 4l-8 8"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

/* ── Header ─────────────────────────────────────────────── */

export function DialogHeader({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { edges, showClose } = useDialogContent("DialogHeader");

  return (
    <div
      data-slot="dialog-header"
      className={[
        "flex shrink-0 items-start gap-region border-b px-6 pb-region pt-region transition-colors duration-200 sm:pt-6",
        showClose && "pr-14 sm:pr-16",
        edges.top ? "border-border" : "border-transparent",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-attached">{children}</div>
    </div>
  );
}

export function DialogTitle({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  const { titleId } = useDialogRoot("DialogTitle");
  return (
    <h2
      id={titleId}
      data-slot="dialog-title"
      className={[
        "text-balance font-serif text-xl font-medium leading-tight tracking-[-0.015em] text-foreground",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </h2>
  );
}

export function DialogDescription({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  const { descriptionId } = useDialogRoot("DialogDescription");
  return (
    <p
      id={descriptionId}
      data-slot="dialog-description"
      className={[
        "text-pretty text-[13.5px] leading-relaxed text-muted-foreground",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </p>
  );
}

/* ── Body ───────────────────────────────────────────────── */

/**
 * The dialog's one scroll region. Measures itself and reports
 * clipping up to the header and footer so their hairlines only
 * appear when there is actually something hidden past the edge.
 * Optional: skip it and put your own layout inside DialogContent.
 */
export function DialogBody({
  className = "",
  children,
  scrollable = true,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  /** Disable when a child owns the scroll region and pinned actions. */
  scrollable?: boolean;
}) {
  const { setEdges } = useDialogContent("DialogBody");
  const ref = React.useRef<HTMLDivElement>(null);

  const measure = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = scrollable && el.scrollTop > 1;
    const bottom = scrollable && el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    setEdges((p) => (p.top === top && p.bottom === bottom ? p : { top, bottom }));
  }, [scrollable, setEdges]);

  React.useEffect(() => {
    measure();
  });

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={ref}
      onScroll={measure}
      data-slot="dialog-body"
      className={[
        "min-h-0 px-6 py-region text-[13.5px] leading-relaxed text-foreground",
        scrollable ? "overflow-y-auto overscroll-contain" : "overflow-hidden",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

/* ── Footer ─────────────────────────────────────────────── */

export function DialogFooter({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { edges } = useDialogContent("DialogFooter");

  return (
    <div
      data-slot="dialog-footer"
      className={[
        "flex shrink-0 flex-col-reverse gap-related border-t px-6 pb-5 pt-region transition-colors duration-200 sm:flex-row sm:justify-end *:max-sm:w-full",
        edges.bottom ? "border-border" : "border-transparent",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

/* ── Close ──────────────────────────────────────────────── */

export interface DialogCloseProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
}

export function DialogClose({ asChild, children, onClick, ...props }: DialogCloseProps) {
  const { close } = useDialogRoot("DialogClose");
  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    onClick?.(e as React.MouseEvent<HTMLButtonElement>);
    close();
  };

  if (asChild && React.isValidElement(children)) {
    const childProps = children.props as { onClick?: (e: React.MouseEvent<HTMLElement>) => void };
    return React.cloneElement(children, {
      ...props,
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childProps.onClick?.(e);
        handleClick(e);
      },
    } as React.Attributes & { onClick?: unknown });
  }

  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  );
}

export default Dialog;
