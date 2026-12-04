"use client";
// Unified icon system for the Hairline rebuild — ANIMATED BY DEFAULT.
//
// One semantic vocabulary over Animate UI animated icons. Every name in
// `IconName` resolves to a component under `components/animate-ui/icons/`
// (installed from the @animate-ui registry) and animates on hover and on
// tap. A name with no animated slug in either library falls back to the
// STATIC Hugeicons glyph of the same meaning — that is the only exception,
// and each one is listed in `STATIC_FALLBACKS` below with its reason.
//
// Why every consumer animates for free:
//   `Icon` is the single importer of the animated modules, so webpack keeps
//   them in one shared chunk, and `AnimateIcon`'s `asChild` path renders the
//   bare <svg> (no wrapper element) — flex/grid layouts and caller
//   `className` are untouched.
//
// Triggers are the icon's OWN hit box, not the row's. Hovering a 28px table
// row does not animate its 16px glyph; only the glyph itself does. That is
// what keeps dense lists calm.
//
// Reduced motion needs no work from us: Animate UI reads
// `prefers-reduced-motion` through useSyncExternalStore and renders the
// resting glyph. Do not add `AnimateUIProvider` — its contexts already have
// working defaults.
//
// Sizes from one scale: 14 micro · 16 inline (default) · 20 control ·
// 24 feature. No ad-hoc values.
// Tones map to the palette tokens.
//
// Inventory: 107 animated icons installed, every slug verified against the
// @animate-ui registry (never guessed). HUGEICONS:
//   activity-01 add-01 arrow-down-01 arrow-left-01 arrow-right-01 arrow-up-01
//   attachment-01 battery-medium-01 bell-ring bookmark bot bot-message-square
//   calendar calendar-check calendar-plus cancel-01 chart-bar-increasing
//   chart-column chart-line chart-no-axes-column check checkmark-circle-02
//   circle-check-big circle-question-mark circle-x clipboard clipboard-check
//   clipboard-list clock-01 clock-02 compass computer-terminal-01 copy-01
//   delete-02 download-01 eye-off filter-horizontal finger-print flag flame
//   flash folder-open gauge globe-02 hourglass info key-01 layers-01
//   layout-dashboard list loading-03 lock-keyhole logout-01 mail-01 menu-01
//   message-square-plus message-square-text mic minus-sign moon-02
//   more-horizontal more-vertical notification-01 panel-left pause
//   pencil-edit-02 pin pin-off play plus-sign refresh rocket-01 rotate-ccw
//   save search-01 send-horizontal settings-02 share-03 shield-check
//   sliders-horizontal sparkles square-arrow-out-down-right
//   square-arrow-out-up-right square-kanban star sun-03 target-01 thumbs-down
//   thumbs-up trending-down trending-up triangle-alert trophy undo-02 upload-01
//   user-round view wand-sparkles wifi-off-01
// LUCIDE (only where Hugeicons has no animated slug):
//   chevron-down chevron-left chevron-right chevron-up-down eye file file-text
//   image notebook-pen

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import { useAnimateIconContext } from "@animate-ui/react/icons";
import {
  Activity01Icon,
  BanIcon,
  Book01Icon,
  Brain01Icon,
  Calculator01Icon,
  CircleSlashIcon,
  CloudIcon,
  CornerDownLeftIcon,
  FileCheckIcon,
  FileCodeIcon,
  SquareIcon,
  TextWrapIcon,
} from "@hugeicons/core-free-icons";

import type { IconProps as AICanvasIconProps } from "@/components/icons/IconBase";
import { Database } from "@/components/icons/database";
import { GitCompare } from "@/components/icons/git-compare";

