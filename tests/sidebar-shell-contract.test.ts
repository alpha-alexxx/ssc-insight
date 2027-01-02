import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * Structural contract for the workspace shell.
 *
 * The panel is the hand-rolled `<aside>` + phone `Sheet` in
 * `src/features/workspace/client/app-shell.tsx`, composed by
 * `src/features/workspace/client/workspace-sidebar.tsx`. A Hairline `@hairline/sidebar` build
 * briefly replaced it and was reverted (its vendored file is gone for good
 * unless that becomes a deliberate product decision), so these assertions pin
 * what the restored shell must keep:
 *   · one composition — the same body in the desktop aside and the phone Sheet
 *   · the app header carries the two-crumb trail, with no strip beneath it
 *   · the trail yields before the search pill's cluster does, and never wraps
 *   · the active nav row is the liquid drop, not its own fill + ring
 *   · the phone nav Sheet mirrors the plain docked desktop sidebar
 *   · the fold round-trips through the one `sidebar_state` cookie, both the
 *     bare boolean and the newer "<collapsed>:<width>" the reverted build wrote
 */

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

/** Strip comments so prose describing a pattern cannot satisfy an assertion. */
function code(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
}

const shell = code(source("src/features/workspace/client/app-shell.tsx"));
const workspaceScroll = code(source("src/features/workspace/client/use-workspace-scroll.ts"));
const sidebar = code(source("src/features/workspace/client/workspace-sidebar.tsx"));
const history = code(source("src/features/ai/client/chat-history.tsx"));
const navigation = code(source("src/features/workspace-shell/navigation.ts"));
const chrome = code(source("src/app/(workspace)/_shell/workspace-chrome.tsx"));
const layout = code(source("src/app/(workspace)/layout.tsx"));
const palette = code(source("src/features/workspace/client/command-palette.tsx"));
const adapter = code(source("src/features/workspace/client/workspace-command-palette.tsx"));
const nav = code(source("src/components/ui/liquid-nav.tsx"));
const sheet = code(source("src/components/ui/sheet.tsx"));
const tabs = code(source("src/components/ui/liquid-tabs.tsx"));
const breadcrumb = code(source("src/components/ui/breadcrumb.tsx"));
const storageSidebar = code(source("src/app/(workspace)/storage/_storage/storage-sidebar.tsx"));
const notificationBell = code(source("src/components/notification-bell.tsx"));
const themeToggle = code(source("src/components/ui/theme-toggle.tsx"));
const iconFacade = code(source("src/components/ui/icon.tsx"));

/** Just `NavItem` — the footer's Settings/Trash pair is a different surface and keeps its own fill. */
const navItem = sidebar.slice(
  sidebar.indexOf("function NavItem("),
  sidebar.indexOf("export function SidebarUserMenu("),
);

