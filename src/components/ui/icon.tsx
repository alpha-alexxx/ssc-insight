"use client";
// Unified icon system for the Hairline rebuild — ANIMATED BY DEFAULT.
//
// One semantic vocabulary over @animateicons/react animated icons. Every
// name in `IconName` resolves to a component imported from the package's
// `huge` barrel (installed via `npm install @animateicons/react`) and
// animates on hover and on tap. Huge is the only glyph source: there is no
// Lucide barrel import and no static render path in this file, and a name
// with no animated match must not be added.
// HUGE (from the `@animateicons/react/huge` barrel):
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
// (nearest silhouette to the old Animate UI Hugeicons glyph); where Huge has
// no exact match, the closest Huge animated glyph carries the meaning.
// HUGE (from the `@animateicons/react/huge` barrel):
//   activity add-0-1 arrow-down-0-2 arrow-left-0-2 arrow-right-0-2
//   arrow-up-0-2 attachment-0-1 bell-ring bookmark bot calendar-0-1
//   calendar-check-0-1 calendar-add-0-1 cancel-0-1 cancel-circle chart-line
//   check chevron-down chevron-left chevron-right clock-0-1 compass-0-1
//   code-xml copy-01→copy delete-0-2 download eye eye-off file-0-1
//   file-check google-doc (document with text lines: PDFs, DOCX, text)
//   filter finger-print fire flash flag-0-1 globe-0-2 hourglass
//   information-circle key-0-1 layers-0-1 layout-dashboard loading-0-2
//   lock-keyhole logout-0-1 mail-0-1 menu-0-1 mic-0-1 minus-sign moon-0-1
//   more-horizontal more-vertical panel-left pause edit-0-2 play
//   refresh-0-1 rocket-0-1 save search settings-0-2 share-0-1 shield-check
//   sliders-horizontal sparkles stop sun-0-1 target-0-1 terminal
//   thumbs-down thumbs-up trophy undo upload-0-1 wifi-off-0-1 image-0-1
//   calculator book-0-1 corner-down-left kanban table
// There are no static-only names: every IconName below is a Huge animated
// component, including roles with no exact Hugeicon (e.g. cloud → Server,
// pin → Star, wind → Palette).

import * as React from "react";
import type { IconHandle } from "@animateicons/react";

import { IconDriveContext } from "@/components/ui/icon-drive";