// Hugeicons animated (see the inventory above for the full path list).
import { Activity01 } from "@/components/animate-ui/icons/hugeicons/activity-01";
import { Add01 } from "@/components/animate-ui/icons/hugeicons/add-01";
import { ArrowDown01 } from "@/components/animate-ui/icons/hugeicons/arrow-down-01";
import { ArrowLeft01 } from "@/components/animate-ui/icons/hugeicons/arrow-left-01";
import { ArrowRight01 } from "@/components/animate-ui/icons/hugeicons/arrow-right-01";
import { ArrowUp01 } from "@/components/animate-ui/icons/hugeicons/arrow-up-01";
import { Attachment01 } from "@/components/animate-ui/icons/hugeicons/attachment-01";
import { BatteryMedium01 } from "@/components/animate-ui/icons/hugeicons/battery-medium-01";
import { Bot } from "@/components/animate-ui/icons/hugeicons/bot";
import { BellRing } from "@/components/animate-ui/icons/hugeicons/bell-ring";
import { Bookmark } from "@/components/animate-ui/icons/hugeicons/bookmark";
import { Calendar } from "@/components/animate-ui/icons/hugeicons/calendar";
import { CalendarCheck } from "@/components/animate-ui/icons/hugeicons/calendar-check";
import { CalendarClock } from "@/components/animate-ui/icons/hugeicons/calendar-clock";
import { CalendarPlus } from "@/components/animate-ui/icons/hugeicons/calendar-plus";
import { Cancel01 } from "@/components/animate-ui/icons/hugeicons/cancel-01";
import { ChartBarIncreasing } from "@/components/animate-ui/icons/hugeicons/chart-bar-increasing";
import { ChartColumn } from "@/components/animate-ui/icons/hugeicons/chart-column";
import { ChartLine } from "@/components/animate-ui/icons/hugeicons/chart-line";
import { Check } from "@/components/animate-ui/icons/hugeicons/check";
import { CircleCheckBig } from "@/components/animate-ui/icons/hugeicons/circle-check-big";
import { CircleQuestionMark } from "@/components/animate-ui/icons/hugeicons/circle-question-mark";
import { CircleX } from "@/components/animate-ui/icons/hugeicons/circle-x";
import { Clipboard } from "@/components/animate-ui/icons/hugeicons/clipboard";
import { ClipboardCheck } from "@/components/animate-ui/icons/hugeicons/clipboard-check";
import { ClipboardList } from "@/components/animate-ui/icons/hugeicons/clipboard-list";
import { Clock01 } from "@/components/animate-ui/icons/hugeicons/clock-01";
import { Clock02 } from "@/components/animate-ui/icons/hugeicons/clock-02";
import { Compass } from "@/components/animate-ui/icons/hugeicons/compass";
import { ComputerTerminal01 } from "@/components/animate-ui/icons/hugeicons/computer-terminal-01";
import { Copy01 } from "@/components/animate-ui/icons/hugeicons/copy-01";
import { Delete02 } from "@/components/animate-ui/icons/hugeicons/delete-02";
import { Download01 } from "@/components/animate-ui/icons/hugeicons/download-01";
import { EyeOff } from "@/components/animate-ui/icons/hugeicons/eye-off";
import { FilterHorizontal } from "@/components/animate-ui/icons/hugeicons/filter-horizontal";
import { FingerPrint } from "@/components/animate-ui/icons/hugeicons/finger-print";
import { Flag } from "@/components/animate-ui/icons/hugeicons/flag";
import { Flame } from "@/components/animate-ui/icons/hugeicons/flame";
import { Flash } from "@/components/animate-ui/icons/hugeicons/flash";
import { FolderOpen } from "@/components/animate-ui/icons/hugeicons/folder-open";
import { Gauge } from "@/components/animate-ui/icons/hugeicons/gauge";
import { Globe02 } from "@/components/animate-ui/icons/hugeicons/globe-02";
import { Hourglass } from "@/components/animate-ui/icons/hugeicons/hourglass";
import { Info } from "@/components/animate-ui/icons/hugeicons/info";
import { Key01 } from "@/components/animate-ui/icons/hugeicons/key-01";
import { Layers01 } from "@/components/animate-ui/icons/hugeicons/layers-01";
import { LayoutDashboard } from "@/components/animate-ui/icons/hugeicons/layout-dashboard";
import { List } from "@/components/animate-ui/icons/hugeicons/list";
import { Loading03 } from "@/components/animate-ui/icons/hugeicons/loading-03";
import { LockKeyhole } from "@/components/animate-ui/icons/hugeicons/lock-keyhole";
import { Logout01 } from "@/components/animate-ui/icons/hugeicons/logout-01";
import { Mail01 } from "@/components/animate-ui/icons/hugeicons/mail-01";
import { Menu01 } from "@/components/animate-ui/icons/hugeicons/menu-01";
import { MessageSquarePlus } from "@/components/animate-ui/icons/hugeicons/message-square-plus";
import { MessageSquareText } from "@/components/animate-ui/icons/hugeicons/message-square-text";
import { Mic } from "@/components/animate-ui/icons/hugeicons/mic";
import { MinusSign } from "@/components/animate-ui/icons/hugeicons/minus-sign";
import { Moon02 } from "@/components/animate-ui/icons/hugeicons/moon-02";
import { MoreHorizontal } from "@/components/animate-ui/icons/hugeicons/more-horizontal";
import { MoreVertical } from "@/components/animate-ui/icons/hugeicons/more-vertical";
import { PanelLeft } from "@/components/animate-ui/icons/hugeicons/panel-left";
import { Pause } from "@/components/animate-ui/icons/hugeicons/pause";
import { PencilEdit02 } from "@/components/animate-ui/icons/hugeicons/pencil-edit-02";
import { Pin } from "@/components/animate-ui/icons/hugeicons/pin";
import { PinOff } from "@/components/animate-ui/icons/hugeicons/pin-off";
import { Play } from "@/components/animate-ui/icons/hugeicons/play";
import { PlusSign } from "@/components/animate-ui/icons/hugeicons/plus-sign";
import { Refresh } from "@/components/animate-ui/icons/hugeicons/refresh";
import { Rocket01 } from "@/components/animate-ui/icons/hugeicons/rocket-01";
import { RotateCcw } from "@/components/animate-ui/icons/hugeicons/rotate-ccw";
import { Save } from "@/components/animate-ui/icons/hugeicons/save";
import { Search01 } from "@/components/animate-ui/icons/hugeicons/search-01";
import { SendHorizontal } from "@/components/animate-ui/icons/hugeicons/send-horizontal";
import { Settings02 } from "@/components/animate-ui/icons/hugeicons/settings-02";
import { Share03 } from "@/components/animate-ui/icons/hugeicons/share-03";
import { ShieldCheck } from "@/components/animate-ui/icons/hugeicons/shield-check";
import { SlidersHorizontal } from "@/components/animate-ui/icons/hugeicons/sliders-horizontal";
import { Sparkles } from "@/components/animate-ui/icons/hugeicons/sparkles";
import { SquareArrowOutDownRight } from "@/components/animate-ui/icons/hugeicons/square-arrow-out-down-right";
import { SquareArrowOutUpRight } from "@/components/animate-ui/icons/hugeicons/square-arrow-out-up-right";
import { SquareKanban } from "@/components/animate-ui/icons/hugeicons/square-kanban";
import { Star } from "@/components/animate-ui/icons/hugeicons/star";
import { Sun03 } from "@/components/animate-ui/icons/hugeicons/sun-03";
import { Target01 } from "@/components/animate-ui/icons/hugeicons/target-01";
import { ThumbsDown } from "@/components/animate-ui/icons/hugeicons/thumbs-down";
import { ThumbsUp } from "@/components/animate-ui/icons/hugeicons/thumbs-up";
import { TrendingDown } from "@/components/animate-ui/icons/hugeicons/trending-down";
import { TrendingUp } from "@/components/animate-ui/icons/hugeicons/trending-up";
import { TriangleAlert } from "@/components/animate-ui/icons/hugeicons/triangle-alert";
import { Trophy } from "@/components/animate-ui/icons/hugeicons/trophy";
import { Undo02 } from "@/components/animate-ui/icons/hugeicons/undo-02";
import { Upload01 } from "@/components/animate-ui/icons/hugeicons/upload-01";
import { UserRound } from "@/components/animate-ui/icons/hugeicons/user-round";
import { View } from "@/components/animate-ui/icons/hugeicons/view";
import { WandSparkles } from "@/components/animate-ui/icons/hugeicons/wand-sparkles";
import { WifiOff01 } from "@/components/animate-ui/icons/hugeicons/wifi-off-01";

