/**
 * Route-side name for the settings section registry. The list itself lives in
 * the workspace shell so the command palette and the scope prompt can link to a
 * section without importing from a route.
 */
export {
  DEFAULT_SETTINGS_SECTION,
  SETTINGS_SECTIONS,
  SETTINGS_SECTION_IDS,
  isSettingsSection,
  resolveSettingsSection,
  settingsHref,
  type SettingsSection,
} from "@/features/workspace-shell/settings-sections";
