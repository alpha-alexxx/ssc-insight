"use client";

import { useState } from "react";
import { cn } from "@/components/ui/class-names";
import { PlainIcon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  passkeyDisplayName,
  useBrowserSupportsPasskeys,
  type PasskeyRow,
} from "@/features/auth/passkey";
import { longDate } from "@/platform/format";
import { useAuthSecurity, type SecurityActionResult } from "./use-auth-security";
import { PanelCard } from "./_lib/panel";

/** Matches the server's passkey name limit. */
const MAX_PASSKEY_NAME = 64;

function validateName(raw: string): { value: string } | { error: string } {
  const value = raw.trim();
  if (!value) return { error: "Enter a name for this passkey." };
  if (value.length > MAX_PASSKEY_NAME) {
    return { error: `Names stop at ${MAX_PASSKEY_NAME} characters.` };
  }
  return { value };
}

/**
 * Passkeys on the signed-in account: list, add, rename and remove.
 *
 * All three dialogs live in this file so the security panel's own dialog
 * count stays untouched. Adding runs the browser's WebAuthn ceremony; a
 * dismissed ceremony (`ERROR_CEREMONY_ABORTED`) stays quiet and leaves the
 * dialog open to retry, while real failures land in the dialog's alert.
 */
export function PasskeysCard() {
  const { passkeys, passkeysBusy, refreshPasskeys, actions } = useAuthSecurity();
  // Server snapshot starts true so a supported browser never flashes the
  // "can't create passkeys" notice during hydration; the client snapshot
  // corrects it immediately when WebAuthn is missing.
  const supported = useBrowserSupportsPasskeys(true);
  const [addOpen, setAddOpen] = useState(false);
  const [addKey, setAddKey] = useState(0);
  const [renameTarget, setRenameTarget] = useState<PasskeyRow | null>(null);
  const [renameKey, setRenameKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<PasskeyRow | null>(null);
  const [deleteKey, setDeleteKey] = useState(0);

  function openAdd() {
    setAddKey((key) => key + 1);
    setAddOpen(true);
  }

  function openRename(passkey: PasskeyRow) {
    setRenameKey((key) => key + 1);
    setRenameTarget(passkey);
  }

  function openDelete(passkey: PasskeyRow) {
    setDeleteKey((key) => key + 1);
    setDeleteTarget(passkey);
  }

  return (
    <>
      <PanelCard
        icon="fingerprint"
        title="Passkeys"
        description="Sign in with your device instead of a password."
        headingId="security-passkeys-heading"
        action={
          <Button
            variant="outline"
            size="sm"
            icon={<PlainIcon name="plus" size={13} />}
            disabled={!supported}
            onClick={openAdd}
            data-testid="passkey-add"
          >
            Add passkey
          </Button>
        }
      >
        {!supported ? (
          <p className={cn("mb-3 text-xs leading-relaxed text-muted-foreground")}>
            This browser can&apos;t create passkeys. Add or use them from a browser and device that
            support passkeys.
          </p>
        ) : null}

        {passkeysBusy && passkeys == null ? (
          <div className={cn("space-y-2")} aria-busy="true">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className={cn(
                  "flex items-center gap-3 rounded-xl border border-border/50 bg-muted/20 p-3",
                )}
              >
                <div className={cn("size-8 animate-pulse rounded-lg bg-muted")} />
                <div className={cn("flex-1 space-y-1.5")}>
                  <div className={cn("h-3 w-32 animate-pulse rounded bg-muted")} />
                  <div className={cn("h-2.5 w-20 animate-pulse rounded bg-muted/70")} />
                </div>
              </div>
            ))}
          </div>
        ) : passkeys == null ? (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-xl",
              "border border-border/60 bg-muted/20 px-4 py-3",
            )}
          >
            <p className={cn("text-xs leading-relaxed text-muted-foreground")}>
              The passkey list isn&apos;t available right now.
            </p>
            <Button
              variant="outline"
              size="sm"
              icon={<PlainIcon name="refresh" size={13} />}
              onClick={() => void refreshPasskeys()}
            >
              Retry
            </Button>
          </div>
        ) : passkeys.length === 0 ? (
          <p
            className={cn(
              "rounded-xl border border-border/60 bg-muted/20 px-4 py-3",
              "text-xs leading-relaxed text-muted-foreground",
            )}
          >
            No passkeys yet. Add one to sign in with your face, fingerprint or screen lock instead
            of a password.
          </p>
        ) : (
          <ul
            className={cn(
              "divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-muted/15",
            )}
            data-testid="passkeys-list"
          >
            {passkeys.map((passkey) => {
              const label = passkeyDisplayName(passkey);
              return (
                <li
                  key={passkey.id}
                  data-passkey-id={passkey.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30",
                  )}
                >
                  <div className={cn("flex min-w-0 items-center gap-3")}>
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg",
                        "border border-border/70 bg-background text-muted-foreground shadow-2xs",
                      )}
                    >
                      <PlainIcon name="fingerprint" size={15} tone="primary" />
                    </span>
                    <span className={cn("min-w-0 flex-1")}>
                      <span className={cn("flex flex-wrap items-center gap-2")}>
                        <span className={cn("truncate text-xs font-semibold text-foreground")}>
                          {label}
                        </span>
                        <Badge tone={passkey.backedUp ? "success" : "neutral"} outline>
                          {passkey.backedUp ? "Synced" : "Device"}
                        </Badge>
                      </span>
                      <span
                        className={cn("mt-0.5 block text-xs tabular-nums text-muted-foreground")}
                      >
                        {passkey.createdAt
                          ? `Added ${longDate(passkey.createdAt)}`
                          : "Added earlier"}
                      </span>
                    </span>
                  </div>

                  <div className={cn("flex shrink-0 items-center gap-1")}>
                    <Button
                      variant="ghost"
                      size="icon"
                      icon={<PlainIcon name="edit" size={15} />}
                      aria-label={`Rename passkey ${label}`}
                      onClick={() => openRename(passkey)}
                      data-testid="passkey-rename"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      icon={<PlainIcon name="trash" size={15} />}
                      aria-label={`Remove passkey ${label}`}
                      onClick={() => openDelete(passkey)}
                      data-testid="passkey-delete"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>

      <AddPasskeyDialog
        open={addOpen}
        sessionKey={addKey}
        onOpenChange={setAddOpen}
        add={actions.addPasskey}
      />
      <RenamePasskeyDialog
        open={renameTarget != null}
        sessionKey={renameKey}
        target={renameTarget}
        onClose={() => setRenameTarget(null)}
        rename={actions.renamePasskey}
      />
      <DeletePasskeyDialog
        open={deleteTarget != null}
        sessionKey={deleteKey}
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        remove={actions.deletePasskey}
      />
    </>
  );
}