// Lucide animated — only the glyphs Hugeicons ships no animated variant of.
import { ChevronDown } from "@/components/animate-ui/icons/chevron-down";
import { ChevronLeft } from "@/components/animate-ui/icons/chevron-left";
import { ChevronRight } from "@/components/animate-ui/icons/chevron-right";
import { Eye } from "@/components/animate-ui/icons/eye";
import { File } from "@/components/animate-ui/icons/file";
import { FileText } from "@/components/animate-ui/icons/file-text";
import { Image as ImageGlyph } from "@/components/animate-ui/icons/image";
import { NotebookPen } from "@/components/animate-ui/icons/notebook-pen";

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
 * The props the animated components share. Declared loosely on purpose: each
 * generated icon narrows `animation` to its own literal union, and a narrowed
 * optional prop is not assignable to a wider one under contravariance, so the
 * map stores them through `toIcon()` instead of fighting the variance.
 */
type AnimatedProps = {
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: React.CSSProperties;
  animate?: boolean;
  animation?: string;
  animateOnHover?: boolean;
  animateOnTap?: boolean;
  loop?: boolean;
  persistOnAnimateEnd?: boolean;
  role?: string;
  "aria-label"?: string;
  "aria-hidden"?: boolean;
};

type AnimatedComponent = React.ComponentType<AnimatedProps>;

