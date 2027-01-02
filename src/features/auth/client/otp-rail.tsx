"use client";

import * as React from "react";
import { PlainIcon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";
import { authFailureCopy, EmailAuthError } from "@/features/auth/email-client";

export type OtpStatus = "idle" | "verifying" | "error" | "success";
export type OtpChannel = "email" | "authenticator";

export interface OtpResendResult {
  retryAfterSeconds?: number | null;
  sentAt?: number;
}

export interface OtpRailResend {
  /** Product cooldown; a longer server Retry-After wins. */
  seconds: number;
  /** Set after the server reports a rate limit for the current challenge. */
  retryAfterSeconds?: number | null;
  /** Persisted by the form if the code step is temporarily unmounted. */
  sentAt?: number;
  onResend: () => void | OtpResendResult | Promise<void | OtpResendResult>;
}

export interface OtpRailProps {
  value: string;
  /** A real edit or a successful resend, never an automatic error dismissal. */
  onValueChange: (value: string) => void;
  onComplete?: (code: string) => void;
  status?: OtpStatus;
  error?: React.ReactNode;
  hint?: React.ReactNode;
  resend?: OtpRailResend | null;
  channel: OtpChannel;
  length?: number;
  onBack?: () => void;
  backLabel?: string;
  autoFocus?: boolean;
  /** Keep a delivery/rate-limit failure distinct from an invalid code. */
  invalid?: boolean;
  className?: string;
}

const css = `
@keyframes lh-otp-drop {
  0% { opacity: 0; transform: translate3d(0, -12px, 0) scale(.72); }
  62% { opacity: 1; transform: translate3d(0, 2px, 0) scale(1.05); }
  100% { opacity: 1; transform: none; }
}
@keyframes lh-otp-shake {
  0%, 100% { transform: translateX(0); }
  18% { transform: translateX(-8px); }
  36% { transform: translateX(6px); }
  54% { transform: translateX(-4px); }
  72% { transform: translateX(2px); }
}
@keyframes lh-otp-sweep {
  from { transform: translateX(-100%); }
  to { transform: translateX(100%); }
}
@keyframes lh-otp-blink {
  50% { opacity: 0; }
}
@keyframes lh-otp-draw {
  to { stroke-dashoffset: 0; }
}
.lh-otp-rail {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--lh-otp-n, 6), 1fr);
  overflow: hidden;
  height: var(--space-16);
  border-radius: var(--radius-panel);
  background: var(--background);
  box-shadow: inset 0 0 0 1px var(--border);
  transition: box-shadow 250ms var(--ease-out-soft, cubic-bezier(.22, 1, .36, 1));
}
.lh-otp-field[data-focus="true"] .lh-otp-rail {
  box-shadow: inset 0 0 0 1px var(--ring), 0 0 0 3px color-mix(in oklab, var(--ring) 16%, transparent);
}
.lh-otp-field[data-status="error"] .lh-otp-rail {
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--destructive) 60%, transparent);
  animation: lh-otp-shake 440ms cubic-bezier(.36, .07, .19, .97);
}
.lh-otp-field[data-status="success"] .lh-otp-rail {
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--success) 55%, transparent);
  background: color-mix(in oklab, var(--success) 6%, var(--background));
}
.lh-otp-slot {
  position: relative;
  display: grid;
  place-items: center;
  font-size: 25px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--foreground);
}
.lh-otp-slot + .lh-otp-slot::before {
  content: "";
  position: absolute;
  left: 0;
  top: 24%;
  bottom: 24%;
  width: 1px;
  background: var(--border);
}
.lh-otp-field[data-status="error"] .lh-otp-slot { color: var(--destructive); }
.lh-otp-field[data-status="success"] .lh-otp-slot { color: var(--success); }
.lh-otp-digit { display: inline-block; animation: lh-otp-drop 360ms cubic-bezier(.3, 1.4, .5, 1) both; }
.lh-otp-dot { width: 5px; height: 5px; border-radius: 50%; background: color-mix(in oklab, var(--muted-foreground) 45%, transparent); }
.lh-otp-caret {
  width: 2px;
  height: 26px;
  border-radius: var(--radius-xs);
  background: var(--primary);
  animation: lh-otp-blink 1s steps(1) infinite;
}
.lh-otp-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 2.5px;
  width: calc(100% / var(--lh-otp-n, 6));
  transform: translateX(calc(var(--lh-otp-i, 0) * 100%));
  background: var(--primary);
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  opacity: .85;
  transition: transform 320ms cubic-bezier(.3, 1.2, .5, 1), opacity 200ms ease;
}
.lh-otp-field[data-focus="false"] .lh-otp-bar { opacity: .3; }
.lh-otp-field[data-status="error"] .lh-otp-bar { background: var(--destructive); }
.lh-otp-field[data-status="success"] .lh-otp-bar { opacity: 0; }
.lh-otp-scan {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--primary) 18%, transparent), transparent);
  animation: lh-otp-sweep 1.1s cubic-bezier(.6, 0, .4, 1) infinite;
}
.lh-otp-check path {
  stroke-dasharray: 24;
  stroke-dashoffset: 24;
  animation: lh-otp-draw 480ms 80ms cubic-bezier(.65, 0, .35, 1) forwards;
}
.lh-otp-ring-fill { transition: stroke-dashoffset 1s linear; }
@media (prefers-reduced-motion: reduce) {
  .lh-otp-digit, .lh-otp-caret, .lh-otp-scan, .lh-otp-field[data-status="error"] .lh-otp-rail, .lh-otp-check path {
    animation: none;
  }
  .lh-otp-check path { stroke-dashoffset: 0; }
  .lh-otp-ring-fill { transition: none; }
  .lh-otp-bar { transition: none; }
}
`;

function digits(value: string) {
  return value.replace(/\D/g, "");
}

export function OtpRail({
  value,
  onValueChange,
  onComplete,
  status = "idle",
  error,
  hint,
  resend = null,
  channel,
  length = 6,
  onBack,
  backLabel = "Go back",
  autoFocus = false,
  invalid,
  className,
}: OtpRailProps) {
  const id = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const resendRef = React.useRef<HTMLButtonElement>(null);
  const completeRef = React.useRef<string | null>(null);
  const desiredCaret = React.useRef<number | null>(null);
  const [focused, setFocused] = React.useState(false);
  const [selection, setSelection] = React.useState({ start: 0, end: 0 });
  const [sending, setSending] = React.useState(false);
  const [resendError, setResendError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const seconds = resend?.seconds ?? 0;
  const initialRetry = resend?.retryAfterSeconds ?? 0;
  const sentAt = resend?.sentAt;
  const hasResend = Boolean(resend);
  const [duration, setDuration] = React.useState(Math.max(seconds, initialRetry));
  const [deadline, setDeadline] = React.useState(() => (sentAt ?? Date.now()) + duration * 1000);
  const [left, setLeft] = React.useState(duration);
  const [ready, setReady] = React.useState(false);
  const locked = status === "verifying" || status === "success";

  React.useEffect(() => {
    if (!hasResend) return;
    // Reset a newly sent/rate-limited clock after the prop update commits.
    const timer = window.setTimeout(() => {
      const next = Math.max(seconds, initialRetry);
      setDuration(next);
      setDeadline((sentAt ?? Date.now()) + next * 1000);
      setLeft(next);
      setReady(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [sentAt, hasResend, seconds, initialRetry]);

  React.useEffect(() => {
    if (!hasResend || deadline <= 0) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) setReady(true);
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [deadline, hasResend]);

  React.useEffect(() => {
    if (value.length < length) {
      completeRef.current = null;
      return;
    }
    if (completeRef.current === value) return;
    completeRef.current = value;
    onComplete?.(value);
  }, [value, length, onComplete]);

  React.useEffect(() => {
    const input = inputRef.current;
    if (desiredCaret.current === null || !input) return;
    const caret = Math.min(desiredCaret.current, value.length);
    input.setSelectionRange(caret, caret);
    setSelection({ start: caret, end: caret });
    desiredCaret.current = null;
  }, [value]);

  function edit(next: string, caret: number) {
    desiredCaret.current = Math.min(caret, next.length);
    setResendError("");
    setNotice("");
    onValueChange(next);
  }

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (locked || sending) return;
    const raw = event.target.value;
    const next = digits(raw).slice(0, length);
    const rawCaret = event.target.selectionStart ?? raw.length;
    const nextCaret = Math.min(digits(raw.slice(0, rawCaret)).length, next.length);
    edit(next, nextCaret);
  }

  function onPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    if (locked || sending) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    const input = event.currentTarget;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    const pasted = event.clipboardData.getData("text");
    const before = value.slice(0, start);
    const next = digits(before + pasted + value.slice(end)).slice(0, length);
    const caret = Math.min(digits(before + pasted).length, next.length);
    edit(next, caret);
  }

  function syncSelection(event: React.SyntheticEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    if (desiredCaret.current !== null) return;
    setSelection({
      start: input.selectionStart ?? input.value.length,
      end: input.selectionEnd ?? input.value.length,
    });
  }

  function restoreCodeFocus() {
    const active = document.activeElement;
    if (active === document.body || active === inputRef.current || active === resendRef.current) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }

  function startCooldown(retryAfterSeconds?: number | null, requestedAt = Date.now()) {
    const next = Math.max(seconds, retryAfterSeconds ?? 0);
    setDuration(next);
    setDeadline(requestedAt + next * 1000);
    setLeft(next);
    setReady(false);
  }

  async function handleResend() {
    if (!resend || left > 0 || sending || locked) return;
    setSending(true);
    setResendError("");
    setNotice("");
    try {
      const result = await resend.onResend();
      startCooldown(result?.retryAfterSeconds, result?.sentAt);
      completeRef.current = null;
      onValueChange("");
      setNotice("A new code is on its way.");
      restoreCodeFocus();
    } catch (caught) {
      setResendError(
        caught instanceof EmailAuthError
          ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
          : "Could not send another code. Check your connection and try again.",
      );
      if (caught instanceof EmailAuthError && caught.retryAfterSeconds !== null) {
        startCooldown(caught.retryAfterSeconds);
      }
      /* A transport failure must not erase digits the reader has entered. */
    } finally {
      setSending(false);
    }
  }

  const active = Math.min(focused ? selection.end : value.length, length - 1);
  const messageId = `${id}-message`;
  const isInvalid = invalid ?? status === "error";
  const message = resendError
    ? resendError
    : status === "success"
      ? "Verified. One moment…"
      : status === "error"
        ? (error ?? "That code isn't right. Try again.")
        : status === "verifying"
          ? "Checking the code…"
          : (notice ??
            hint ??
            (channel === "email"
              ? "Paste the code or type it — it checks itself when complete."
              : "Type the 6-digit code from your authenticator app."));
  const tone = resendError || status === "error" ? "error" : status;
  const circumference = 2 * Math.PI * 8.5;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, left / duration)) : 0;

  return (
    <div
      className={cn("flex flex-col", className)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && onBack && !sending && !locked) {
          event.preventDefault();
          onBack();
        }
      }}
    >
      <style href="lh-auth-otp" precedence="default">
        {css}
      </style>
      <div
        className="lh-otp-field"
        data-focus={focused ? "true" : "false"}
        data-status={tone}
        style={
          {
            "--lh-otp-n": length,
            "--lh-otp-i": active,
          } as React.CSSProperties
        }
        aria-busy={status === "verifying" || undefined}
      >
        <div className="relative">
          <input
            ref={inputRef}
            id={id}
            value={value}
            onChange={onChange}
            onPaste={onPaste}
            onSelect={syncSelection}
            onFocus={(event) => {
              setFocused(true);
              syncSelection(event);
            }}
            onBlur={() => setFocused(false)}
            readOnly={locked || sending}
            autoFocus={autoFocus}
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={length}
            spellCheck={false}
            aria-label={`${length}-digit ${channel === "email" ? "emailed" : "authenticator"} code`}
            aria-invalid={isInvalid || undefined}
            aria-describedby={messageId}
            className="absolute inset-0 z-20 h-full w-full cursor-text bg-transparent text-[16px] text-transparent caret-transparent opacity-[0.01] outline-none"
          />
          <div aria-hidden="true" className="lh-otp-rail">
            {Array.from({ length }, (_, i) => {
              const char = value[i];
              const isActive = focused && i === active && status !== "success";
              const selected = focused && i >= selection.start && i < selection.end;
              return (
                <span key={i} className={cn("lh-otp-slot", selected && "bg-accent")}>
                  {char ? (
                    <span key={`${i}-${char}`} className="lh-otp-digit">
                      {char}
                    </span>
                  ) : isActive ? (
                    <span className="lh-otp-caret" />
                  ) : (
                    <span className="lh-otp-dot" />
                  )}
                </span>
              );
            })}
            <span className="lh-otp-bar" />
            {status === "verifying" ? <span className="lh-otp-scan" /> : null}
            {status === "success" ? (
              <span className="absolute inset-y-0 right-related z-10 grid place-items-center text-success">
                <PlainIcon name="check" size={20} className="lh-otp-check size-5" />
              </span>
            ) : null}
          </div>
        </div>

        <p
          id={messageId}
          role="status"
          aria-live="polite"
          data-tone={tone}
          className={cn(
            "mt-related flex min-h-[1.35rem] items-center gap-attached text-[12.5px] leading-snug",
            tone === "error" && "oz-error-inline text-destructive",
            tone === "success" && "text-success",
            (tone === "idle" || tone === "verifying") && "text-muted-foreground",
          )}
        >
          {message}
        </p>
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {ready ? "Resend is now available." : ""}
        </span>
      </div>

      <div className="mt-region flex flex-wrap items-center justify-between gap-grouped border-t border-border pt-region">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            disabled={sending || locked}
            className="oz-secondary-action cursor-pointer text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-50"
          >
            {backLabel}
          </button>
        ) : (
          <span />
        )}

        {resend ? (
          <button
            ref={resendRef}
            type="button"
            onClick={handleResend}
            disabled={left > 0 || sending || locked}
            aria-describedby={messageId}
            className="inline-flex h-8 cursor-pointer items-center gap-related rounded-full pr-control-x pl-attached text-xs font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent disabled:cursor-default disabled:text-muted-foreground disabled:hover:bg-transparent"
          >
            <span className="relative grid size-6 place-items-center" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="-rotate-90">
                <circle cx="10" cy="10" r="8.5" stroke="var(--border)" strokeWidth="2" />
                <circle
                  className="lh-otp-ring-fill"
                  cx="10"
                  cy="10"
                  r="8.5"
                  stroke="var(--primary)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={circumference.toFixed(2)}
                  strokeDashoffset={(circumference * (1 - ratio)).toFixed(2)}
                />
              </svg>
              <span className="absolute text-xs font-semibold tabular-nums">
                {left > 0 ? left : "↻"}
              </span>
            </span>
            {sending ? "Sending…" : left > 0 ? `Resend in ${left}s` : "Resend code"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
