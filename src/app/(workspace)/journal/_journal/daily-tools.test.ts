import { describe, expect, it } from "vitest";
import { journalContentSchema } from "@/features/journal/core";
import { insertTemplate } from "./daily-tools";

const template = "## What happened?\n\n\n## What matters?\n\n";

describe("insertTemplate", () => {
  it("replaces an empty page with the template and points at the first answer", () => {
    expect(insertTemplate(" \n", template)).toEqual({
      value: template,
      cursor: "## What happened?\n\n".length,
    });
  });

  it("preserves writing and adds one blank line before the template", () => {
    for (const current of ["Today", "Today\n", "Today\n\n"]) {
      expect(insertTemplate(current, template).value).toBe("Today\n\n" + template);
    }
    expect(insertTemplate("Today\n\n\n", template).value).toBe("Today\n\n\n" + template);
  });

  it("does not change a page when the resulting document exceeds the stored limit", () => {
    const full = "x".repeat(20_000);
    const next = insertTemplate(full, template);
    expect(journalContentSchema.shape.thoughts.safeParse(next.value).success).toBe(false);
    expect(full).toHaveLength(20_000);
  });
});