/** One place that bridges the generated per-icon prop type to the map. */
const toIcon = (C: unknown) => C as AnimatedComponent;

const ANIMATED: Partial<Record<IconName, AnimatedComponent>> = {
  // navigation & views
  dashboard: toIcon(LayoutDashboard),
  coach: toIcon(Bot),
  // No animated `history` slug exists in either library, so this is the
  // counter-clockwise arrow the Hugeicons history glyph is drawn from —
  // animated, and the same silhouette as the static original.
  history: toIcon(Undo02),
  settings: toIcon(Settings02),
  help: toIcon(CircleQuestionMark),
  menu: toIcon(Menu01),
  panelLeft: toIcon(PanelLeft),
  // themes
  sun: toIcon(Sun03),
  moon: toIcon(Moon02),
  // actions
  add: toIcon(Add01),
  plus: toIcon(PlusSign),
  check: toIcon(Check),
  close: toIcon(Cancel01),
  search: toIcon(Search01),
  save: toIcon(Save),
  refresh: toIcon(Refresh),
  more: toIcon(MoreHorizontal),
  moreVertical: toIcon(MoreVertical),
  paste: toIcon(Clipboard),
  sparkles: toIcon(Sparkles),
  logout: toIcon(Logout01),
  copy: toIcon(Copy01),
  share: toIcon(Share03),
  edit: toIcon(PencilEdit02),
  view: toIcon(View),
  filter: toIcon(FilterHorizontal),
  sliders: toIcon(SlidersHorizontal),
  play: toIcon(Play),
  pause: toIcon(Pause),
  send: toIcon(SendHorizontal),
  mic: toIcon(Mic),
  wand: toIcon(WandSparkles),
  thumbsUp: toIcon(ThumbsUp),
  thumbsDown: toIcon(ThumbsDown),
  // data & files
  download: toIcon(Download01),
  upload: toIcon(Upload01),
  file: toIcon(File),
  fileText: toIcon(FileText),
  image: toIcon(ImageGlyph),
  report: toIcon(ChartBarIncreasing),
  trash: toIcon(Delete02),
  clipboard: toIcon(Clipboard),
  clipboardList: toIcon(ClipboardList),
  listChecks: toIcon(ClipboardCheck),
  bookmark: toIcon(Bookmark),
  pin: toIcon(Pin),
  pinOff: toIcon(PinOff),
  flag: toIcon(Flag),
  folder: toIcon(FolderOpen),
  // concepts
  target: toIcon(Target01),
  notebookPen: toIcon(NotebookPen),
  trend: toIcon(TrendingUp),
  trendDown: toIcon(TrendingDown),
  clock: toIcon(Clock01),
  timer: toIcon(Clock02),
  hourglass: toIcon(Hourglass),
  bell: toIcon(BellRing),
  bellRing: toIcon(BellRing),
  calendar: toIcon(Calendar),
  calendarPlus: toIcon(CalendarPlus),
  calendarCheck: toIcon(CalendarCheck),
  todayPlan: toIcon(CalendarClock),
  award: toIcon(Trophy),
  layers: toIcon(Layers01),
  shield: toIcon(ShieldCheck),
  user: toIcon(UserRound),
  fire: toIcon(Flame),
  activity: toIcon(Activity01),
  trophy: toIcon(Trophy),
  gauge: toIcon(Gauge),
  compass: toIcon(Compass),
  rocket: toIcon(Rocket01),
  flash: toIcon(Flash),
  star: toIcon(Star),
  chart: toIcon(ChartColumn),
  chartLine: toIcon(ChartLine),
  kanban: toIcon(SquareKanban),
  list: toIcon(List),
  key: toIcon(Key01),
  lock: toIcon(LockKeyhole),
  mail: toIcon(Mail01),
  fingerprint: toIcon(FingerPrint),
  battery: toIcon(BatteryMedium01),
  globe: toIcon(Globe02),
  wifiOff: toIcon(WifiOff01),
  eye: toIcon(Eye),
  eyeOff: toIcon(EyeOff),
  rotateCcw: toIcon(RotateCcw),
  // AI surfaces
  ai: toIcon(Sparkles),
  chat: toIcon(MessageSquareText),
  chatPlus: toIcon(MessageSquarePlus),
  paperclip: toIcon(Attachment01),
  // statuses
  success: toIcon(CircleCheckBig),
  warning: toIcon(TriangleAlert),
  danger: toIcon(CircleX),
  info: toIcon(Info),
  loading: toIcon(Loading03),
  // directions
  arrowLeft: toIcon(ArrowLeft01),
  arrowRight: toIcon(ArrowRight01),
  arrowUp: toIcon(ArrowUp01),
  arrowDown: toIcon(ArrowDown01),
  arrowUpRight: toIcon(SquareArrowOutUpRight),
  arrowDownRight: toIcon(SquareArrowOutDownRight),
  minus: toIcon(MinusSign),
  chevronRight: toIcon(ChevronRight),
  chevronDown: toIcon(ChevronDown),
  chevronLeft: toIcon(ChevronLeft),
  // subjects
  ga: toIcon(Globe02),
  computer: toIcon(ComputerTerminal01),
};

