"use client";

import * as React from "react";
import { CHAT_ATTACHMENT_ACCEPT } from "@/features/storage/chat-attachment-policy";
import { type ChatAttachmentReadiness } from "@/features/ai/attachments";
import {
  type ComposerCommandCompatibility,
  type ComposerEvidenceSummary,
  composerCommandMatchAt,
  rankComposerCommands,
} from "@/features/ai/client/composer-commands";
import { AgentComposer, AgentComposerBeam } from "@/components/ui/agent-composer";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { MentionMenu, MentionMenuList, type MentionMenuOption } from "@/components/ui/mention-menu";
import { Sheet } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";

export type ComposerStatus = "ready" | "submitted" | "streaming" | "error";

export interface PromptComposerCommand {
  id: string;
  label: string;
  description?: string;
  keywords?: readonly string[];
  icon?: React.ReactNode;
  compatibility?: ComposerCommandCompatibility;
  /** What the existing mode/tool actually owns; not a promotional fake scope. */
  scopeSummary?: string;
  /** Existing real disabled states, such as an active tool or disabled provider. */
  disabled?: boolean;
  /** Typed and pointer selection intentionally share this one host-owned seam. */
  onSelect: () => void;
}

export interface PromptComposerContextChip {
  /** Retained for external tools; Ask uses modePicker as its one mode home. */
  commandId?: string;
  id: string;
  label: string;
  icon?: React.ReactNode;
  scopeSummary?: string;
  onRemove: () => void;
  clearDisabled?: boolean;
}

export interface PromptComposerModePicker {
  commandId: string;
  label: string;
  icon?: React.ReactNode;
  scopeSummary?: string;
  disabled?: boolean;
  clearDisabled?: boolean;
  onClear?: () => void;
}

export interface PromptComposerProps extends Omit<
  React.FormHTMLAttributes<HTMLFormElement>,
  "onSubmit" | "defaultValue"
> {
  value?: string;
  onValueChange?: (value: string) => void;
  defaultValue?: string;
  onSubmit: (value: string) => void;
  onStop?: () => void;
  allowEmpty?: boolean;
  /** Readiness is derived once by the host's single attachment partition. */
  attachmentReadiness?: Pick<ChatAttachmentReadiness, "ready" | "pending" | "failed">;
  /** Only ready, currently supported evidence may rank commands. */
  evidenceSummary?: ComposerEvidenceSummary;
  disabled?: boolean;
  disabledReason?: React.ReactNode;
  status?: ComposerStatus;
  placeholder?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  expandable?: boolean;
  borderBeam?: boolean;
  placement?: "embedded" | "center" | "docked";
  maxLength?: number;
  /** Host readiness is a guard, not an autonomous submission signal. */
  canSend?: boolean;
  commands?: readonly PromptComposerCommand[];
  /** The existing mode and clear seam; no second home or second menu. */
  modePicker?: PromptComposerModePicker;
  /** Compatibility for other existing tools; never rendered alongside modePicker. */
  contextChip?: PromptComposerContextChip;
  cloudEnabled?: boolean;
  cloudDisabledReason?: string;
  /** Backward-compatible adapter to the unified Cloud Files opener. */
  onOpenCloud?: () => void;
  onCloudOpenChange?: (open: boolean) => void;
  /** Instructions for the host's actual picker, never a slash command. */
  onCloudFilesSelected?: (files: File[]) => Promise<void>;
  onFilesSelected?: (files: File[]) => void;
  filesDisabledReason?: string;
  accept?: string;
  onPasteFiles?: (files: File[]) => void;
  attachments?: React.ReactNode;
  usageOnly?: React.ReactNode;
  topStrip?: React.ReactNode;
  stripTrailing?: React.ReactNode;
  before?: React.ReactNode;
  statusContent?: React.ReactNode;
  controls?: React.ReactNode;
  scope?: React.ReactNode;
}

type ComposerMenu = {
  trigger: "/" | "@";
  query: string;
  start: number;
  end: number;
  operator: "field" | "commands" | "mode";
};

const MAX_TEXTAREA = 320;
const PHONE_QUERY = "(max-width: 39.9375rem)";