test("the shell has one sidebar composition, not a vendored panel", () => {
  // The restored shell: a fixed desktop aside and a phone Sheet, both fed by
  // the same body. The Hairline vendor file must not come back by accident.
  assert.match(shell, /<aside\b/, "the desktop panel is the hand-rolled aside");
  assert.match(shell, /<Sheet\b/, "the phone panel is the header-opened Sheet");
  assert.equal(
    shell.match(/<WorkspaceSidebarBody\b/g)?.length,
    2,
    "both surfaces render the same sidebar body",
  );
  assert.match(shell, /className="size-11 lg:hidden"/, "the header owns the narrow trigger");
  assert.match(shell, /!focused && "lg:block"/, "the desktop panel appears from lg");
  assert.match(
    sidebar,
    /onClick=\{props\.onToggleSidebar\}[\s\S]{0,160}?aria-label="Collapse sidebar"/,
    "the expanded brand row owns the desktop fold",
  );
  assert.match(
    sidebar,
    /export function WorkspaceSidebarBody\(/,
    "the body is exported for the aside and the sheet",
  );
  assert.match(sidebar, /export function SidebarUserMenu\(/, "the account row lives with the nav");
  assert.doesNotMatch(
    shell,
    /SidebarTrigger|useSidebar|\bSidebarProvider\b/,
    "no vendored sidebar API",
  );
  assert.doesNotMatch(
    sidebar,
    /from "@\/components\/sidebar"/,
    "the body imports no vendored sidebar",
  );
  assert.equal(
    existsSync(new URL("../src/components/sidebar.tsx", import.meta.url)),
    false,
    "the vendored Hairline sidebar is deleted",
  );
  // The Hairline-only footer grammar went with it.
  assert.doesNotMatch(sidebar, /FooterUtilities|footerSlot/, "no Hairline footer slot");
});

test("the header splits into trigger · trail · pill cluster", () => {
  // The trail sits between the nav trigger and the pill's cluster and is allowed
  // to shrink below its intrinsic width (`flex-1 min-w-0`), so a long page name
  // ellipsizes in place instead of pushing the pill off the row. The controls
  // keep their size, and the pill's own `w-full` face still has the definite
  // width its palette wrapper needs.
  assert.match(
    shell,
    /<Breadcrumb items=\{crumbs\} className="min-w-0 flex-1" \/>/,
    "the trail must be able to shrink, or it shoves the pill out of the header",
  );
  assert.match(
    shell,
    /ml-auto flex shrink-0 items-center justify-end gap-1 sm:gap-2/,
    "the controls keep their intrinsic width — the trail gives way first",
  );
  // The pill fills its palette wrapper and keeps its label on phones.
  assert.match(
    adapter,
    /inline-flex h-9 w-full min-w-0 items-center/,
    "the pill must fill its wrapper on phones",
  );
  assert.match(adapter, /sm:w-auto sm:shrink-0/, "the pill must not grow from sm");
  assert.match(
    palette,
    /inline-flex min-w-0 max-w-full flex-1 sm:flex-none/,
    "the palette wrapper must fill on phones",
  );
});

test("the trail never wraps to a second line", () => {
  // The regression this pins: `container-type: inline-size` gives the nav
  // inline-size containment, so as a flex item it shrank to 0px and the
  // wrapping <ol> stacked one crumb per line (a 56px header row). One row,
  // always — a tight header truncates a label instead of growing taller.
  assert.match(breadcrumb, /flex-nowrap items-center/, "the crumb list is one row");
  assert.doesNotMatch(
    breadcrumb,
    /flex-wrap items-center/,
    "the crumb list must never wrap crumbs onto a second line",
  );
  // Truncation is only reachable if every level allows shrinking.
  assert.match(breadcrumb, /\binline-flex min-w-0 items-center gap-1\b/, "a crumb can shrink");
  assert.match(breadcrumb, /flex min-w-0 items-center/, "a crumb's li can shrink");
});

test("the pill keeps its label on phones and hides only the keyboard hint", () => {
  // Both faces — the header trigger and the palette's folded face — agree.
  for (const [name, component] of [
    ["trigger", adapter],
    ["folded face", palette],
  ] as const) {
    assert.match(
      component,
      /min-w-0 flex-1 truncate[^"]*sm:flex-none/,
      `${name}: the label must survive on phones`,
    );
    assert.match(
      component,
      /hidden items-center gap-0\.5 sm:flex/,
      `${name}: the shortcut hint must wait for a keyboard`,
    );
    assert.doesNotMatch(
      component,
      /hidden pr-6 sm:inline/,
      `${name}: the label may not be hidden below sm`,
    );
  }
});

test("the compact sidebar keeps touch targets usable on mobile", () => {
  assert.match(
    shell,
    /sidebarExpanded\s*\?\s*"w-\[var\(--sidebar-width-expanded\)\]"\s*:\s*"w-\[var\(--sidebar-width-collapsed\)\]"/,
  );
  assert.match(shell, /lg:pl-\[var\(--sidebar-width-expanded\)\]/);
  assert.match(shell, /width="16rem"/);
  assert.match(shell, /\bflush\b/);
  assert.match(
    navItem,
    /isMobile\s*\?\s*SIDEBAR_NAVIGATION\.mobileRowHeight[\s\S]{0,180}?SIDEBAR_NAVIGATION\.mobileTouchTarget/,
  );
});

test("the active nav row defers its fill to the liquid drop", () => {
  assert.match(
    sidebar,
    /import \{ LiquidNav \} from "@\/components\/ui\/liquid-nav"/,
    "the sidebar must render the liquid nav",
  );
  assert.match(sidebar, /<LiquidNav\b/, "the nav must be wrapped in LiquidNav");
  assert.match(sidebar, /<LiquidNav\s+active=\{activeRow\}/, "the drop follows the active row");
  assert.match(
    sidebar,
    /<LiquidNav[\s\S]{0,160}?color="color-mix\(in oklch, var\(--primary\) 13%, var\(--sidebar\)\)"/,
    "the active drop uses the palette-aware primary surface",
  );
  assert.match(
    sidebar,
    /const activeRow\s*=\s*inJournal && journalOpen\s*\?\s*"journal-" \+ \(props.journalNavigation\?\.selection\.view \?\? "overview"\)\s*:\s*view;/,
    "only expanded Journal links override the active view",
  );
  assert.match(
    source("src/features/workspace/client/journal-navigation.tsx"),
    /data-liquid-nav=\{expanded \? "journal-" \+ view : undefined\}/,
    "the child row uses the same key as the indicator",
  );
  assert.match(
    navItem,
    /data-liquid-nav=\{item\.view\}/,
    "every row must be measurable by the drop",
  );
  // The row's own active treatment is colour only; a fill or ring here would
  // fight the drop that is already behind it.
  assert.doesNotMatch(
    navItem,
    /bg-accent font-semibold/,
    "the active row must not paint its own fill",
  );
  assert.doesNotMatch(
    navItem,
    /ring-1 ring-sidebar-border/,
    "the active row must not paint its own ring",
  );
  assert.doesNotMatch(navItem, /rounded-r-full bg-primary/, "the old left accent bar must be gone");
  assert.match(
    navItem,
    /active\s*\?\s*"font-semibold text-primary"/,
    "the active row takes the drop's primary foreground",
  );
});

test("primary destinations, live counts and lower utilities follow the new hierarchy", () => {
  assert.match(
    sidebar,
    /export const PRIMARY_ITEMS = \[[\s\S]*view: "dashboard"[\s\S]*AI_COACH_ITEM/,
  );
  assert.match(sidebar, /data-sidebar-primary-row/);
  assert.match(sidebar, /data-sidebar-primary-destination=\{item\.view\}/);
  assert.match(sidebar, /expanded \? "grid-cols-2"/);
  assert.match(
    sidebar,
    /\[animation:spin_3\.2s_linear_infinite\][\s\S]{0,120}?motion-reduce:animate-none/,
    "the active coach border spins slowly and stops under reduced motion",
  );
  assert.match(sidebar, /motion-reduce:animate-none/);
  assert.match(sidebar, /<AddMockRow\s+active=\{view === "add"\}/);
  assert.match(sidebar, /function AddMockRow[\s\S]*?Log a mock/);
  assert.match(sidebar, /summary\.data\.attempts/);
  assert.match(sidebar, /summary\.data\.openTasks/);
  assert.match(sidebar, /summary\.data\.overdueTasks/);
  assert.match(sidebar, /summary\.data\.schedules/);
  assert.match(sidebar, /data\.plan\.completionPct/);
  assert.doesNotMatch(sidebar, /StudyScopeBlock|Study scope/);
  assert.doesNotMatch(sidebar, /\{completedAssignments\} of \{totalAssignments\}/);
  assert.match(sidebar, /"Notifications"/);
  assert.match(sidebar, /label: "Shortcuts"/);
  assert.match(sidebar, /label: "Settings"/);
  assert.match(sidebar, /<NumberRoll/);
  assert.match(code(source("src/components/ui/dropdown-menu.tsx")), /<Progress/);
  assert.match(shell, /useQuery\(workspaceSummaryQueryOptions\)/);
  assert.doesNotMatch(sidebar, /Documentation|Support/, "utility rows use real destinations only");
});

test("sidebar navigation uses shared grid tracks in expanded and collapsed states", () => {
  const rowLayout = source("src/features/workspace/client/sidebar-navigation-layout.ts");
  const journal = code(source("src/features/workspace/client/journal-navigation.tsx"));

  assert.match(rowLayout, /desktopRowHeight: "h-8"/);
  assert.match(rowLayout, /mobileRowHeight: "h-8"/);
  assert.match(rowLayout, /collapsedControl: "grid size-8 place-items-center p-0"/);
  assert.match(rowLayout, /before:h-11/, "mobile activation reaches 44px");
  assert.match(rowLayout, /railSlot: "grid w-full place-items-center"/);
  assert.match(rowLayout, /railCell: "grid size-8 place-items-center"/);
  assert.match(rowLayout, /iconSlot: "grid size-3\.5 shrink-0 place-items-center"/);
  assert.match(
    rowLayout,
    /expandedRow:[^]*grid-cols-\[0\.875rem_minmax\(0,1fr\)_auto\][^]*gap-x-2 px-2/,
  );
  assert.match(
    rowLayout,
    /expandedRowBorderInset: "pl-\[calc\(0\.5rem_-_1px\)\] pr-\[calc\(0\.5rem_-_1px\)\]"/,
  );
  assert.match(
    rowLayout,
    /expandedNestedRow:[^]*grid-cols-\[0\.875rem_minmax\(0,1fr\)\][^]*gap-x-2 px-related/,
  );
  assert.match(
    rowLayout,
    /primaryContents: "inline-flex min-w-0 items-center justify-center gap-2"/,
  );
  assert.equal(
    existsSync(
      new URL(
        "../src/features/workspace/client/sidebar-navigation-layout.module.css",
        import.meta.url,
      ),
    ),
    false,
    "sidebar geometry stays in Tailwind utility strings",
  );

  for (const component of [sidebar, journal]) {
    assert.match(component, /SIDEBAR_NAVIGATION\.desktopRowHeight/);
    assert.match(component, /SIDEBAR_NAVIGATION\.mobileRowHeight/);
    assert.match(component, /SIDEBAR_NAVIGATION\.mobileTouchTarget/);
    assert.match(component, /SIDEBAR_NAVIGATION\.iconSlot/);
  }
  assert.match(sidebar, /function SidebarRailControl[^]*SIDEBAR_NAVIGATION\.railCell/);
  assert.match(sidebar, /function NavItem[^]*expanded && SIDEBAR_NAVIGATION\.expandedRow/);
  assert.match(sidebar, /function AddMockRow[^]*SIDEBAR_NAVIGATION\.expandedRowBorderInset/);
  assert.match(sidebar, /SIDEBAR_NAVIGATION\.primaryContents/);
  assert.match(journal, /SIDEBAR_NAVIGATION\.expandedNestedRow/);
  assert.match(journal, /SIDEBAR_NAVIGATION\.railCell/);
  assert.match(journal, /SIDEBAR_NAVIGATION\.expandedRow/);
});

test("universal and route-owned sidebar menus transition by hierarchy", () => {
  assert.match(sidebar, /data-sidebar-menu=\{menuKey\}/);
  assert.match(sidebar, /data-sidebar-motion=/);
  assert.match(sidebar, /previousMenu === "universal" && menuKey !== "universal"/);
  assert.match(sidebar, /previousMenu !== "universal" && menuKey === "universal"/);
  assert.match(sidebar, /x: direction > 0 \? -18 : 18/);
  assert.match(sidebar, /duration: reduced \? 0 : 0\.22/);
  assert.match(sidebar, /<ScrollArea\s+key=\{menuKey\}/, "each menu starts at the top");
  assert.match(
    sidebar,
    /viewportClassName="overscroll-y-contain"/,
    "the sidebar viewport can shrink inside its bounded shell",
  );
  assert.doesNotMatch(
    history,
    /className="flex min-h-0 flex-col gap-2 px-1\.5\.flex-none"/,
    "history participates in the parent flex height",
  );
  assert.match(
    sidebar,
    /contextualPanel\?\.view \?\? "universal"/,
    "content updates keep the panel key",
  );
});

test("workspace controls use the shared animated icons and round notification trigger", () => {
  assert.match(
    notificationBell,
    /rounded-full text-foreground shadow-\[inset_0_0_0_1px_var\(--border\)\]/,
  );
  assert.match(
    notificationBell,
    /<Icon name="bellRing" size=\{18\} animationKey=\{ringVersion\} \/>/,
  );
  assert.match(notificationBell, /total > previous\.current \|\| lastRing\.current !== ringKey/);
  assert.match(
    themeToggle,
    /<Icon name=\{dark \? "moon" : "sun"\} size=\{18\} animated=\{!motion\} \/>/,
  );
  assert.match(
    themeToggle,
    /name=\{o\.value === "system" \? "system" : o\.value === "dark" \? "moon" : "sun"\}[\s\S]{0,120}?size=\{16\}[\s\S]{0,80}?animated=\{!motion\}/,
  );
  assert.match(iconFacade, /animationKey\?: string \| number/);
  assert.match(iconFacade, /previousAnimationKey\.current === animationKey/);
});

test("the summary-first footer owns one trigger and one complete overview", () => {
  assert.match(sidebar, /data-sidebar-summary-trigger/);
  assert.match(sidebar, /const menuSummary: DropdownMenuSummary/);
  assert.match(sidebar, /\s+summary=\{menuSummary\}/);
  assert.match(sidebar, /Study summary unavailable/);
  assert.doesNotMatch(sidebar, /StudyPlanCard|data-sidebar-usage-card/);
  assert.doesNotMatch(sidebar, /data-sidebar-usage-slot="storage"/);
  assert.doesNotMatch(storageSidebar, /<Progress|formatBytes\(usedBytes\)|meter/);
  assert.doesNotMatch(sidebar, /meter:\s*\(node/);
  const dropdown = code(source("src/components/ui/dropdown-menu.tsx"));
  assert.match(dropdown, /function DropdownMenuSummaryView/);
  assert.match(dropdown, /data-dropdown-summary/);
  assert.match(dropdown, /summary \? <DropdownMenuSummaryView summary=\{summary\} \/> : null/);
});

test("Storage is a keyboard action that opens the shared usage dialog", () => {
  assert.match(sidebar, /id: "storage"[\s\S]*?onSelect:[\s\S]*?setStorageOpen\(true\)/);
  assert.match(sidebar, /<StorageUsageDialog open=\{storageOpen\}/);
  const menu = code(source("src/components/ui/menu-list.tsx"));
  assert.match(menu, /description\?: React\.ReactNode/);
  assert.match(menu, /progress\?: \{/);
  assert.match(menu, /<Progress[\s\S]*?row\.progress\.value/);
  const dialog = code(source("src/features/storage/client/storage-usage-dialog.tsx"));
  assert.match(dialog, /librarySummaryQuery\(\)/);
  assert.match(dialog, /\/api\/trash\/purge/);
  assert.match(dialog, /invalidateWorkspaceSummary\(queryClient\)/);
  assert.match(
    code(source("src/app/(workspace)/storage/_storage/storage-view.tsx")),
    /<StorageUsageDialog open=\{manage\}[\s\S]*?library=\{library\}/,
  );
});

test("Custom schedules is a demoted child row of Study calendar", () => {
  // The two planner surfaces must not read as siblings: "Custom schedules"
  // (the user's own imported/written plans) renders beneath "Study calendar"
  // as a compact, indented text row, never as another full-height icon row.
  assert.match(
    navigation,
    /view: "plans",\s*\n\s*label: "Custom schedules",\s*\n\s*href: VIEW_HREF\.plans,\s*\n\s*subtle: true,/,
    "the plans entry opts into the subtle row",
  );
  assert.match(
    sidebar,
    /expanded && item\.subtle \?[\s\S]{0,120}aria-hidden="true" className=\{SIDEBAR_NAVIGATION\.iconSlot\}/,
    "an empty leading slot keeps the subtle label on the navigation text track",
  );
  assert.match(
    sidebar,
    /\) : \([\s\S]{0,400}<PlainIcon name=\{VIEW_META\[item\.view\]\.icon\}/,
    "the subtle row drops its icon only while expanded",
  );
  // The folded rail is icon-only, so the demotion must not hide the link.
  assert.match(
    navItem,
    /if \(expanded\) return link;/,
    "the folded rail still renders the row as an icon button",
  );
});

test("the drop is decoration: hidden from AT and never in front of the rows", () => {
  assert.match(nav, /<svg\s+aria-hidden="true"/s, "the drop layer is decorative");
  assert.match(nav, /pointer-events-none absolute inset-0 z-0/, "the drop sits behind");
  assert.match(nav, /relative z-10/, "the rows sit above the drop");
  assert.match(
    navItem,
    /aria-current=\{active \? "page" : undefined\}/,
    "the row keeps its own link semantics",
  );
});

test("the drop is placed, not slid, whenever it could be lying", () => {
  // First mount, a resize, a webfont arriving, or a highlight that appears
  // after having been hidden.
  assert.match(nav, /if \(instant \|\| motion\.current\.hidden\)/, "must place instead of gliding");
  assert.match(nav, /new ResizeObserver/, "must re-measure when the list reflows");
  assert.match(nav, /document\.fonts\?\.ready/, "must re-measure when the font lands");
  assert.match(nav, /aim\(active, reduced\)/, "must honour reduced motion");
});

test("a tabs selection that matches no tab clears the drop instead of lingering", () => {
  // Settings still uses LiquidTabs. The Hairline footer that found this bug is
  // gone, but the primitive's fix is a general one and must stay.
  assert.doesNotMatch(
    tabs,
    /if \(!s \|\| !mark\) return;/,
    "a missing mark must clear, not return",
  );
  assert.match(tabs, /if \(!mark\) \{/, "the no-selection branch exists");
  assert.match(tabs, /pathRef\.current\?\.setAttribute\("d", ""\)/, "it clears the path");
  assert.match(tabs, /if \(instant \|\| m\.cleared\)/, "coming back places, it does not glide");
});

test("the phone nav sheet mirrors the docked desktop sidebar", () => {
  assert.match(
    shell,
    /<Sheet[\s\S]*?side="left"[\s\S]*?width="16rem"[\s\S]*?\bflush\b/,
    "the nav sheet sits flush against the edge",
  );
  assert.match(sheet, /flush\?: boolean;/, "Sheet must expose flush");
  assert.match(sheet, /width\?: number \| string;/, "Sheet accepts a responsive CSS width");
  assert.match(sheet, /edgeInset\?: number;/, "Sheet accepts a token-grid edge inset");
  assert.match(sheet, /padding: flush \? 0 : edgeInset/, "edgeInset becomes real frame padding");
  assert.match(
    shell,
    /className="bg-sidebar text-sidebar-foreground shadow-none"/,
    "the nav sheet paints the sidebar surface without elevation",
  );
  assert.match(
    sidebar,
    /data-sidebar-body=\{variant\}[\s\S]{0,260}?bg-sidebar text-sidebar-foreground select-none/,
    "the shared body paints a plain sidebar surface",
  );
  assert.doesNotMatch(
    sidebar,
    /data-sidebar-body=\{variant\}[\s\S]{0,260}?rounded-\[var\(--radius-panel\)\]/,
    "the shared body is not a floating rounded panel",
  );
  assert.doesNotMatch(
    sidebar,
    /data-sidebar-body=\{variant\}[\s\S]{0,260}?shadow-\[var\(--elev-pop\)\]/,
    "the shared body carries no elevation",
  );
  assert.match(
    sidebar,
    /variant === "desktop" && "border-r border-sidebar-border"/,
    "only the desktop sidebar draws its inner divider",
  );
});

test("ordinary routes share one plain workspace and one active scroller", () => {
  assert.match(
    shell,
    /const frameVisible = !immersive && !focused/,
    "Journal and Storage retain their dedicated unframed canvases",
  );
  assert.match(
    shell,
    /fixed inset-y-0 left-0 z-30 hidden shrink-0/,
    "the desktop sidebar docks flush to the viewport edge",
  );
  assert.match(
    shell,
    /lg:pl-\[var\(--sidebar-width-expanded\)\]/,
    "the workspace starts at the sidebar edge with no outer inset",
  );
  assert.match(
    shell,
    /contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col lg:overflow-clip/,
    "the desktop workspace is a plain flex column, not a rounded frame",
  );
  assert.doesNotMatch(
    shell,
    /lg:rounded-\[var\(--radius-panel\)\]|lg:p-3/,
    "the workspace carries no panel radius or outer inset",
  );
  assert.match(
    shell,
    /data-workspace-scroll=\{frameVisible \? "responsive" : undefined\}/,
    "ordinary framed routes identify the responsive workspace scroller",
  );
  assert.match(
    shell,
    /lg:min-h-0 lg:overflow-x-clip lg:overflow-y-auto lg:overscroll-y-contain/,
    "the desktop scrolls the content area below the fixed header",
  );

  const header = shell.slice(shell.indexOf("export function AppHeader("));
  assert.match(
    header,
    /sticky inset-x-0 top-0[\s\S]*border-b border-border bg-background[\s\S]*framed[\s\S]*lg:static[\s\S]*lg:px-4/,
    "compact and desktop headers share one plain bottom-ruled band",
  );
  assert.match(
    workspaceScroll,
    /`\$\{Date\.now\(\)\.toString\(36\)\}-\$\{Math\.random\(\)\.toString\(36\)\.slice\(2\)\}`/,
    "history entries receive a tab-local key when the Navigation API is unavailable",
  );
  assert.match(
    workspaceScroll,
    /window\.addEventListener\("popstate", onPopState\)/,
    "history traversal restores the active workspace scroller",
  );
  assert.match(
    workspaceScroll,
    /const WORKSPACE_FRAME_QUERY = "\(min-width: 64rem\)"/,
    "the same desktop breakpoint selects the workspace as the active scroller",
  );
  assert.match(
    workspaceScroll,
    /window\.sessionStorage\.setItem\(STORAGE_KEY/,
    "reload keeps scroll positions with their history entries",
  );
});

test("the sheet's floating close button clears the wordmark", () => {
  assert.match(
    sidebar,
    /expanded && variant === "mobile" && "pr-11"/,
    "the mobile brand row must keep clear of the sheet's close button",
  );
});

test("the fold round-trips through the one sidebar_state cookie", () => {
  // The shell writes the bare boolean it has always written…
  assert.match(shell, /const SIDEBAR_COOKIE = "sidebar_state"/, "the cookie name is unchanged");
  assert.match(shell, /SIDEBAR_COOKIE\}=\$\{next\}/, "app-shell writes sidebar_state=<open>");
  assert.doesNotMatch(shell, /collapsed\}:\$\{/, "the <collapsed>:<width> format is gone");
  // …and the layout reads both it and the format the reverted build left behind.
  assert.match(layout, /get\("sidebar_state"\)/, "the layout reads the cookie");
  assert.match(layout, /raw\.includes\(":"\)/, "the newer format is detected, not assumed");
  assert.match(
    layout,
    /raw\.split\(":"\)\[0\] !== "true"/,
    "with a colon the first segment is collapsed",
  );
  assert.match(layout, /raw !== "false"/, "a bare value records whether the panel is open");
  assert.match(layout, /defaultSidebarOpen=/, "the fold is passed to the chrome");
  assert.match(chrome, /defaultSidebarOpen = true/, "chrome owns the default fold");
  assert.match(
    chrome,
    /defaultSidebarOpen=\{defaultSidebarOpen\}/,
    "chrome forwards it to the shell",
  );
  // The fold is owned by AppFrame state, seeded from the server-read cookie, so
  // the first paint already matches the user's choice; no second source of truth.
  assert.match(
    shell,
    /useState\(defaultSidebarOpen\)/,
    "the fold starts from the server-rendered default",
  );
  assert.match(
    shell,
    /SIDEBAR_COOKIE\}=\$\{expanded\}/,
    "the mount effect mirrors the resolved fold",
  );
  // The reverted props must not survive anywhere.
  for (const [name, text] of [
    ["app-shell", shell],
    ["chrome", chrome],
    ["layout", layout],
  ] as const) {
    assert.doesNotMatch(
      text,
      /defaultSidebarCollapsed|defaultSidebarWidth/,
      `${name}: Hairline props are gone`,
    );
  }
});

test("the chrome keeps the shell's route callbacks wired", () => {
  for (const prop of ["onRouteIntent", "onAddMock", "onOpenSearch", "onShowHelp"]) {
    assert.match(chrome, new RegExp(`${prop}=`), `chrome must pass ${prop} to AppFrame`);
  }
  assert.match(shell, /onAddMock: \(\) => void;/, "the shell owns the Log-a-mock action");
  assert.doesNotMatch(
    shell,
    /onOpenSettings|onOpenTrash/,
    "Settings/Trash route through the shell's own go()",
  );
  assert.match(
    sidebar,
    /onGoTo: \(next: "settings"\) => void;/,
    "Trash joined the System group; the footer routes Settings only",
  );
});

test("the app header carries the universal two-crumb trail", () => {
  // The trail moved out of its own band and into the header row, so there is
  // exactly one where-you-are surface and no strip between chrome and <main>.
  const header = shell.slice(shell.indexOf("export function AppHeader("));
  assert.match(header, /<Breadcrumb\b/, "the header renders the trail");
  assert.match(header, /items=\{crumbs\}/, "the header draws the shell's trail");
  assert.ok(
    header.indexOf("<Breadcrumb") > header.indexOf('aria-label="Open navigation"') &&
      header.indexOf("<Breadcrumb") < header.indexOf("ml-auto flex"),
    "the trail sits between the nav trigger and the controls",
  );
  assert.doesNotMatch(
    shell,
    /aria-label="Breadcrumb"/,
    "no second breadcrumb landmark in the shell",
  );
  assert.doesNotMatch(shell, /px-3 pt-3 sm:px-5/, "the separate where-you-are strip is gone");
  assert.match(
    shell,
    /\{ label: "Workspace", href: VIEW_HREF\.dashboard, hideOnPhone: true \}/,
    "the root crumb links to the dashboard and folds away on phones",
  );
  assert.match(
    shell,
    /\{ label: VIEW_META\[view\]\.label \}/,
    "the last crumb is the page name, not a link",
  );
  assert.doesNotMatch(shell, /view !== "ask"/, "every view gets the trail — /ask included");
  assert.doesNotMatch(shell, /navGroupForView/, "the group crumb retired with the two-crumb trail");
});

test("signing out clears the tab-lifetime query cache before navigating away (SR-1)", () => {
  const menu = sidebar.slice(sidebar.indexOf("export function SidebarUserMenu("));
  const cleanup = menu.indexOf(
    'new CustomEvent("ssc:session-ended", { detail: { deliberate: true } })',
  );
  const navigate = menu.indexOf('router.replace("/")');
  assert.ok(cleanup >= 0, "sign-out must announce the ended session");
  assert.ok(navigate >= 0, "sign-out must still replace the route with the landing page");
  assert.ok(
    cleanup < navigate,
    "the session-ended event must fire after signOut and before router.replace",
  );
  assert.ok(
    menu.indexOf("authClient.signOut()") < cleanup,
    "the event fires only after the server confirmed sign-out",
  );
});

test("deliberate sign-out skips the session-ended redirect while passive expiry still routes to sign-in (SR-1)", () => {
  const guard = code(source("src/features/workspace/client/private-workspace.tsx"));
  // A deliberate sign-out (sidebar) is marked in the CustomEvent detail; the
  // guard records it and returns without replacing the route, so the sidebar's
  // own `router.replace("/")` lands on the landing page.
  assert.match(
    guard,
    /if \(event instanceof CustomEvent && event\.detail\?\.deliberate === true\) \{[\s\S]*?deliberateSignOut\.current = true;[\s\S]*?return;/,
  );
  // In-flight check() results must not override a deliberate sign-out.
  assert.match(guard, /if \(deliberateSignOut\.current\) return;\s*if \(result\.error\)/);
  // Passive session loss still clears the cache and routes to the error page.
  assert.match(
    guard,
    /if \(!result\.data\?\.user\) \{[\s\S]*?window\.dispatchEvent\(new Event\("ssc:session-ended"\)\);/,
  );
  assert.match(
    guard,
    /if \(!sessionUserId\) \{\s*if \(!deliberateSignOut\.current\) \{[\s\S]*?window\.dispatchEvent\(new Event\("ssc:session-ended"\)\);/,
  );
  // A live session bound to another account derives the guard directly
  // instead of calling setState from the effect body.
  assert.match(
    guard,
    /const sessionUserChanged = !isPending && !error && !!sessionUserId && sessionUserId !== userId;/,
  );
  assert.match(guard, /if \(blocked \|\| error \|\| sessionUserChanged\) \{/);
  assert.match(guard, /router\.replace\("\/sign-in\?error=session"\)/);
});

test("the breadcrumb speaks the Hyperblur grammar in house tokens", () => {
  assert.match(breadcrumb, /aria-current="page"/, "the last crumb is the page");
  assert.match(breadcrumb, /brc-label/, "labels truncate through the width var");
  assert.match(breadcrumb, /brc-link/, "links carry the hover underline sweep");
  assert.match(
    breadcrumb,
    /<PlainIcon name="chevronRight" size=\{12\} className="size-3" \/>/,
    "the separator is the shared animated chevron",
  );
  assert.match(
    breadcrumb,
    /@container \(max-width: 359px\)/,
    "labels shrink under a 359px container",
  );
  // The header hands the trail a hideOnPhone crumb: the li (link AND chevron
  // together) drops below sm through a variant, never a JS viewport read, so
  // the first paint is already right.
  assert.match(breadcrumb, /hideOnPhone\?: boolean/, "a crumb can opt out below sm");
  assert.match(
    breadcrumb,
    /item\.hideOnPhone \? " max-sm:hidden" : ""/,
    "the opt-out is the max-sm variant on the li",
  );
  assert.doesNotMatch(breadcrumb, /useIsMobile/, "the fold is CSS, not a viewport hook");
  assert.doesNotMatch(breadcrumb, /#[0-9a-fA-F]{3,8}\b/, "no hardcoded hexes — tokens only");
});
