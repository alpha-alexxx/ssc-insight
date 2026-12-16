"use client";

import * as React from "react";

export type ResolvedButtonSize = "xs" | "sm" | "md" | "lg";
export type RequestedButtonSize = "auto" | ResolvedButtonSize;

const ButtonSizeContext = React.createContext<ResolvedButtonSize>("md");

export function ButtonSizeProvider({
  size,
  children,
}: {
  size: ResolvedButtonSize;
  children: React.ReactNode;
}) {
  return <ButtonSizeContext value={size}>{children}</ButtonSizeContext>;
}

export function useButtonSize(): ResolvedButtonSize {
  return React.use(ButtonSizeContext);
}

export function resolveButtonSize(
  requested: RequestedButtonSize,
  inherited: ResolvedButtonSize,
): ResolvedButtonSize {
  return requested === "auto" ? inherited : requested;
}
