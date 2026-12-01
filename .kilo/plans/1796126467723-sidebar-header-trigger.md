# Plan: Move sidebar collapse trigger to app header

## Goal
Remove the sidebar collapse/expand toggle from the sidebar brand row (logo area) and expose it only in the top app header, for both mobile (open nav sheet) and desktop (fold/unfold rail).

## Changes

### `src/components/workspace-sidebar.tsx`
- Remove the `onToggleSidebar` button block from the brand header row.
- Keep `onToggleSidebar` prop optional in `WorkspaceSidebarProps` (harmless) or remove; to minimize churn keep prop but no render. Prefer removing prop usages. Desktop aside still passes it; harmless. Actually remove prop entirely and stop passing from app-shell to avoid dead code. But mobile body doesn't pass it. Simpler: leave prop, remove render. Tests don't reference onToggleSidebar in sidebar. Fine.

### `src/components/app-shell.tsx`
- Pass `toggleExpanded` to `AppHeader` as `onToggleSidebar`.
- In `AppHeader`, accept `onToggleSidebar?: () => void`.
- Render the PanelLeft button always (not only `isMobile`): if mobile call `onOpenMobileNav`, else call `onToggleSidebar`.

## Validation
- `npm run typecheck`, `npm run lint`, `npm test` (sidebar-shell-contract).
- Check no references to sidebar brand toggle remain.

## Risks
- Desktop users previously had toggle in sidebar; now only header. Ensure header button visible on desktop. Header currently has search pill and theme toggle; add button left of search on desktop.
- Mobile behavior unchanged (opens sheet).
