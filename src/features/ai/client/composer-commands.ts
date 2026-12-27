/**
 * Pure command matching and explainable ranking for the Ask composer.
 *
 * The ranking is deliberately conservative: a command only gets an evidence
 * boost when it declares compatibility with evidence that is already ready.
 * Uploading or failed attachments never reach this function as evidence.
 */

export type ComposerEvidenceKind = "image" | "document" | "file";

export interface ComposerCommandCompatibility {
  /** Evidence kinds this command can actually consume. */
  evidence: readonly ComposerEvidenceKind[];
  /** Deterministic preference among otherwise compatible commands. */
  boost?: number;
  /** Shown when ready evidence exists but this command cannot use it. */
  rejection?: string;
}

export interface ComposerCommandCandidate {
  id: string;
  label: string;
  description?: string;
  keywords?: readonly string[];
  disabled?: boolean;
  compatibility?: ComposerCommandCompatibility;
  /** What the mode-owned scope will be if this command is chosen. */
  scopeSummary?: string;
}

export interface ComposerEvidenceSummary {
  readyEvidence: readonly ComposerEvidenceKind[];
  readyCount: number;
  pendingCount: number;
  failedCount: number;
}

export interface ComposerCommandMatch {
  trigger: "/" | "@";
  query: string;
  start: number;
  end: number;
}

export type RankedComposerCommand<T extends ComposerCommandCandidate> = T & {
  bestMatch: boolean;
  matchReason?: string;
};

export function composerCommandMatchAt(text: string, caret: number): ComposerCommandMatch | null {
  const before = text.slice(0, Math.max(0, Math.min(text.length, caret)));
  const match = before.match(/(^|\s)([/@])([^\s/@]*)$/);
  if (!match) return null;
  const trigger = match[2] as "/" | "@";
  return {
    trigger,
    query: match[3].toLowerCase(),
    start: before.length - (trigger.length + match[3].length),
    end: before.length,
  };
}

function matchesQuery(command: ComposerCommandCandidate, query: string): boolean {
  if (!query) return true;
  const haystack = [command.label, command.description, ...(command.keywords ?? [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function evidenceLabel(evidence: readonly ComposerEvidenceKind[]): string {
  const hasImage = evidence.includes("image");
  const hasDocument = evidence.includes("document");
  if (hasImage && !hasDocument) return "image";
  if (hasDocument && !hasImage) return "document";
  return "attachment";
}

/**
 * Filter and rank commands in a deterministic order:
 * 1. enabled commands before disabled commands;
 * 2. compatible commands before incompatible commands when ready evidence exists;
 * 3. higher declared compatibility boost first;
 * 4. original declaration order.
 */
export function rankComposerCommands<T extends ComposerCommandCandidate>(
  commands: readonly T[],
  query: string,
  evidence: ComposerEvidenceSummary,
): RankedComposerCommand<T>[] {
  const normalizedQuery = query.trim().toLowerCase();
  const hasReadyEvidence = evidence.readyEvidence.length > 0;
  const evidenceName = evidenceLabel(evidence.readyEvidence);
  const readyNoun = evidence.readyCount === 1 ? evidenceName : `${evidenceName}s`;

  const ranked = commands
    .map((command, index) => {
      const compatible =
        hasReadyEvidence &&
        Boolean(
          command.compatibility?.evidence.some((kind) => evidence.readyEvidence.includes(kind)),
        );
      const matchReason = hasReadyEvidence
        ? compatible
          ? `Uses ${evidence.readyCount} ready ${readyNoun}`
          : (command.compatibility?.rejection ?? `${command.label} doesn’t use attached evidence`)
        : undefined;

      return {
        command,
        index,
        compatible,
        matchReason,
      };
    })
    .filter(({ command }) => matchesQuery(command, normalizedQuery))
    .sort((a, b) => {
      const disabled = Number(Boolean(a.command.disabled)) - Number(Boolean(b.command.disabled));
      if (disabled !== 0) return disabled;
      if (hasReadyEvidence) {
        const compatible = Number(!a.compatible) - Number(!b.compatible);
        if (compatible !== 0) return compatible;
        const boost =
          Number(b.command.compatibility?.boost ?? 0) - Number(a.command.compatibility?.boost ?? 0);
        if (boost !== 0) return boost;
      }
      return a.index - b.index;
    });

  const bestId = ranked.find(({ command, compatible }) => !command.disabled && compatible)?.command
    .id;

  return ranked.map(({ command, compatible, matchReason }) => ({
    ...command,
    bestMatch: Boolean(hasReadyEvidence && compatible && command.id === bestId),
    matchReason,
  }));
}
