export const STARTER_TAGS = ["Study", "Reflection", "Wins", "Challenges", "Rest"] as const;

export type TemplateInsertion = {
  cursor: number;
  value: string;
};

/**
 * Append a template as one editable insertion.
 *
 * Existing prose is never normalised. The function adds only the line breaks
 * needed to separate it from the template. The returned cursor is the first
 * blank line inside the template, so applying a template leaves the writer in
 * the place where the first answer belongs.
 */
export function insertTemplate(current: string, template: string): TemplateInsertion {
  const firstBlank = template.indexOf("\n\n");
  const localCursor = firstBlank === -1 ? template.length : firstBlank + 2;
  if (!current.trim()) {
    return { value: template, cursor: localCursor };
  }
  const trailingBreaks = current.match(/\n*$/)?.[0].length ?? 0;
  const separator = "\n".repeat(Math.max(0, 2 - trailingBreaks));
  return {
    value: current + separator + template,
    cursor: current.length + separator.length + localCursor,
  };
}