import {
  ActivityIcon,
  Add01Icon,
  Alert02Icon,
  AlertCircleIcon,
  Analytics01Icon,
  AnalyticsUpIcon,
  ArrowDown02Icon,
  ArrowDownRight01Icon,
  ArrowLeft02Icon,
  ArrowLeftRightIcon,
  ArrowRight02Icon,
  ArrowUp02Icon,
  ArrowUpDownIcon,
  ArrowUpRight01Icon,
  Attachment01Icon,
  Backward01Icon,
  BellRingIcon,
  Book01Icon,
  BookOpen01Icon,
  BookmarkIcon,
  BotIcon,
  BrowserIcon,
  CalculatorIcon,
  Calendar01Icon,
  CalendarAdd01Icon,
  CalendarCheck01Icon,
  Cancel01Icon,
  CancelCircleIcon,
  ChartLineIcon,
  Chat01Icon,
  CheckIcon,
  CheckListIcon,
  CheckmarkCircle01Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Clock01Icon,
  CodeIcon,
  CodeXmlIcon,
  CollapseIcon,
  CommandIcon,
  Compass01Icon,
  CopyIcon,
  CornerDownLeftIcon,
  Database01,
  Delete02Icon,
  DeliveryBox01Icon,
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
  Folder01Icon,
  Forward01Icon,
  Globe02Icon,
  GoogleDocIcon,
  GoogleIcon,
  HelpCircleIcon,
  HourglassIcon,
  Idea01Icon,
  Image01Icon,
  InformationCircleIcon,
  KanbanIcon,
  Key01Icon,
  Layers01Icon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  LayoutTemplateIcon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  LightbulbIcon,
  Link01Icon,
  Loading02Icon,
  LockKeyholeIcon,
  Logout01Icon,
  Mail01Icon,
  MaximizeScreenIcon,
  Menu01Icon,
  Message01Icon,
  Mic01Icon,
  MinimizeScreenIcon,
  MinusSignIcon,
  Moon01Icon,
  MoreHorizontalIcon,
  MoreVerticalIcon,
  Notebook01Icon,
  PaletteIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PauseIcon,
  PlayIcon,
  QuoteIcon,
  Refresh01Icon,
  Rocket01Icon,
  Sad01Icon,
  SaveIcon,
  SearchIcon,
  SecurityBlockIcon,
  SendIcon,
  ServerIcon,
  Settings02Icon,
  Share01Icon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SmileIcon,
  SparklesIcon,
  StarIcon,
  StarOffIcon,
  StopIcon,
  Sun01Icon,
  TableIcon,
  Target01Icon,
  Task01Icon,
  TerminalIcon,
  TextAlignJustifyIcon,
  TextBoldIcon,
  TextIcon,
  TextItalicIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Timer01Icon,
  TrophyIcon,
  UndoIcon,
  Upload01Icon,
  UserIcon,
  VolumeHighIcon,
  VolumeMute01Icon,
  WifiOff01Icon,
} from "@animateicons/react/huge";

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
  | "panelRight"
  | "layoutGrid"
  // themes
  | "sun"
  | "moon"
  | "system"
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
  | "command"
  | "mic"
  | "thumbsUp"
  | "thumbsDown"
  // editor & media (journal toolbar, players)
  | "bold"
  | "italic"
  | "heading2"
  | "listOrdered"
  | "quote"
  | "code"
  | "skipBack"
  | "skipForward"
  | "volumeHigh"
  | "volumeX"
  | "captions"
  | "maximize"
  | "minimize"
  | "pip"
  | "undo"
  | "layoutTemplate"
  | "bookOpen"
  | "chartNoAxesCombined"
  // journal moods (faces & nature; labels carry the meaning)
  | "smile"
  | "sad"
  | "wind"
  | "sprout"
  // data & files
  | "download"
  | "archive"
  | "upload"
  | "file"
  | "fileCheck"
  | "fileText"
  | "fileCode"
  | "table"
  | "image"
  | "report"
  | "trash"
  | "clipboard"
  | "listChecks"
  | "bookmark"
  | "pin"
  | "pinOff"
  | "flag"
  | "folder"
  | "google"
  // cloud storage
  | "cloud"
  | "storage"
  // concepts
  | "target"
  | "book"
  | "notebookPen"
  | "trend"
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
  | "alert"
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
  | "chevronsUpDown"
  | "chevronDown"
  | "chevronLeft"
  | "wrapText"
  // subjects
  | "quant"
  | "reasoning"
  | "english"
  | "ga"
  | "link"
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
  layoutGrid: toIcon(LayoutGridIcon),
  coach: toIcon(BotIcon),
  // No huge `history` slug, so this is the counter-clockwise arrow the old
  // Hugeicons history glyph was drawn from — animated, same silhouette.
  history: toIcon(UndoIcon),
  settings: toIcon(Settings02Icon),
  help: toIcon(HelpCircleIcon),
  menu: toIcon(Menu01Icon),
  panelLeft: toIcon(PanelLeftIcon),
  panelRight: toIcon(PanelRightIcon),
  // themes
  sun: toIcon(Sun01Icon),
  moon: toIcon(Moon01Icon),
  system: toIcon(BrowserIcon),
  // actions
  add: toIcon(Add01Icon),
  plus: toIcon(Add01Icon),
  check: toIcon(CheckIcon),
  close: toIcon(Cancel01Icon),
  search: toIcon(SearchIcon),
  save: toIcon(SaveIcon),
  refresh: toIcon(Refresh01Icon),
  more: toIcon(MoreHorizontalIcon),
  moreVertical: toIcon(MoreVerticalIcon),
  paste: toIcon(Task01Icon),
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
  send: toIcon(SendIcon),
  command: toIcon(CommandIcon),
  mic: toIcon(Mic01Icon),
  thumbsUp: toIcon(ThumbsUpIcon),
  thumbsDown: toIcon(ThumbsDownIcon),
  // data & files
  download: toIcon(DownloadIcon),
  archive: toIcon(DeliveryBox01Icon),
  upload: toIcon(Upload01Icon),
  file: toIcon(File01Icon),
  fileCheck: toIcon(FileCheckIcon),
  fileText: toIcon(GoogleDocIcon),
  // Huge's code and table glyphs keep every file meaning in the house set.
  fileCode: toIcon(CodeXmlIcon),
  table: toIcon(TableIcon),
  image: toIcon(Image01Icon),
  report: toIcon(Analytics01Icon),
  trash: toIcon(Delete02Icon),
  clipboard: toIcon(Task01Icon),
  listChecks: toIcon(CheckListIcon),
  bookmark: toIcon(BookmarkIcon),
  pin: toIcon(StarIcon),
  pinOff: toIcon(StarOffIcon),
  flag: toIcon(Flag01Icon),
  folder: toIcon(Folder01Icon),
  google: toIcon(GoogleIcon),
  // cloud storage
  cloud: toIcon(ServerIcon),
  // concepts
  target: toIcon(Target01Icon),
  book: toIcon(Book01Icon),
  english: toIcon(Book01Icon),
  quant: toIcon(CalculatorIcon),
  reasoning: toIcon(LightbulbIcon),
  notebookPen: toIcon(Notebook01Icon),
  trend: toIcon(AnalyticsUpIcon),
  clock: toIcon(Clock01Icon),
  timer: toIcon(Timer01Icon),
  hourglass: toIcon(HourglassIcon),
  bell: toIcon(BellRingIcon),
  bellRing: toIcon(BellRingIcon),
  calendar: toIcon(Calendar01Icon),
  calendarPlus: toIcon(CalendarAdd01Icon),
  calendarCheck: toIcon(CalendarCheck01Icon),
  todayPlan: toIcon(CalendarCheck01Icon),
  award: toIcon(TrophyIcon),
  layers: toIcon(Layers01Icon),
  shield: toIcon(ShieldCheckIcon),
  user: toIcon(UserIcon),
  fire: toIcon(FireIcon),
  activity: toIcon(ActivityIcon),
  trophy: toIcon(TrophyIcon),
  compass: toIcon(Compass01Icon),
  rocket: toIcon(Rocket01Icon),
  flash: toIcon(FlashIcon),
  star: toIcon(StarIcon),
  chart: toIcon(Analytics01Icon),
  chartLine: toIcon(ChartLineIcon),
  kanban: toIcon(KanbanIcon),
  list: toIcon(LeftToRightListBulletIcon),
  key: toIcon(Key01Icon),
  lock: toIcon(LockKeyholeIcon),
  mail: toIcon(Mail01Icon),
  fingerprint: toIcon(FingerPrintIcon),
  globe: toIcon(Globe02Icon),
  ga: toIcon(Globe02Icon),
  computer: toIcon(TerminalIcon),
  wifiOff: toIcon(WifiOff01Icon),
  eye: toIcon(EyeIcon),
  eyeOff: toIcon(EyeOffIcon),
  rotateCcw: toIcon(Refresh01Icon),
  // AI surfaces
  ai: toIcon(SparklesIcon),
  chat: toIcon(Chat01Icon),
  chatPlus: toIcon(Chat01Icon),
  paperclip: toIcon(Attachment01Icon),
  // statuses
  success: toIcon(CheckmarkCircle01Icon),
  warning: toIcon(Alert02Icon),
  alert: toIcon(AlertCircleIcon),
  danger: toIcon(CancelCircleIcon),
  info: toIcon(InformationCircleIcon),
  loading: toIcon(Loading02Icon),
  // directions
  arrowLeft: toIcon(ArrowLeft02Icon),
  arrowRight: toIcon(ArrowRight02Icon),
  arrowUp: toIcon(ArrowUp02Icon),
  arrowDown: toIcon(ArrowDown02Icon),
  arrowUpRight: toIcon(ArrowUpRight01Icon),
  arrowDownRight: toIcon(ArrowDownRight01Icon),
  cornerDownLeft: toIcon(CornerDownLeftIcon),
  minus: toIcon(MinusSignIcon),
  chevronRight: toIcon(ChevronRightIcon),
  chevronDown: toIcon(ChevronDownIcon),
  chevronLeft: toIcon(ChevronLeftIcon),
  chevronsUpDown: toIcon(ArrowUpDownIcon),
  wrapText: toIcon(TextAlignJustifyIcon),
  compare: toIcon(ArrowLeftRightIcon),
  storage: toIcon(Database01),
  ban: toIcon(SecurityBlockIcon),
  circleSlash: toIcon(CancelCircleIcon),
  link: toIcon(Link01Icon),
  // editor & media
  bold: toIcon(TextBoldIcon),
  italic: toIcon(TextItalicIcon),
  heading2: toIcon(TextIcon),
  listOrdered: toIcon(LeftToRightListNumberIcon),
  quote: toIcon(QuoteIcon),
  code: toIcon(CodeIcon),
  skipBack: toIcon(Backward01Icon),
  skipForward: toIcon(Forward01Icon),
  volumeHigh: toIcon(VolumeHighIcon),
  volumeX: toIcon(VolumeMute01Icon),
  captions: toIcon(Message01Icon),
  maximize: toIcon(MaximizeScreenIcon),
  minimize: toIcon(MinimizeScreenIcon),
  pip: toIcon(CollapseIcon),
  undo: toIcon(UndoIcon),
  layoutTemplate: toIcon(LayoutTemplateIcon),
  bookOpen: toIcon(BookOpen01Icon),
  chartNoAxesCombined: toIcon(Analytics01Icon),
  // journal moods
  smile: toIcon(SmileIcon),
  sad: toIcon(Sad01Icon),
  wind: toIcon(PaletteIcon),
  sprout: toIcon(Idea01Icon),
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
  animationKey,
  style,
  // `fill` is intentionally not destructured: every glyph is animated and owns
  // its own fills. The prop stays in the type so existing callers compile.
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
  /** Play once when this value changes after mount. */
  animationKey?: string | number;
  /** Merged under the tone colour, so a caller can rotate or ease the glyph. */
  style?: React.CSSProperties;
  /**
   * Ignored: animated glyphs own their own fills. Kept so existing callers
   * that still pass it keep compiling.
   */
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
  const drivenByParent = Animated !== undefined && drive !== null && !ownsState;
  const ownTrigger = Animated !== undefined && !still && !loopOnly && !drivenByParent;

  const handle = React.useRef<IconHandle | null>(null);
  const play = React.useCallback(() => handle.current?.startAnimation(), []);
  const stop = React.useCallback(() => handle.current?.stopAnimation(), []);
  const previousAnimationKey = React.useRef(animationKey);

  React.useEffect(() => {
    if (previousAnimationKey.current === animationKey) return;
    previousAnimationKey.current = animationKey;
    if (animationKey !== undefined) play();
  }, [animationKey, play]);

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
    // `animateOnHover={false}` has to silence the glyph's own hover, not just
    // the package's internal trigger: a glyph that controls its own state
    // (a stacked tone icon, an `active` glyph) still fires these handlers.
    const hover = ownTrigger && (animateOnHover ?? true);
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
        isAnimated={hover}
        onMouseEnter={hover ? play : undefined}
        onMouseLeave={hover ? stop : undefined}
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

  // Every `IconName` resolves to an animated glyph, so there is no static
  // render path left. The return below is unreachable at the type level but
  // keeps the component total: an unknown name renders nothing rather than
  // crashing a caller. It deliberately does NOT fall back to a static glyph —
  // shipping a still icon where an animated one exists is the bug this file
  // exists to avoid.
  return null;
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