function usePhoneLayout() {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}
const EMPTY_EVIDENCE: ComposerEvidenceSummary = {
  readyEvidence: [],
  readyCount: 0,
  pendingCount: 0,
  failedCount: 0,
};

export function countDraftWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function isComposing(event: React.KeyboardEvent<HTMLTextAreaElement>) {
  return Boolean(event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229);
}

function nextEnabled(options: readonly MentionMenuOption[], current: number, delta: number) {
  if (!options.length || options.every((option) => option.disabled)) return -1;
  let index = current < 0 ? (delta > 0 ? -1 : options.length) : current;
  for (let count = 0; count < options.length; count++) {
    index = (index + delta + options.length) % options.length;
    if (!options[index].disabled) return index;
  }
  return current;
}

function attachmentMessage(readiness: PromptComposerProps["attachmentReadiness"]) {
  if (!readiness) return;
  if (readiness.failed > 0) {
    return `Evidence: ${readiness.ready} ready, ${readiness.failed} excluded from ranking and sending. Retry or remove failed files.`;
  }
  if (readiness.pending > 0) {
    return `Evidence: ${readiness.ready} ready, ${readiness.pending} uploading or processing. Sending is paused; your draft remains editable.`;
  }
  if (readiness.ready > 0) return `Evidence: ${readiness.ready} ready`;
}

/** The production writing surface. The host owns text, commands, upload generation,
 * mode approval and submission; this component deliberately owns no such domain state.
 * Desktop and phone use the same ranked MentionMenuList, never two list implementations.
 */
