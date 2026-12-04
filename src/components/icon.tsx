"use client";
// Unified icon system for the Hairline rebuild — ANIMATED BY DEFAULT.
//
// One semantic vocabulary over @animateicons/react animated icons. Every
// name in `IconName` resolves to a component imported from the package's
// `huge` or `lucide` barrel (installed via `npm install @animateicons/react`)
// and animates on hover and on tap. Huge is the house set; lucide fills only
// the meanings Huge's curated catalog does not carry. Names with no adequate
// animated match in either library fall back to the STATIC Hugeicons glyph of
// the same meaning — that is the only exception, and each one is listed in
// `STATIC_FALLBACKS` below with its reason.
//
// Why every consumer animates for free:
//   `Icon` is the single importer of the animated modules, so webpack keeps
//   them in one shared chunk. The package renders an inline-flex wrapper
//   around the svg, so flex/grid layouts and caller `className` are
//   untouched; the wrapper carries the `animated-icon` class that lets
//   `strokeWidth` reach the svg through a CSS custom property.
//
// Triggers are the icon's OWN hit box, not the row's — unless the row opts
// in through `useIconDrive()` (`icon-drive.tsx`): a Button, sidebar row or
// palette row spreads the drive triggers on its own element and every `Icon`
// inside registers with it, so hovering anywhere in the row plays the glyph.
// That mirrors the old Animate UI parent context without its package.
//
// Reduced motion needs no work from us: the package no-ops
// `startAnimation()` under `prefers-reduced-motion`, and the CSS spinner
// below is `motion-reduce:animate-none`.
//
// Sizes from one scale: 14 micro · 16 inline (default) · 20 control ·
// 24 feature. No ad-hoc values.
// Tones map to the palette tokens.
//
// Inventory: every slug verified against the installed @animateicons/react
// dist (never guessed). Mapping policy: same-meaning huge glyph first
// (nearest silhouette to the old Animate UI Hugeicons glyph), lucide when
// huge does not carry the meaning, static only as a last resort.
// HUGE (from the `@animateicons/react/huge` barrel):
//   activity add-0-1 arrow-down-0-2 arrow-left-0-2 arrow-right-0-2
//   arrow-up-0-2 attachment-0-1 bell-ring bookmark bot calendar-0-1
//   calendar-check-0-1 calendar-add-0-1 cancel-0-1 cancel-circle chart-line
//   check chevron-down chevron-left chevron-right clock-0-1 compass-0-1
//   copy-01→copy delete-0-2 download eye eye-off file-0-1 file-check
//   filter finger-print fire flash flag-0-1 globe-0-2 hourglass
//   information-circle key-0-1 layers-0-1 layout-dashboard loading-0-2
//   lock-keyhole logout-0-1 mail-0-1 menu-0-1 mic-0-1 minus-sign moon-0-1
//   more-horizontal more-vertical panel-left pause edit-0-2 play
//   refresh-0-1 rocket-0-1 save search settings-0-2 share-0-1 shield-check
//   sliders-horizontal sparkles stop sun-0-1 target-0-1 terminal
//   thumbs-down thumbs-up trophy undo upload-0-1 wifi-off-0-1 image-0-1
//   calculator book-0-1 corner-down-left kanban
// LUCIDE (from the `@animateicons/react/lucide` barrel, huge lacks the meaning):
//   brain chart-column chart-bar-increasing circle-check-big
//   circle-question-mark clipboard clipboard-check clipboard-list cloud
//   file-code file-text folder-open gauge list message-square-plus
//   message-square-text notebook-pen pin pin-off plus rotate-ccw
//   send-horizontal square-arrow-out-down-right square-arrow-out-up-right
//   trending-down trending-up triangle-alert user-round wand-sparkles
//   calendar-clock wrap-text chevrons-up-down
// STATIC ONLY (no animated match anywhere):
//   ban, circleSlash — plus the deliberate AI Canvas statics
//   `compare` (GitCompare) and `storage` (Database).

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import type { IconHandle } from "@animateicons/react";
import { BanIcon, CircleSlashIcon, Activity01Icon } from "@hugeicons/core-free-icons";

import { IconDriveContext } from "@/components/icon-drive";
import type { IconProps as AICanvasIconProps } from "@/components/icons/IconBase";
import { Database } from "@/components/icons/database";
import { GitCompare } from "@/components/icons/git-compare";

