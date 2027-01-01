import type { Filter, FilterField } from "@/components/ui/filter-bar";
import { SUBJECTS, subjectIds, type Filters, type SubjectId } from "@/features/attempts/domain";

/**
 * Pure bridge between the `/history` query contract (`Filters`, mirrored in
 * the URL and parsed by `filtersSchema`) and the shared Hairline `FilterBar`.
 *
 * The bar speaks in chips — { field, op, values | from/to } — while the list
 * API speaks in the flat `Filters` object. Keeping the translation here (no
 * React, no DOM) means the loss-free round trip is testable on its own, and the
 * band component only memoises these two functions.
 *
 * Everything the bar can say is expressible in the contract, with two single-
 * value fields that need care:
 *  - `type` is one of three mock types, so a multi-check type selection is
 *    canonicalised to the equivalent single `type` (one allowed) or `typeNot`
 *    (one excluded). Selecting nothing, or everything, writes no type filter.
 *  - `tier` keeps its legacy single value for the switcher-scoped views;
 *    tier chips write `tierIn` / `tierNot` lists so any subset of an exam's
 *    tiers survives a round trip.
 */

/** The three record types, in the order the bar offers them. */
const TYPE_VALUES = ["full", "subject", "sectional"] as const;
type MockType = (typeof TYPE_VALUES)[number];

const TYPE_LABELS: Record<MockType, string> = {
  full: "Full mocks",
  subject: "Subject wise",
  sectional: "Sectional wise",
};

/** Stable chip ids: one per field and direction, so chips keep their identity. */
export const HISTORY_CHIP_ID = {
  type: "type",
  typeNot: "typeNot",
  subject: "subject",
  subjectNot: "subjectNot",
  platform: "platform",
  platformNot: "platformNot",
  tier: "tier",
  tierNot: "tierNot",
  date: "date",
} as const;

export type HistoryFilterContext = {
  /** Distinct platforms seen in the account's full-scope records. */
  platforms: string[];
  /** Tiers of the active exam, in pattern order. */
  tiers: { id: string; label: string }[];
};

const subjectLabel = (id: string) => SUBJECTS[id as SubjectId]?.short ?? id;
const isMockType = (value: string): value is MockType =>
  (TYPE_VALUES as readonly string[]).includes(value);
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

const unique = (values: string[]) => [...new Set(values)];

/** The fields the bar offers. Unknown active values stay listed so a deep
 * link with a retired platform or tier can still be seen and unticked. */
export function historyFilterFields(
  ctx: HistoryFilterContext,
  active: Filters = {},
): FilterField[] {
  const fields: FilterField[] = [
    {
      id: "type",
      label: "Mock type",
      type: "option",
      options: TYPE_VALUES.map((value) => ({ value, label: TYPE_LABELS[value] })),
    },
    {
      id: "subject",
      label: "Subject",
      type: "option",
      options: subjectIds.map((id) => ({ value: id, label: subjectLabel(id) })),
    },
  ];

  const platforms = unique([
    ...ctx.platforms,
    ...(active.platform ?? []),
    ...(active.platformNot ?? []),
  ]).sort((a, b) => a.localeCompare(b));
  if (platforms.length)
    fields.push({
      id: "platform",
      label: "Platform",
      type: "option",
      options: platforms.map((platform) => ({ value: platform, label: platform })),
    });

  const tierOptions = new Map<string, string>();
  for (const tier of ctx.tiers) tierOptions.set(tier.id, tier.label);
  for (const id of [
    ...(active.tier && active.tier !== "all" ? [active.tier] : []),
    ...(active.tierIn ?? []),
    ...(active.tierNot ?? []),
  ])
    if (!tierOptions.has(id)) tierOptions.set(id, id);
  if (tierOptions.size > 1 || ctx.tiers.length > 1)
    fields.push({
      id: "tier",
      label: "Tier",
      type: "option",
      options: [...tierOptions].map(([value, label]) => ({ value, label })),
    });

  fields.push({ id: "date", label: "Attempt date", type: "range" });
  return fields;
}

/** URL/API filters → the chips the bar shows. `type=all` is "no filter". */
export function filtersFrom(filters: Filters): Filter[] {
  const out: Filter[] = [];
  const type = filters.type && filters.type !== "all" ? filters.type : undefined;
  if (type) out.push({ id: HISTORY_CHIP_ID.type, field: "type", op: "is", values: [String(type)] });
  if (filters.typeNot)
    out.push({
      id: HISTORY_CHIP_ID.typeNot,
      field: "type",
      op: "is not",
      values: [String(filters.typeNot)],
    });
  if (filters.subject?.length)
    out.push({
      id: HISTORY_CHIP_ID.subject,
      field: "subject",
      op: "is",
      values: [...filters.subject],
    });
  if (filters.subjectNot?.length)
    out.push({
      id: HISTORY_CHIP_ID.subjectNot,
      field: "subject",
      op: "is not",
      values: [...filters.subjectNot],
    });
  if (filters.platform?.length)
    out.push({
      id: HISTORY_CHIP_ID.platform,
      field: "platform",
      op: "is",
      values: [...filters.platform],
    });
  if (filters.platformNot?.length)
    out.push({
      id: HISTORY_CHIP_ID.platformNot,
      field: "platform",
      op: "is not",
      values: [...filters.platformNot],
    });
  if (filters.tier && filters.tier !== "all")
    out.push({ id: HISTORY_CHIP_ID.tier, field: "tier", op: "is", values: [filters.tier] });
  else if (filters.tierIn?.length)
    out.push({
      id: HISTORY_CHIP_ID.tier,
      field: "tier",
      op: "is",
      values: [...filters.tierIn],
    });
  if (filters.tierNot?.length)
    out.push({
      id: HISTORY_CHIP_ID.tierNot,
      field: "tier",
      op: "is not",
      values: [...filters.tierNot],
    });
  if (filters.from || filters.to)
    out.push({
      id: HISTORY_CHIP_ID.date,
      field: "date",
      op: "between",
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
    });
  return out;
}

