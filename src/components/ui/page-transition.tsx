"use client";

import * as React from "react";
import { ViewTransition } from "react";

export const ROUTE_FORWARD = "route-forward";
export const ROUTE_BACK = "route-back";
export const ROUTE_FADE = "route-fade";

export type RouteTransitionType = typeof ROUTE_FORWARD | typeof ROUTE_BACK | typeof ROUTE_FADE;

const enter: Record<RouteTransitionType | "default", string> = {
  [ROUTE_FORWARD]: ROUTE_FORWARD,
  [ROUTE_BACK]: ROUTE_BACK,
  [ROUTE_FADE]: ROUTE_FADE,
  default: ROUTE_FADE,
};

const exit = enter;

/**
 * Phone-only route choreography. The wrapper renders no DOM; React View
 * Transitions snapshot the wrapped page content as one group while layouts
 * outside this boundary keep headers, sidebars and corner controls fixed.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={enter} exit={exit} update={enter} default="none">
      {children}
    </ViewTransition>
  );
}