// Huge — the house set. Imported from the package barrel, not per file: the
// facade owns every animated glyph, so per-file splitting would buy nothing,
// and the `./huge/*` subpaths expose no `require` condition (barrel does).
import {
  ActivityIcon,
  Add01Icon,
  ArrowDown02Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  ArrowUp02Icon,
  Attachment01Icon,
  BellRingIcon,
  Book01Icon,
  BookmarkIcon,
  BotIcon,
  CalculatorIcon,
  Calendar01Icon,
  CalendarAdd01Icon,
  CalendarCheck01Icon,
  Cancel01Icon,
  CancelCircleIcon,
  ChartLineIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Clock01Icon,
  Compass01Icon,
  CopyIcon,
  CornerDownLeftIcon,
  Delete02Icon,
  DownloadIcon,
  Edit02Icon,
  EyeIcon,
  EyeOffIcon,
  File01Icon,
  FileCheckIcon,
  FilterIcon,
  FingerPrintIcon,
  FireIcon,
  Flag01Icon,
  FlashIcon,
  Globe02Icon,
  HourglassIcon,
  Image01Icon,
  InformationCircleIcon,
  KanbanIcon,
  Key01Icon,
  Layers01Icon,
  LayoutDashboardIcon,
  Loading02Icon,
  LockKeyholeIcon,
  Logout01Icon,
  Mail01Icon,
  Menu01Icon,
  Mic01Icon,
  MinusSignIcon,
  Moon01Icon,
  MoreHorizontalIcon,
  MoreVerticalIcon,
  PanelLeftIcon,
  PauseIcon,
  PlayIcon,
  Refresh01Icon,
  Rocket01Icon,
  SaveIcon,
  SearchIcon,
  Settings02Icon,
  Share01Icon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  StarIcon,
  StopIcon,
  Sun01Icon,
  Target01Icon,
  TerminalIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Timer01Icon,
  TrophyIcon,
  UndoIcon,
  Upload01Icon,
  WifiOff01Icon,
} from "@animateicons/react/huge";

// Lucide — meanings Huge's catalog does not carry.
import {
  BatteryMediumIcon,
  BrainIcon,
  CalendarClockIcon,
  ChartBarIncreasingIcon,
  ChartColumnIcon,
  CircleCheckBigIcon,
  CircleQuestionMarkIcon,
  ClipboardCheckIcon,
  ClipboardIcon,
  ClipboardListIcon,
  CloudIcon,
  FileCodeIcon,
  FileTextIcon,
  FolderOpenIcon,
  GaugeIcon,
  ListIcon,
  MessageSquarePlusIcon,
  MessageSquareTextIcon,
  NotebookPenIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  RotateCcwIcon,
  SendHorizontalIcon,
  SquareArrowOutDownRightIcon,
  SquareArrowOutUpRightIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UserRoundIcon,
  WandSparklesIcon,
  WrapTextIcon,
} from "@animateicons/react/lucide";

export type IconName =
  // navigation & views
  | "dashboard"
  | "coach"
  | "history"
  | "compare"
  | "settings"
  | "help"
  | "menu"
  | "panelLeft"
  // themes
  | "sun"
  | "moon"
  // actions
  | "add"
  | "plus"
  | "check"
  | "close"
  | "search"
  | "save"
  | "refresh"
  | "more"
  | "moreVertical"
  | "paste"
  | "sparkles"
  | "logout"
  | "copy"
  | "share"
  | "edit"
  | "view"
  | "filter"
  | "sliders"
  | "play"
  | "pause"
  | "stop"
  | "send"
  | "mic"
  | "wand"
  | "thumbsUp"
  | "thumbsDown"
  // data & files
  | "download"
  | "upload"
  | "file"
  | "fileCheck"
  | "fileText"
  | "fileCode"
  | "image"
  | "report"
  | "trash"
  | "clipboard"
  | "clipboardList"
  | "listChecks"
  | "bookmark"
  | "pin"
  | "pinOff"
  | "flag"
  | "folder"
  // cloud storage
  | "cloud"
  | "storage"
  // concepts
  | "target"
  | "book"
  | "notebookPen"
  | "trend"
  | "trendDown"
  | "clock"
  | "timer"
  | "hourglass"
  | "bell"
  | "bellRing"
  | "calendar"
  | "calendarPlus"
  | "calendarCheck"
  | "todayPlan"
  | "award"
  | "layers"
  | "shield"
  | "user"
  | "fire"
  | "activity"
  | "trophy"
  | "gauge"
  | "compass"
  | "rocket"
  | "flash"
  | "star"
  | "chart"
  | "chartLine"
  | "kanban"
  | "list"
  | "key"
  | "lock"
  | "mail"
  | "fingerprint"
  | "battery"
  | "globe"
  | "wifiOff"
  | "eye"
  | "eyeOff"
  | "rotateCcw"
  // AI surfaces
  | "ai"
  | "chat"
  | "chatPlus"
  | "paperclip"
  // statuses
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "loading"
  | "ban"
  | "circleSlash"
  // directions
  | "arrowLeft"
  | "arrowRight"
  | "arrowUp"
  | "arrowDown"
  | "arrowUpRight"
  | "arrowDownRight"
  | "cornerDownLeft"
  | "minus"
  | "chevronRight"
  | "chevronDown"
  | "chevronLeft"
  | "wrapText"
  // subjects
  | "quant"
  | "reasoning"
  | "english"
  | "ga"
  | "computer";