const STATIC_COMPONENTS: Partial<
  Record<IconName, React.ComponentType<AICanvasIconProps>>
> = {
  compare: GitCompare,
  storage: Database,
};

/*
 * Hugeicons static fallbacks for names with no animated slug. Comparison and
 * storage use the AI Canvas line components in `STATIC_COMPONENTS` above.
 *
 *   book/english no `book` animated variant (use `notebookPen` where an
 *                authored plan is meant — that one IS animated)
 *   quant        no `calculator` animated variant
 *   reasoning    no `brain` animated variant
 *   fileCheck    only `file-check` exists uninstalled; static is equivalent
 *   fileCode     no `file-code` animated variant
 *   cornerDownLeft / wrapText / stop / ban / circleSlash
 *                no animated variants at all
 */
const STATIC_FALLBACKS: Partial<Record<IconName, IconSvgElement>> = {
  book: Book01Icon,
  english: Book01Icon,
  quant: Calculator01Icon,
  reasoning: Brain01Icon,
  fileCheck: FileCheckIcon,
  fileCode: FileCodeIcon,
  cornerDownLeft: CornerDownLeftIcon,
  wrapText: TextWrapIcon,
  stop: SquareIcon,
  ban: BanIcon,
  circleSlash: CircleSlashIcon,
  // Cloud storage has no animated slug in either registry; the static glyph
  // keeps the nav row, the + menu and the picker on one symbol.
  cloud: CloudIcon,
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

/** Names that always run their loop instead of waiting for a pointer. */
const ALWAYS_ANIMATING: ReadonlySet<IconName> = new Set<IconName>(["loading"]);

/**
 * The one icon component. Animated on hover and on tap by default; pass
 * `animated={false}` for a surface where motion would be wrong, and
 * `active` for the selected state of a toggle or tab (the glyph plays once
 * and stays in its filled end state, mirroring Hairline's outline → solid).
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
  // `useAnimateIconContext()` always returns an object; its `controls` is
  // undefined unless a parent AnimateIcon is providing them.
  const parent = useAnimateIconContext();
  const color = TONE_COLOR[tone];
  // `tone="current"` must stay absent, not `color: currentColor`: an inline
  // colour would beat the caller's `text-*` class and re-inherit from the
  // parent instead.
  const toneStyle = tone === "current" ? undefined : { color };
  const cls = `shrink-0 ${className}`.trim();
  const a11y = title
    ? ({ role: "img", "aria-label": title } as const)
    : ({ "aria-hidden": true } as const);

  const Animated = ANIMATED[name];
  if (Animated) {
    // `animated={false}` restates the SAME glyph with every trigger off — it
    // must not fall through to the static map, which has no entry for an
    // animated name and would paint a different icon.
    const still = !animated;
    const loopOnly = animated && ALWAYS_ANIMATING.has(name);

    // When a parent AnimateIcon owns the gesture (a sidebar row, a Button, a
    // palette row), the icon must pass NO trigger prop at all: IconWrapper
    // then re-provides the inherited context and draws the glyph on the
    // parent's controls, so hovering anywhere in the row animates it. Passing
    // our own trigger would nest a second AnimateIcon and shrink the surface
    // back to the glyph's own 16px box.
    //
    // `animated={false}`, `loading` and `active` are states rather than
    // gestures, so they keep their own controls and override the parent.
    const drivenByParent = parent.controls !== undefined;
    const ownsTrigger = still || loopOnly || active !== undefined;

    const hover = ownsTrigger
      ? still || loopOnly
        ? false
        : (animateOnHover ?? true)
      : drivenByParent
        ? undefined
        : (animateOnHover ?? true);
    const tap = ownsTrigger
      ? still || loopOnly
        ? false
        : (animateOnTap ?? true)
      : drivenByParent
        ? undefined
        : (animateOnTap ?? true);

    return (
      <Animated
        size={size}
        strokeWidth={strokeWidth}
        className={cls}
        style={{ ...style, ...toneStyle }}
        // `active` persists its end state only while it is on, so toggling the
        // control off returns the glyph to rest instead of freezing it filled.
        animate={still ? false : (active ?? (loopOnly ? true : undefined))}
        persistOnAnimateEnd={still || active === undefined ? undefined : active}
        animateOnHover={hover}
        animateOnTap={tap}
        loop={loopOnly ? true : undefined}
        {...a11y}
      />
    );
  }

  const StaticComponent = STATIC_COMPONENTS[name];
  if (StaticComponent) {
    return (
      <StaticComponent
        size={size}
        className={cls}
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
      className={cls}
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
