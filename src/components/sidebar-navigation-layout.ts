import styles from "./sidebar-navigation-layout.module.css";

export const SIDEBAR_NAVIGATION = {
  desktopRowHeight: "h-6",
  mobileRowHeight: "h-8",
  collapsedControl: "size-6",
  mobileTouchTarget: styles.mobileTouchTarget,
  railSlot: styles.railSlot,
  iconSlot: styles.iconSlot,
} as const;