/**
 * The props the animated components share. Declared loosely on purpose:
 * each generated icon narrows its own prop interface, so the map stores
 * them through `toIcon()` instead of fighting the variance.
 */
type AnimatedProps = React.HTMLAttributes<HTMLDivElement> & {
  size?: number;
  duration?: number;
  isAnimated?: boolean;
  color?: string;
};

type AnimatedComponent = React.ForwardRefExoticComponent<
  AnimatedProps & React.RefAttributes<IconHandle>
>;

/** One place that bridges the generated per-icon prop type to the map. */
const toIcon = (C: unknown) => C as AnimatedComponent;

const ANIMATED: Partial<Record<IconName, AnimatedComponent>> = {
  // navigation & views
  dashboard: toIcon(LayoutDashboardIcon),
  coach: toIcon(BotIcon),
  // No huge `history` slug, so this is the counter-clockwise arrow the old
  // Hugeicons history glyph was drawn from — animated, same silhouette.
  history: toIcon(UndoIcon),
  settings: toIcon(Settings02Icon),
  help: toIcon(CircleQuestionMarkIcon),
  menu: toIcon(Menu01Icon),
  panelLeft: toIcon(PanelLeftIcon),
  // themes
  sun: toIcon(Sun01Icon),
  moon: toIcon(Moon01Icon),
  // actions
  add: toIcon(Add01Icon),
  plus: toIcon(PlusIcon),
  check: toIcon(CheckIcon),
  close: toIcon(Cancel01Icon),
  search: toIcon(SearchIcon),
  save: toIcon(SaveIcon),
  refresh: toIcon(Refresh01Icon),
  more: toIcon(MoreHorizontalIcon),
  moreVertical: toIcon(MoreVerticalIcon),
  paste: toIcon(ClipboardIcon),
  sparkles: toIcon(SparklesIcon),
  logout: toIcon(Logout01Icon),
  copy: toIcon(CopyIcon),
  share: toIcon(Share01Icon),
  edit: toIcon(Edit02Icon),
  view: toIcon(EyeIcon),
  filter: toIcon(FilterIcon),
  sliders: toIcon(SlidersHorizontalIcon),
  play: toIcon(PlayIcon),
  pause: toIcon(PauseIcon),
  stop: toIcon(StopIcon),
  send: toIcon(SendHorizontalIcon),
  mic: toIcon(Mic01Icon),
  wand: toIcon(WandSparklesIcon),
  thumbsUp: toIcon(ThumbsUpIcon),
  thumbsDown: toIcon(ThumbsDownIcon),
  // data & files
  download: toIcon(DownloadIcon),
  upload: toIcon(Upload01Icon),
  file: toIcon(File01Icon),
  fileCheck: toIcon(FileCheckIcon),
  fileText: toIcon(FileTextIcon),
  fileCode: toIcon(FileCodeIcon),
  image: toIcon(Image01Icon),
  report: toIcon(ChartBarIncreasingIcon),
  trash: toIcon(Delete02Icon),
  clipboard: toIcon(ClipboardIcon),
  clipboardList: toIcon(ClipboardListIcon),
  listChecks: toIcon(ClipboardCheckIcon),
  bookmark: toIcon(BookmarkIcon),
  pin: toIcon(PinIcon),
  pinOff: toIcon(PinOffIcon),
  flag: toIcon(Flag01Icon),
  folder: toIcon(FolderOpenIcon),
  // cloud storage
  cloud: toIcon(CloudIcon),
  // concepts
  target: toIcon(Target01Icon),
  book: toIcon(Book01Icon),
  english: toIcon(Book01Icon),
  quant: toIcon(CalculatorIcon),
  reasoning: toIcon(BrainIcon),
  notebookPen: toIcon(NotebookPenIcon),
  trend: toIcon(TrendingUpIcon),
  trendDown: toIcon(TrendingDownIcon),
  clock: toIcon(Clock01Icon),
  timer: toIcon(Timer01Icon),
  hourglass: toIcon(HourglassIcon),
  bell: toIcon(BellRingIcon),
  bellRing: toIcon(BellRingIcon),
  calendar: toIcon(Calendar01Icon),
  calendarPlus: toIcon(CalendarAdd01Icon),
  calendarCheck: toIcon(CalendarCheck01Icon),
  todayPlan: toIcon(CalendarClockIcon),
  award: toIcon(TrophyIcon),
  layers: toIcon(Layers01Icon),
  shield: toIcon(ShieldCheckIcon),
  user: toIcon(UserRoundIcon),
  fire: toIcon(FireIcon),
  activity: toIcon(ActivityIcon),
  trophy: toIcon(TrophyIcon),
  gauge: toIcon(GaugeIcon),
  compass: toIcon(Compass01Icon),
  rocket: toIcon(Rocket01Icon),
  flash: toIcon(FlashIcon),
  star: toIcon(StarIcon),
  chart: toIcon(ChartColumnIcon),
  chartLine: toIcon(ChartLineIcon),
  kanban: toIcon(KanbanIcon),
  list: toIcon(ListIcon),
  key: toIcon(Key01Icon),
  lock: toIcon(LockKeyholeIcon),
  mail: toIcon(Mail01Icon),
  fingerprint: toIcon(FingerPrintIcon),
  battery: toIcon(BatteryMediumIcon),
  globe: toIcon(Globe02Icon),
  ga: toIcon(Globe02Icon),
  computer: toIcon(TerminalIcon),
  wifiOff: toIcon(WifiOff01Icon),
  eye: toIcon(EyeIcon),
  eyeOff: toIcon(EyeOffIcon),
  rotateCcw: toIcon(RotateCcwIcon),
  // AI surfaces
  ai: toIcon(SparklesIcon),
  chat: toIcon(MessageSquareTextIcon),
  chatPlus: toIcon(MessageSquarePlusIcon),
  paperclip: toIcon(Attachment01Icon),
  // statuses
  success: toIcon(CircleCheckBigIcon),
  warning: toIcon(TriangleAlertIcon),
  danger: toIcon(CancelCircleIcon),
  info: toIcon(InformationCircleIcon),
  loading: toIcon(Loading02Icon),
  // directions
  arrowLeft: toIcon(ArrowLeft02Icon),
  arrowRight: toIcon(ArrowRight02Icon),
  arrowUp: toIcon(ArrowUp02Icon),
  arrowDown: toIcon(ArrowDown02Icon),
  arrowUpRight: toIcon(SquareArrowOutUpRightIcon),
  arrowDownRight: toIcon(SquareArrowOutDownRightIcon),
  cornerDownLeft: toIcon(CornerDownLeftIcon),
  minus: toIcon(MinusSignIcon),
  chevronRight: toIcon(ChevronRightIcon),
  chevronDown: toIcon(ChevronDownIcon),
  chevronLeft: toIcon(ChevronLeftIcon),
  wrapText: toIcon(WrapTextIcon),
};