/**
 * Chips → the complete positive/negative filter set for the bar's fields.
 * `search` is the band's own field and is never touched here. Returning every
 * bar-owned key (absent = unset) lets the caller merge unconditionally.
 */
export function filtersPatch(next: Filter[]): Partial<Filters> {
  const positive = new Map<string, string[]>();
  const negative = new Map<string, string[]>();
  let from: string | undefined;
  let to: string | undefined;

  for (const filter of next) {
    if (filter.op === "between") {
      if (filter.field !== "date") continue;
      if (filter.from && DAY_KEY.test(filter.from)) from = filter.from;
      if (filter.to && DAY_KEY.test(filter.to)) to = filter.to;
      continue;
    }
    if (!("values" in filter)) continue;
    const target = filter.op === "is" ? positive : filter.op === "is not" ? negative : null;
    if (!target) continue;
    target.set(filter.field, [...(target.get(filter.field) ?? []), ...filter.values]);
  }

  const patch: Partial<Filters> = {};

  // Mock type: three-value universe, so any selection is one positive value,
  // one exclusion, or nothing. Excluding all three is a contradiction the
  // contract can still carry: the same type required and excluded matches no
  // record, which is exactly what the reader asked for.
  const typePos = unique([...(positive.get("type") ?? [])]).filter(isMockType);
  const typeNeg = unique([...(negative.get("type") ?? [])]).filter(isMockType);
  if (typePos.length || typeNeg.length) {
    const allowed = (typePos.length ? typePos : [...TYPE_VALUES]).filter(
      (type) => !typeNeg.includes(type),
    );
    if (allowed.length === 1) patch.type = allowed[0];
    else if (allowed.length === 2) patch.typeNot = TYPE_VALUES.find((t) => !allowed.includes(t));
    else if (allowed.length === 0) {
      patch.type = "full";
      patch.typeNot = "full";
    }
  }

  const subjects = (values: string[]) =>
    unique(values.filter((v) => (subjectIds as readonly string[]).includes(v)));
  const subject = subjects(positive.get("subject") ?? []);
  const subjectNot = subjects(negative.get("subject") ?? []);
  if (subject.length) patch.subject = subject;
  if (subjectNot.length) patch.subjectNot = subjectNot;

  const clean = (values: string[]) =>
    unique(values.map((v) => v.trim()).filter((v) => v.length > 0));
  const platform = clean(positive.get("platform") ?? []);
  const platformNot = clean(negative.get("platform") ?? []);
  if (platform.length) patch.platform = platform;
  if (platformNot.length) patch.platformNot = platformNot;

  const tierIn = clean(positive.get("tier") ?? []);
  const tierNot = clean(negative.get("tier") ?? []);
  // The switcher's "active tier only" default is what no tier chip means, so
  // ticking every tier of the active exam has to say so explicitly: an
  // explicit `tierIn` list suppresses the default and keeps the chip visible.
  if (tierIn.length) patch.tierIn = tierIn;
  if (tierNot.length) patch.tierNot = tierNot;

  if (from) patch.from = from;
  if (to) patch.to = to;

  return patch;
}

/** Every filter the bar owns. A chip change replaces all of them at once. */
const BAR_KEYS = [
  "type",
  "typeNot",
  "subject",
  "subjectNot",
  "platform",
  "platformNot",
  "tier",
  "tierIn",
  "tierNot",
  "from",
  "to",
] as const satisfies readonly (keyof Filters)[];

/**
 * Apply a bar patch to the current filters: the bar's fields are cleared and
 * rewritten from the patch, everything else (`search`, the server-owned
 * `examId`) is kept. Clearing first is what makes removing a chip stick —
 * `filtersPatch` only lists keys that are set now.
 */
export function applyFiltersPatch(current: Filters, patch: Partial<Filters>): Filters {
  const next: Filters = { ...current };
  for (const key of BAR_KEYS) delete next[key];
  return { ...next, ...patch };
}

/** True when a chip, a date range or the search narrows the list. */
export function isHistoryNarrowed(filters: Filters): boolean {
  return !!(
    (filters.type && filters.type !== "all") ||
    filters.typeNot ||
    filters.subject?.length ||
    filters.subjectNot?.length ||
    filters.platform?.length ||
    filters.platformNot?.length ||
    (filters.tier && filters.tier !== "all") ||
    filters.tierIn?.length ||
    filters.tierNot?.length ||
    filters.from ||
    filters.to ||
    filters.search
  );
}
