import { describe, expect, it } from "vitest";
import { cn } from "./class-names";

describe("cn", () => {
  it("keeps Ask font-size utilities alongside semantic text colours", () => {
    expect(cn("text-ask leading-[1.72] text-foreground")).toBe(
      "text-ask leading-[1.72] text-foreground",
    );
    expect(cn("text-ask-display font-semibold text-foreground")).toBe(
      "text-ask-display font-semibold text-foreground",
    );
  });

  it("still resolves the named spacing scale", () => {
    expect(cn("gap-related", "gap-attached")).toBe("gap-attached");
  });
});