const STATIC_COMPONENTS: Partial<
  Record<IconName, React.ComponentType<AICanvasIconProps>>
> = {
  compare: GitCompare,
  storage: Database,
};

/*
 * Hugeicons static fallbacks for names with no animated match in either
 * library. Comparison and storage use the AI Canvas line components in
 * `STATIC_COMPONENTS` above.
 *
 *   ban         no animated ban glyph exists
 *   circleSlash no animated circle-slash glyph exists
 *
 * Everything that used to be static here (book, calculator, brain,
 * file-check, file-code, wrap-text, stop, corner-down-left, cloud) gained
 * an animated @animateicons/react equivalent and moved into `ANIMATED`.
 */
const STATIC_FALLBACKS: Partial<Record<IconName, IconSvgElement>> = {
  ban: BanIcon,
  circleSlash: CircleSlashIcon,
};

export type IconTone =
  | "current"
  | "foreground"
  | "primary"
  | "muted"
  | "destructive"
  | "success"
  | "warning"
  // TEMPORARY legacy aliases — used by not-yet-migrated components;
  // removed with the legacy UI cleanup commit.
  | "ink"
  | "accent"
  | "paper"
  | "mono";

const TONE_COLOR: Record<IconTone, string> = {
  current: "currentColor",
  foreground: "var(--foreground)",
  primary: "var(--primary)",
  muted: "var(--muted-foreground)",
  destructive: "var(--destructive)",
  success: "var(--success)",
  warning: "var(--warning)",
  // legacy aliases
  ink: "var(--foreground)",
  accent: "var(--primary)",
  paper: "var(--background)",
  mono: "currentColor",
};