export const PromptComposer = React.forwardRef<HTMLFormElement, PromptComposerProps>(
  function PromptComposer(
    {
      value,
      onValueChange,
      defaultValue,
      onSubmit,
      onStop,
      allowEmpty = false,
      canSend,
      attachmentReadiness,
      evidenceSummary = EMPTY_EVIDENCE,
      disabled = false,
      disabledReason,
      status = "ready",
      placeholder = "Message…",
      ariaLabel = "Message",
      autoFocus = true,
      expandable = false,
      borderBeam = false,
      placement = "embedded",
      maxLength,
      commands = [],
      modePicker,
      contextChip,
      cloudEnabled,
      cloudDisabledReason,
      onOpenCloud,
      onCloudOpenChange,
      onFilesSelected,
      filesDisabledReason,
      accept = CHAT_ATTACHMENT_ACCEPT,
      onPasteFiles,
      attachments,
      usageOnly,
      topStrip,
      stripTrailing,
      before,
      statusContent,
      controls,
      scope,
      className = "",
      ...props
    },
    forwardedRef,
  ) {
    const isPhone = usePhoneLayout();
    const baseId = React.useId();
    const textareaId = `${baseId}-input`;
    const menuId = `${baseId}-menu`;
    const descriptionId = `${baseId}-description`;
    const lengthId = `${baseId}-length`;
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);
    const wrapper = React.useRef<HTMLDivElement>(null);
    const menuRef = React.useRef<HTMLDivElement>(null);
    const restoreFocusRef = React.useRef<HTMLElement | null>(null);
    const focusRevisionRef = React.useRef(0);
    const inputRef = React.useRef<HTMLInputElement>(null);
    const selection = React.useRef<{ start: number; end: number }>({ start: 0, end: 0 });
    const compositing = React.useRef(false);
    const [inner, setInner] = React.useState(defaultValue ?? "");
    const [expanded, setExpanded] = React.useState(false);
    const [menu, setMenu] = React.useState<ComposerMenu | null>(null);
    const [activeIndex, setActiveIndex] = React.useState(0);
    const [dismissed, setDismissed] = React.useState(false);
    const [filesOpen, setFilesOpen] = React.useState(false);
    const [dragging, setDragging] = React.useState(false);
    const text = value !== undefined ? value : inner;
    const caretRef = React.useRef(text.length);
    const wordCount = countDraftWords(text);
    const expandVisible = expandable && wordCount > 20;
    const isExpanded = expandVisible && expanded;
    const busy = status === "submitted" || status === "streaming";
    const action = busy ? (status === "submitted" ? "wait" : "stop") : "send";
    const allowSubmit =
      (canSend ?? (allowEmpty || Boolean(text.trim()))) &&
      !disabled &&
      !busy &&
      (attachmentReadiness?.pending ?? 0) === 0 &&
      (maxLength === undefined || text.length <= maxLength);
    const activeCommandId = modePicker?.commandId ?? contextChip?.commandId;
    const filesAvailable = onFilesSelected && !disabled && !filesDisabledReason;
    const fileControlVisible = Boolean(onFilesSelected || filesDisabledReason);
    const fileControlUnavailable = Boolean(filesDisabledReason || (disabled && fileControlVisible));
    const canUseCommands = commands.length > 0 && !disabled;
    const cloudAvailable = cloudEnabled ?? Boolean(onOpenCloud ?? onCloudOpenChange);
    const openCloud = () => {
      if (onOpenCloud) onOpenCloud();
      else onCloudOpenChange?.(true);
    };
    const evidenceNotice = attachmentMessage(attachmentReadiness);

    const rankedCommands = React.useMemo(() => {
      if (menu && menu.trigger !== "/") return [];
      return rankComposerCommands(
        commands.filter((command) => command.id !== "cloud-files"),
        menu?.trigger === "/" ? menu.query : "",
        evidenceSummary,
      ) as (PromptComposerCommand & { bestMatch: boolean; matchReason?: string })[];
    }, [commands, menu, evidenceSummary]);

    const currentOptions = React.useMemo<MentionMenuOption[]>(
      () =>
        menu?.trigger === "@"
          ? [
              {
                id: "cloud-files",
                label: "Cloud Files",
                description: cloudDisabledReason ?? "Choose a file from Cloud Storage.",
                icon: <Icon name="cloud" size={15} />,
                disabled: !cloudAvailable,
              },
            ]
          : rankedCommands.map((command) => ({
              id: command.id,
              label: command.label,
              description: command.description,
              icon: command.icon,
              disabled: command.disabled,
              bestMatch: command.id === activeCommandId || command.bestMatch,
              matchReason:
                command.matchReason ??
                (command.id === activeCommandId ? "Current mode" : undefined),
              scopeSummary:
                command.id === activeCommandId
                  ? (modePicker?.scopeSummary ?? command.scopeSummary)
                  : command.scopeSummary,
            })),
      [
        rankedCommands,
        activeCommandId,
        modePicker?.scopeSummary,
        menu?.trigger,
        cloudAvailable,
        cloudDisabledReason,
      ],
    );

    const setText = (next: string) => {
      if (value === undefined) setInner(next);
      onValueChange?.(next);
    };

    const setCaret = (next: number) => {
      caretRef.current = next;
      selection.current = { start: next, end: next };
    };

    const scheduleFocus = React.useCallback((target: HTMLElement | null, caret?: number) => {
      const revision = ++focusRevisionRef.current;
      let completed = false;
      const restore = () => {
        if (completed) return;
        requestAnimationFrame(() => {
          if (
            completed ||
            revision !== focusRevisionRef.current ||
            !target?.isConnected ||
            document.querySelector("dialog[open]")
          )
            return;
          completed = true;
          target.focus({ preventScroll: true });
          if (caret !== undefined && target instanceof HTMLTextAreaElement) {
            target.setSelectionRange(caret, caret);
          }
        });
      };
      // Sheet exits after 320ms. Keep a bounded fallback for a responsive
      // unmount, which skips native dialog.close() during that exit.
      const dialog = menuRef.current?.closest("dialog");
      if (dialog?.open) {
        const fallback = window.setTimeout(restore, 336);
        dialog.addEventListener(
          "close",
          () => {
            window.clearTimeout(fallback);
            restore();
          },
          { once: true },
        );
      } else restore();
    }, []);

    const closeMenu = React.useCallback(
      (restore = true) => {
        setMenu(null);
        setDismissed(true);
        setActiveIndex(0);
        if (restore) scheduleFocus(restoreFocusRef.current ?? textareaRef.current);
        else focusRevisionRef.current += 1;
        restoreFocusRef.current = null;
      },
      [scheduleFocus],
    );

    const openPointerMenu = (operator: "commands" | "mode") => {
      if (!canUseCommands || disabled) return;
      if (menu?.operator === operator) {
        closeMenu();
        return;
      }
      focusRevisionRef.current += 1;
      restoreFocusRef.current = document.activeElement as HTMLElement | null;
      const caret = textareaRef.current?.selectionStart ?? text.length;
      const hasSelection =
        textareaRef.current &&
        textareaRef.current.selectionStart !== textareaRef.current.selectionEnd;
      const match = hasSelection ? null : composerCommandMatchAt(text, caret);
      const replaceable = operator === "commands" && match?.trigger === "/";
      let end = caret;
      if (replaceable) {
        end = text.slice(caret).search(/\s/) + caret;
        if (end < caret) end = text.length;
      }
      setCaret(caret);
      setDismissed(false);
      setActiveIndex(0);
      setMenu({
        trigger: "/",
        query: replaceable ? match.query : "",
        start: replaceable ? match.start : caret,
        end: replaceable ? end : caret,
        operator,
      });
    };

    const selectCommand = (option: MentionMenuOption) => {
      if (!menu || option.disabled) {
        if (menu && currentOptions.length > 0) textareaRef.current?.focus({ preventScroll: true });
        return;
      }
      if (menu.trigger === "/") {
        const command = rankedCommands.find((candidate) => candidate.id === option.id);
        if (!command) return;
        const caret = menu.start;
        setText(text.slice(0, caret) + text.slice(menu.end));
        setCaret(caret);
        closeMenu(false);
        command.onSelect();
        scheduleFocus(textareaRef.current, caret);
        return;
      }
      // Cloud Files is the only @ implementation. It never enters slash ranking.
      // Close the intent menu before opening the real, separate Cloud Files picker.
      closeMenu();
      openCloud();
      requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (isComposing(event) || compositing.current) return;
      if (menu) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          setActiveIndex((current) =>
            nextEnabled(currentOptions, current, event.key === "ArrowDown" ? 1 : -1),
          );
          return;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          if (event.key === "Enter") event.preventDefault();
          if (
            menuActiveIndex >= 0 &&
            currentOptions[menuActiveIndex]?.id &&
            !currentOptions[menuActiveIndex]?.disabled
          ) {
            event.preventDefault();
            event.stopPropagation();
            selectCommand(currentOptions[menuActiveIndex]);
          }
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeMenu();
          return;
        }
      } else if (canUseCommands && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        const caret = event.currentTarget.selectionStart ?? event.currentTarget.value.length;
        const match = composerCommandMatchAt(event.currentTarget.value, caret);
        if (match?.trigger === "/" && match.query !== undefined) {
          event.preventDefault();
          restoreFocusRef.current = event.currentTarget;
          setDismissed(false);
          // A reopened menu navigates from its first enabled option too.
          // ArrowUp from that position wraps to the last enabled option.
          setActiveIndex(event.key === "ArrowUp" ? nextEnabled(currentOptions, 0, -1) : 0);
          setMenu({ ...match, operator: "field" });
          return;
        }
      }
      if (event.key === "Escape") {
        setDismissed(true);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        const form = event.currentTarget.form;
        if (!form?.checkValidity()) {
          event.preventDefault();
          form?.reportValidity();
          return;
        }
        event.preventDefault();
        form?.requestSubmit();
      }
    };

    const syncTypedMenu = (next: string, caret: number) => {
      if (menu?.operator !== "field" && menu) {
        setMenu(null);
        return;
      }
      const match = composerCommandMatchAt(next, caret);
      setCaret(caret);
      setDismissed(false);
      if (match) {
        restoreFocusRef.current = textareaRef.current;
        setMenu({ ...match, operator: "field" });
        setActiveIndex(0);
      } else closeMenu(false);
    };

    React.useEffect(() => {
      if (!autoFocus) return;
      textareaRef.current?.focus({ preventScroll: true });
    }, [autoFocus]);

    const menuActiveIndex =
      activeIndex >= 0 && !currentOptions[activeIndex]?.disabled
        ? activeIndex
        : nextEnabled(currentOptions, -1, 1);

    React.useLayoutEffect(() => {
      if (!menu || menuActiveIndex < 0) return;
      const option = document.getElementById(`${menuId}-${currentOptions[menuActiveIndex]?.id}`);
      option?.scrollIntoView?.({ block: "nearest" });
    }, [menuActiveIndex, currentOptions, menu, menuId]);

    const measure = React.useCallback(() => {
      const el = textareaRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      let maximum = MAX_TEXTAREA;
      if (placement === "docked") {
        const frame = el.closest<HTMLElement>("[data-ask-frame]");
        const dock = el.closest<HTMLElement>("[data-composer-dock]");
        const viewport = window.visualViewport;
        const viewportBottom =
          (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
        const bottom = Math.min(
          frame?.getBoundingClientRect().bottom ?? viewportBottom,
          viewportBottom,
        );
        const bounds = dock?.getBoundingClientRect();
        const overhead = dock ? dock.offsetHeight - el.offsetHeight : 0;
        const available = bottom - (bounds?.top ?? top) - overhead;
        maximum = Math.max(48, Math.min(maximum, available));
      }
      const mirror = document.createElement("textarea");
      const style = getComputedStyle(el);
      for (const property of [
        "width",
        "padding-top",
        "padding-right",
        "padding-bottom",
        "padding-left",
        "border-top-width",
        "border-right-width",
        "border-bottom-width",
        "border-left-width",
        "font-family",
        "font-size",
        "font-weight",
        "font-style",
        "line-height",
        "letter-spacing",
        "text-transform",
        "text-indent",
        "white-space",
        "overflow-wrap",
        "word-break",
        "tab-size",
        "box-sizing",
      ])
        mirror.style.setProperty(property, style.getPropertyValue(property));
      mirror.style.position = "absolute";
      mirror.style.visibility = "hidden";
      mirror.style.pointerEvents = "none";
      mirror.style.height = "0";
      mirror.style.overflow = "hidden";
      mirror.rows = 1;
      mirror.value = el.value;
      el.parentElement?.appendChild(mirror);
      const naturalHeight = mirror.scrollHeight;
      mirror.remove();
      const nextHeight = isExpanded ? maximum : Math.min(naturalHeight, maximum);
      el.style.height = `${nextHeight}px`;
      const hasOverflow = naturalHeight > maximum || (isExpanded && maximum > 48);
      el.style.overflowY = hasOverflow ? "auto" : "hidden";
    }, [isExpanded, placement]);

    React.useLayoutEffect(() => {
      measure();
      const el = textareaRef.current;
      el?.setSelectionRange(selection.current.start, selection.current.end);
    }, [text, measure]);

    React.useEffect(() => {
      const el = textareaRef.current;
      if (!el) return;
      const parent = wrapper.current;
      const form = el.form;
      const observer = new ResizeObserver(() => measure());
      if (form) observer.observe(form);
      else if (parent) observer.observe(parent);
      window.addEventListener("resize", measure);
      window.visualViewport?.addEventListener("resize", measure);
      window.visualViewport?.addEventListener("scroll", measure);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", measure);
        window.visualViewport?.removeEventListener("resize", measure);
        window.visualViewport?.removeEventListener("scroll", measure);
      };
    }, [measure]);

    const chooseFiles = (files: File[]) => {
      if (!filesAvailable || !onFilesSelected || !files.length) return;
      onFilesSelected(files);
    };

    const field = (
      <div ref={wrapper} className="relative min-w-0 flex-1 font-ask">
        {expandVisible && (
          <button
            type="button"
            aria-label={expanded ? "Collapse prompt editor" : "Expand prompt editor"}
            aria-expanded={expanded}
            aria-controls={textareaId}
            onClick={() => {
              const el = textareaRef.current;
              const caret = el ? ([el.selectionStart, el.selectionEnd] as const) : undefined;
              setExpanded((current) => !current);
              requestAnimationFrame(() => {
                if (!el) return;
                el.focus({ preventScroll: true });
                if (caret) el.setSelectionRange(...caret);
                el.scrollTop = 0;
              });
            }}
            className="absolute right-0 top-0 z-10 flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
          >
            <Icon
              name={expanded ? "minimize" : "maximize"}
              size={15}
              className="size-[0.9375rem]"
            />
          </button>
        )}
        <textarea
          ref={textareaRef}
          id={textareaId}
          data-ask-textarea=""
          rows={isExpanded ? 5 : 1}
          disabled={disabled}
          placeholder={placeholder}
          value={text}
          autoFocus={autoFocus}
          aria-label={ariaLabel}
          aria-describedby={
            [disabledReason && descriptionId, maxLength !== undefined && lengthId]
              .filter(Boolean)
              .join(" ") || undefined
          }
          aria-haspopup={menu ? (isPhone ? "dialog" : "listbox") : undefined}
          aria-controls={menu && !isPhone ? menuId : undefined}
          aria-activedescendant={
            menu && !isPhone && menuActiveIndex >= 0
              ? `${menuId}-${currentOptions[menuActiveIndex]?.id}`
              : undefined
          }
          onChange={(event) => {
            const next = event.target.value;
            const caret = event.target.selectionStart ?? next.length;
            setText(next);
            if (countDraftWords(next) <= 20) setExpanded(false);
            syncTypedMenu(next, caret);
          }}
          onCompositionStart={(event) => {
            compositing.current = true;
            if (!("isComposing" in event.nativeEvent)) {
              Object.defineProperty(event.nativeEvent, "isComposing", { value: true });
            }
          }}
          onCompositionEnd={() => {
            compositing.current = false;
          }}
          onSelect={(event) => {
            selection.current = {
              start: event.currentTarget.selectionStart,
              end: event.currentTarget.selectionEnd,
            };
            caretRef.current = event.currentTarget.selectionStart;
          }}
          onClick={(event) => {
            const caret = event.currentTarget.selectionStart ?? event.currentTarget.value.length;
            setCaret(caret);
            if (menu?.operator !== "field") closeMenu(false);
            else if (!dismissed) syncTypedMenu(event.currentTarget.value, caret);
          }}
          onKeyUp={(event) => {
            if (
              event.key === "Tab" ||
              event.key === "Escape" ||
              event.key === "Enter" ||
              event.key === "ArrowDown" ||
              event.key === "ArrowUp" ||
              (menu?.operator !== "field" && menu)
            )
              return;
            const caret = event.currentTarget.selectionStart ?? event.currentTarget.value.length;
            syncTypedMenu(event.currentTarget.value, caret);
          }}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            if (!filesAvailable || (!onPasteFiles && !onFilesSelected)) return;
            const files = Array.from(event.clipboardData.files);
            if (files.length) {
              event.preventDefault();
              if (onPasteFiles) onPasteFiles(files);
              else onFilesSelected?.(files);
            }
          }}
          className="block min-h-11 w-full resize-none bg-transparent px-2 py-2 text-base leading-relaxed text-foreground caret-primary outline-none placeholder:text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-70 sm:min-h-10 sm:text-sm sm:placeholder:text-xs"
        />
      </div>
    );

    const fileControl = !fileControlVisible ? null : fileControlUnavailable ? (
      <button
        type="button"
        aria-disabled="true"
        aria-label={`Attachments unavailable${filesDisabledReason || disabledReason ? `. ${filesDisabledReason ?? disabledReason}` : ""}`}
        title={
          filesDisabledReason ?? (typeof disabledReason === "string" ? disabledReason : undefined)
        }
        onClick={(event) => event.preventDefault()}
        className="flex size-9 cursor-not-allowed items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground opacity-40 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
      >
        <Icon name="paperclip" size={15} />
      </button>
    ) : (
      <DropdownMenu
        label="Add files"
        side="top"
        align="start"
        minWidth={280}
        open={filesOpen}
        onOpenChange={setFilesOpen}
        trigger={
          <button
            type="button"
            aria-label="Add files"
            title="Add local or cloud files"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
          >
            <Icon name="paperclip" size={15} />
          </button>
        }
        items={[
          {
            id: "local",
            label: "Local Files",
            icon: <Icon name="upload" size={14} />,
            onSelect: () => inputRef.current?.click(),
          },
          {
            id: "cloud",
            label: "Cloud Storage",
            icon: <Icon name="cloud" size={14} />,
            disabled: !cloudAvailable,
            ...(cloudDisabledReason ? { description: cloudDisabledReason } : {}),
            onSelect: () => {
              if (cloudAvailable) openCloud();
            },
          },
        ]}
      />
    );

    const chip = modePicker ? null : contextChip;
    const modeControl = modePicker ? (
      <div className="inline-flex h-9 min-w-0 max-w-full items-center rounded-lg border border-border bg-secondary/60 pointer-coarse:relative pointer-coarse:h-11">
        <button
          type="button"
          data-ask-control="mode"
          aria-label={`Work mode: ${modePicker.label}`}
          aria-haspopup={isPhone ? "dialog" : "listbox"}
          aria-expanded={menu?.operator === "mode"}
          disabled={modePicker.disabled ?? disabled}
          onClick={() => openPointerMenu("mode")}
          className="flex h-full min-w-0 cursor-pointer items-center gap-1.5 rounded-l-lg px-2.5 text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-45 pointer-coarse:min-h-11"
        >
          {modePicker.icon}
          <span className="max-w-28 truncate text-xs font-semibold">{modePicker.label}</span>
          <Icon name="chevronDown" size={12} className="size-3 shrink-0 text-muted-foreground" />
        </button>
        {modePicker.onClear ? (
          <button
            type="button"
            aria-label={`Remove ${modePicker.label} tool`}
            disabled={modePicker.clearDisabled || disabled}
            onClick={modePicker.onClear}
            className="flex h-full w-9 shrink-0 cursor-pointer items-center justify-center rounded-r-lg border-l border-border/70 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-40 pointer-coarse:w-11"
          >
            <Icon name="close" size={13} />
          </button>
        ) : null}
      </div>
    ) : chip ? (
      <div className="inline-flex h-9 max-w-full items-center rounded-lg border border-border bg-secondary/60 text-xs font-medium pointer-coarse:h-11">
        <span className="flex min-w-0 items-center gap-1.5 px-2.5">
          {chip.icon}
          <span className="truncate">{chip.label}</span>
          {chip.scopeSummary ? (
            <span className="truncate text-muted-foreground">· {chip.scopeSummary}</span>
          ) : null}
        </span>
        <button
          type="button"
          aria-label={`Remove ${chip.label}`}
          disabled={chip.clearDisabled || disabled}
          onClick={chip.onRemove}
          className="flex h-full min-w-9 cursor-pointer items-center justify-center rounded-r-lg border-l border-border/70 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-40 pointer-coarse:min-w-11"
        >
          <Icon name="close" size={13} />
        </button>
      </div>
    ) : null;

    const actionButton = (
      <button
        type={action === "send" ? "submit" : "button"}
        disabled={action !== "stop" && !allowSubmit}
        aria-label={action === "stop" ? "Stop" : action === "wait" ? "Sending" : "Send"}
        title={
          action === "stop"
            ? "Stop generation"
            : action === "wait"
              ? "Sending your request"
              : typeof disabledReason === "string"
                ? disabledReason
                : !text.trim() && !allowEmpty
                  ? "Write a message or attach ready evidence"
                  : attachmentReadiness?.pending
                    ? "Wait for evidence to finish preparing"
                    : "Send message"
        }
        onClick={action === "stop" ? onStop : undefined}
        className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none pointer-coarse:size-11"
      >
        {action === "send" ? (
          <Icon name="send" size={16} className="size-4" />
        ) : action === "stop" ? (
          <Icon name="stop" />
        ) : (
          <Spinner className="size-4" />
        )}
      </button>
    );

    const statusNode = (
      <>
        {disabledReason ? (
          <p
            id={descriptionId}
            role="status"
            className="inline-flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground"
          >
            <Icon name="info" size={12} className="mt-0.5 shrink-0" />
            {disabledReason}
          </p>
        ) : null}
        {statusContent}
      </>
    );

    return (
      <>
        {onFilesSelected ? (
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            multiple
            className="sr-only"
            aria-label="Local files"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (files.length) chooseFiles(files);
              event.target.value = "";
            }}
          />
        ) : null}
        <AgentComposerBeam active={borderBeam}>
          <AgentComposer
            formRef={forwardedRef}
            className={className}
            {...props}
            onInvalid={() => {
              if (maxLength && text.length > maxLength) textareaRef.current?.focus();
            }}
            onSubmit={(event) => {
              event.preventDefault();
              if (!allowSubmit || busy) {
                if (!busy) textareaRef.current?.focus();
                return;
              }
              if (!allowEmpty && !text.trim() && !canSend) {
                textareaRef.current?.focus();
                return;
              }
              closeMenu(false);
              onSubmit(text);
            }}
            onDragEnter={(event) => {
              if (filesAvailable) {
                event.preventDefault();
                setDragging(true);
              }
            }}
            onDragOver={(event) => {
              if (filesAvailable) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDragging(false);
              }
            }}
            onDrop={(event) => {
              if (!filesAvailable) return;
              event.preventDefault();
              setDragging(false);
              chooseFiles(Array.from(event.dataTransfer.files));
            }}
            dragging={dragging}
            topStrip={topStrip ?? usageOnly}
            stripTrailing={stripTrailing}
            before={
              <>
                {before}
                {controls}
                {evidenceNotice ? (
                  <span
                    data-attachment-notice=""
                    role="status"
                    className="block px-3 pb-1 text-xs leading-relaxed text-muted-foreground"
                  >
                    {evidenceNotice}
                  </span>
                ) : null}
                {maxLength ? (
                  <p
                    id={lengthId}
                    className={`px-3 text-right text-xs ${text.length >= maxLength ? "font-medium text-destructive" : "text-muted-foreground"}`}
                  >
                    {text.length}/{maxLength}
                  </p>
                ) : null}
                {menu && !isPhone ? (
                  <div className="absolute inset-x-0 bottom-[calc(100%+var(--space-attached))] z-40">
                    <MentionMenu
                      id={menuId}
                      label={
                        menu.trigger === "@"
                          ? "Cloud files"
                          : menu.operator === "mode"
                            ? "Work modes"
                            : "Composer tools"
                      }
                      trigger={menu.trigger}
                      query={menu.query}
                      activeIndex={menuActiveIndex}
                      menuRef={menuRef}
                      onActiveIndexChange={setActiveIndex}
                      onSelect={selectCommand}
                      options={currentOptions}
                    />
                  </div>
                ) : null}
              </>
            }
            attachments={attachments}
            attachmentsLabel="Attachments, scroll horizontally for more"
            status={statusNode}
            field={field}
            leading={
              <>
                {fileControl}
                {canUseCommands ? (
                  <button
                    type="button"
                    data-ask-control="command"
                    aria-label="Open tools"
                    aria-haspopup={isPhone ? "dialog" : "listbox"}
                    aria-expanded={menu?.operator === "commands"}
                    onClick={() => openPointerMenu("commands")}
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-secondary/60 text-base leading-none text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 pointer-coarse:size-11"
                  >
                    <span aria-hidden="true">⌘</span>
                  </button>
                ) : null}
                {modeControl}
              </>
            }
            scope={scope}
            trailing={actionButton}
          />
        </AgentComposerBeam>
        {isPhone ? (
          <Sheet
            open={Boolean(menu)}
            onOpenChange={(open) => {
              if (!open) closeMenu();
            }}
            side="bottom"
            title={menu?.operator === "mode" ? "Choose a work mode" : "Composer tools"}
            description={
              menu?.trigger === "@"
                ? "Choose Cloud Files; @ never selects a tool."
                : "Choose a tool or mode. Enter selects; it does not send your draft."
            }
          >
            <div
              ref={menuRef}
              className="max-h-[min(calc(100dvh-16rem),30rem)] overflow-y-auto px-5 pb-5"
            >
              <MentionMenuList
                id={menuId}
                label={
                  menu?.trigger === "@"
                    ? "Cloud files"
                    : menu?.operator === "mode"
                      ? "Work modes"
                      : "Composer tools"
                }
                trigger={menu?.trigger ?? "/"}
                query={menu?.query ?? ""}
                activeIndex={menuActiveIndex}
                listRef={menuRef}
                onActiveIndexChange={setActiveIndex}
                onSelect={selectCommand}
                options={currentOptions}
              />
            </div>
          </Sheet>
        ) : null}
      </>
    );
  },
);