/* ------------------------------------------------------------- Add dialog */

function AddPasskeyDialog({
  open,
  sessionKey,
  onOpenChange,
  add,
}: {
  open: boolean;
  sessionKey: number;
  onOpenChange: (open: boolean) => void;
  add: (name: string) => Promise<SecurityActionResult>;
}) {
  const [busy, setBusy] = useState(false);

  function close() {
    if (busy) return;
    setBusy(false);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent size="sm" data-testid="passkey-add-dialog">
        <DialogHeader>
          <DialogTitle>Add a passkey</DialogTitle>
          <DialogDescription>
            Name this passkey so you can recognise it later. Your browser or password manager will
            ask you to confirm it.
          </DialogDescription>
        </DialogHeader>
        <AddPasskeyForm
          key={sessionKey}
          busy={busy}
          setBusy={setBusy}
          add={add}
          onClose={close}
          onSuccess={() => {
            setBusy(false);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function AddPasskeyForm({
  busy,
  setBusy,
  add,
  onClose,
  onSuccess,
}: {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  add: (name: string) => Promise<SecurityActionResult>;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    const parsed = validateName(name);
    if ("error" in parsed) {
      setFieldError(parsed.error);
      return;
    }
    setFieldError("");
    setError("");
    setBusy(true);
    const result = await add(parsed.value);
    setBusy(false);
    if (result.ok) {
      onSuccess();
      return;
    }
    if (result.cancelled) return;
    setError(result.failure ?? "Could not add the passkey.");
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogBody className="flex flex-col gap-3.5">
        <Input
          id="passkey-add-name"
          label="Passkey name"
          placeholder="e.g. Laptop or phone"
          autoFocus
          maxLength={MAX_PASSKEY_NAME}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (fieldError) setFieldError("");
          }}
          error={fieldError}
          disabled={busy}
        />
        {error ? <ErrorBanner message={error} /> : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={busy}
          disabled={busy}
          statusLabels={{ pending: "Waiting for passkey…" }}
        >
          Add passkey
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------------------------------------------------------- Rename dialog */

function RenamePasskeyDialog({
  open,
  sessionKey,
  target,
  onClose,
  rename,
}: {
  open: boolean;
  sessionKey: number;
  target: PasskeyRow | null;
  onClose: () => void;
  rename: (id: string, name: string) => Promise<SecurityActionResult>;
}) {
  const [busy, setBusy] = useState(false);

  function close() {
    if (busy) return;
    setBusy(false);
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : close())}>
      <DialogContent size="sm" data-testid="passkey-rename-dialog">
        <DialogHeader>
          <DialogTitle>Rename passkey</DialogTitle>
          <DialogDescription>
            Choose a name that helps you recognise this passkey in the list.
          </DialogDescription>
        </DialogHeader>
        {target ? (
          <RenamePasskeyForm
            key={`${target.id}:${sessionKey}`}
            target={target}
            busy={busy}
            setBusy={setBusy}
            rename={rename}
            onClose={close}
            onSuccess={() => {
              setBusy(false);
              onClose();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function RenamePasskeyForm({
  target,
  busy,
  setBusy,
  rename,
  onClose,
  onSuccess,
}: {
  target: PasskeyRow;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  rename: (id: string, name: string) => Promise<SecurityActionResult>;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(target.name ?? "");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    const parsed = validateName(name);
    if ("error" in parsed) {
      setFieldError(parsed.error);
      return;
    }
    setFieldError("");
    setError("");
    setBusy(true);
    const result = await rename(target.id, parsed.value);
    setBusy(false);
    if (result.ok) {
      onSuccess();
      return;
    }
    if (result.cancelled) return;
    setError(result.failure ?? "Could not rename the passkey.");
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogBody className="flex flex-col gap-3.5">
        <Input
          id="passkey-rename-name"
          label="Passkey name"
          placeholder="e.g. Laptop or phone"
          autoFocus
          maxLength={MAX_PASSKEY_NAME}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (fieldError) setFieldError("");
          }}
          error={fieldError}
          disabled={busy}
        />
        {error ? <ErrorBanner message={error} /> : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={busy}>
          Save name
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------------------------------------------------------- Delete dialog */

function DeletePasskeyDialog({
  open,
  sessionKey,
  target,
  onClose,
  remove,
}: {
  open: boolean;
  sessionKey: number;
  target: PasskeyRow | null;
  onClose: () => void;
  remove: (id: string) => Promise<SecurityActionResult>;
}) {
  const [busy, setBusy] = useState(false);

  function close() {
    if (busy) return;
    setBusy(false);
    onClose();
  }

  const label = target ? passkeyDisplayName(target) : "this passkey";

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : close())}>
      <DialogContent size="sm" data-testid="passkey-delete-dialog">
        <DialogHeader>
          <DialogTitle>Remove this passkey?</DialogTitle>
          <DialogDescription>
            {label} will stop working for signing in. Other ways into your account stay as they are.
          </DialogDescription>
        </DialogHeader>
        {target ? (
          <DeletePasskeyContent
            key={`${target.id}:${sessionKey}`}
            targetId={target.id}
            busy={busy}
            setBusy={setBusy}
            remove={remove}
            onClose={close}
            onSuccess={() => {
              setBusy(false);
              onClose();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DeletePasskeyContent({
  targetId,
  busy,
  setBusy,
  remove,
  onClose,
  onSuccess,
}: {
  targetId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  remove: (id: string) => Promise<SecurityActionResult>;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [error, setError] = useState("");

  async function confirm() {
    setError("");
    setBusy(true);
    const result = await remove(targetId);
    setBusy(false);
    if (result.ok) {
      onSuccess();
      return;
    }
    if (result.cancelled) return;
    setError(result.failure ?? "Could not remove the passkey.");
  }

  return (
    <>
      {error ? (
        <DialogBody>
          <ErrorBanner message={error} />
        </DialogBody>
      ) : null}
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={() => void confirm()}
          loading={busy}
          disabled={busy}
          data-testid="passkey-delete-confirm"
        >
          Remove passkey
        </Button>
      </DialogFooter>
    </>
  );
}

/* --------------------------------------------------------------- helpers */

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-xl border border-destructive/30",
        "bg-destructive/10 px-3 py-2.5 text-xs leading-relaxed text-destructive",
      )}
    >
      <PlainIcon name="danger" size={14} tone="destructive" className={cn("mt-0.5 shrink-0")} />
      <span>{message}</span>
    </div>
  );
}