export type IconTrigger = "hover" | "tap" | "viewOnce";

/** Names that always run instead of waiting for a pointer. */
const ALWAYS_ANIMATING: ReadonlySet<IconName> = new Set<IconName>(["loading"]);

/**
 * The one icon component. Animated on hover and on tap by default; pass
 * `animated={false}` for a surface where motion would be wrong, and
 * `active` for the selected state of a toggle or tab (the glyph plays once
 * and stays in its end state, mirroring Hairline's outline → solid).
 */
export function Icon({
  name,
  size = 16,
  tone = "current",
  title,
  className = "",
  strokeWidth = 2,
  active,
  animated = true,
  animateOnHover,
  animateOnTap,
  style,
  fill,
}: {
  name: IconName;
  /** One of 14/16/20/24 in practice; no hard enum so compose stays flexible. */
  size?: number;
  tone?: IconTone;
  /** Accessible name when the icon stands alone. */
  title?: string;
  className?: string;
  strokeWidth?: number;
  /** Selected state: play once and persist the animated end state. */
  active?: boolean;
  /** Opt out of motion for this one glyph: same icon, resting state. */
  animated?: boolean;
  /** Override the hover trigger (default true). */
  animateOnHover?: boolean;
  /** Override the tap trigger (default true). */
  animateOnTap?: boolean;
  /** Merged under the tone colour, so a caller can rotate or ease the glyph. */
  style?: React.CSSProperties;
  /** Static glyphs only — the animated SVG owns its own fills. */
  fill?: string;
}) {
  const drive = React.useContext(IconDriveContext);
  const color = TONE_COLOR[tone];
  // `tone="current"` must stay absent, not `color: currentColor`: an inline
  // colour would beat the caller's `text-*` class and re-inherit from the
  // parent instead.
  const toneStyle = tone === "current" ? undefined : { color };
  const cls = `animated-icon shrink-0 ${className}`.trim();
  const a11y = title
    ? ({ role: "img", "aria-label": title } as const)
    : ({ "aria-hidden": true } as const);

  // Every hook is called unconditionally: a caller whose `name` switches
  // between an animated and a static glyph must not change the hook count.
  const Animated = ANIMATED[name];
  // `animated={false}` restates the SAME glyph with every trigger off — it
  // must not fall through to the static map, which has no entry for an
  // animated name and would paint a different icon.
  const still = !animated;
  const loopOnly = animated && ALWAYS_ANIMATING.has(name);
  // `animated={false}`, `loading` and `active` are states rather than
  // gestures, so they keep their own controls and override the parent.
  const ownsState = still || loopOnly || active !== undefined;
  const drivenByParent =
    Animated !== undefined && drive !== null && !ownsState;
  const ownTrigger =
    Animated !== undefined && !still && !loopOnly && !drivenByParent;

  const handle = React.useRef<IconHandle | null>(null);
  const play = React.useCallback(() => handle.current?.startAnimation(), []);
  const stop = React.useCallback(() => handle.current?.stopAnimation(), []);

  // When a parent drive owns the gesture (a sidebar row, a Button, a
  // palette row), register this glyph's handle so hovering anywhere in
  // the row animates it — including icons passed down as opaque nodes.
  React.useEffect(() => {
    if (!drivenByParent || !drive) return;
    const entry = {
      startAnimation: () => handle.current?.startAnimation(),
      stopAnimation: () => handle.current?.stopAnimation(),
    };
    drive.add(entry);
    return () => {
      drive.delete(entry);
    };
  }, [drivenByParent, drive]);

  // `active` plays once and persists its end state (the package keeps the
  // final keyframe until stopAnimation), so toggling the control off
  // returns the glyph to rest instead of freezing it filled.
  React.useEffect(() => {
    if (active === undefined) return;
    if (active) play();
    else stop();
  }, [active, play, stop]);

  if (Animated) {
    const glyph = (
      <Animated
        ref={handle}
        size={size}
        className={cls}
        style={
          {
            ...style,
            ...toneStyle,
            "--icon-sw": strokeWidth,
          } as React.CSSProperties
        }
        isAnimated={ownTrigger && (animateOnHover ?? true)}
        onMouseEnter={ownTrigger ? play : undefined}
        onMouseLeave={ownTrigger ? stop : undefined}
        onClick={ownTrigger && (animateOnTap ?? true) ? play : undefined}
        {...a11y}
      />
    );

    if (loopOnly) {
      // The package plays one revolution per trigger — a loader needs a
      // loop, so the glyph spins through CSS like every other spinner in
      // the app, and freezes under reduced motion.
      return (
        <span className="inline-flex shrink-0 animate-spin motion-reduce:animate-none">
          {glyph}
        </span>
      );
    }
    return glyph;
  }

  const StaticComponent = STATIC_COMPONENTS[name];
  if (StaticComponent) {
    return (
      <StaticComponent
        size={size}
        className={`shrink-0 ${className}`.trim()}
        style={{ ...style, ...toneStyle }}
        fill={fill}
        {...a11y}
      />
    );
  }

  return (
    <HugeiconsIcon
      icon={STATIC_FALLBACKS[name] ?? Activity01Icon}
      size={size}
      strokeWidth={strokeWidth}
      primaryColor={color}
      style={{ ...style, ...toneStyle }}
      className={`shrink-0 ${className}`.trim()}
      fill={fill}
      {...a11y}
    />
  );
}

