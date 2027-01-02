import type { IconName } from "@/components/ui/icon";

/**
 * The settings section registry: the one list of sections, their labels, hints
 * and icons, plus the typed address of each one.
 *
 * It is free of any "use client" boundary and of React because three sides read
 * it: the Server Component page validates `?section=` before the first paint,
 * the client view renders its navigation and headings from it, and the command
 * palette turns every section into a deep link.
 */

export const SETTINGS_SECTIONS = [
  {
    id: "exams",
    label: "Exams & tiers",
    hint: "Enable the tiers you are preparing for, then pick the exam the workspace follows.",
    icon: "book" as IconName,
    keywords: ["tiers", "custom exam", "CGL", "syllabus"],
  },
  {
    id: "targets",
    label: "Targets",
    hint: "A percentile goal per exam, and a marks target per tier.",
    icon: "target" as IconName,
    keywords: ["percentile", "goal", "marks target"],
  },
  {
    id: "reminders",
    label: "Reminders",
    hint: "What the workspace shows while you are working in it.",
    icon: "bell" as IconName,
    keywords: ["notifications", "overdue", "nudges"],
  },
  {
    id: "appearance",
    label: "Appearance",
    hint: "Palette, color mode, surfaces and density.",
    icon: "sliders" as IconName,
    keywords: ["theme", "dark mode", "palette", "density"],
  },
  {
    id: "ai",
    label: "AI provider",
    hint: "Optional. The tracker stays fully usable without it.",
    icon: "ai" as IconName,
    keywords: ["api key", "model", "endpoint", "knowledge"],
  },
  {
    id: "connections",
    label: "Connections",
    hint: "Give an MCP client access to this account with a personal token.",
    icon: "key" as IconName,
    keywords: ["mcp", "token", "access token"],
  },
  {
    id: "security",
    label: "Sign-in & security",
    hint: "Password, two-factor, passkeys and signed-in devices.",
    icon: "lock" as IconName,
    keywords: ["password", "passkey", "2fa", "two-factor", "sessions", "devices"],
  },
  {
    id: "data",
    label: "Data & backup",
    hint: "Keep a copy of your study record, or bring one into this account.",
    icon: "folder" as IconName,
    keywords: ["export", "import", "csv", "json", "restore"],
  },
  {
    id: "about",
    label: "About & account",
    hint: "Your account, the active exam and how scoring works.",
    icon: "user" as IconName,
    keywords: ["profile", "account", "scoring", "marking"],
  },
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]["id"];

export const SETTINGS_SECTION_IDS = new Set<string>(SETTINGS_SECTIONS.map((s) => s.id));

/** The default section, and the one that leaves `?section=` out of the URL. */
export const DEFAULT_SETTINGS_SECTION: SettingsSection = "exams";

/** Narrow an untrusted query-string value. */
export function isSettingsSection(value: string | null | undefined): value is SettingsSection {
  return value != null && SETTINGS_SECTION_IDS.has(value);
}

/** A `?section=` value, or the default. Safe on the server. */
export function resolveSettingsSection(
  value: string | string[] | null | undefined,
): SettingsSection {
  const single = Array.isArray(value) ? value[0] : value;
  return isSettingsSection(single) ? single : DEFAULT_SETTINGS_SECTION;
}

/** The address of a section. The default one stays explicit so links say where they go. */
export function settingsHref(section: SettingsSection): `/settings?section=${SettingsSection}` {
  return `/settings?section=${section}`;
}