/** Kept as the historical name; renders the same animated glyph as `Icon`. */
export function PlainIcon({
  name,
  size = 16,
  tone = "current",
  className = "",
  strokeWidth = 2,
  active,
  animated = true,
  style,
}: {
  name: IconName;
  size?: number;
  tone?: IconTone;
  className?: string;
  strokeWidth?: number;
  active?: boolean;
  animated?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <Icon
      name={name}
      size={size}
      tone={tone}
      className={className}
      strokeWidth={strokeWidth}
      active={active}
      animated={animated}
      style={style}
    />
  );
}

/* ------------------------------------------------------------------
 * TEMPORARY compat exports (DuotoneIcon / DuotoneTile).
 *
 * Used by not-yet-migrated components. Rendered on the new token set
 * (single-tone); removed with the legacy UI cleanup commit.
 * ------------------------------------------------------------------ */
export function DuotoneIcon({
  name,
  size = 18,
  tone = "ink",
  className = "",
  title,
}: {
  name: IconName;
  size?: number;
  tone?: IconTone;
  className?: string;
  title?: string;
}) {
  return (
    <Icon
      name={name}
      size={size}
      tone={tone}
      className={className}
      title={title}
    />
  );
}

export function DuotoneTile({
  name,
  size = 22,
  tile = "accent",
  className = "",
  title,
}: {
  name: IconName;
  size?: number;
  tile?: "accent" | "ink" | "paper";
  className?: string;
  title?: string;
}) {
  const wash =
    tile === "accent"
      ? "bg-accent text-accent-foreground"
      : tile === "ink"
        ? "bg-muted text-foreground"
        : "bg-background text-foreground";
  return (
    <span
      className={`inline-flex size-11 items-center justify-center rounded-2xl shadow-[inset_0_0_0_1px_var(--border)] ${wash} ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
    >
      <Icon
        name={name}
        size={size}
        tone={tile === "accent" ? "primary" : "current"}
      />
    </span>
  );
}
