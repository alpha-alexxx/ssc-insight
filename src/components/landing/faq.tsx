"use client";
import { FaqAccordion } from "@/components/faq-accordion";

/**
 * Questions, answered with the shipped behaviour rather than marketing.
 *
 * Hairline's FaqAccordion supplies the a11y contract: button headers with
 * `aria-expanded`/`aria-controls`, the answer regions, arrow-key movement
 * between questions, and one-open-at-a-time — the same contract the old Radix
 * accordion gave this section.
 */

import { FAQ_ITEMS } from "./faq-data";
export { FAQ_ITEMS } from "./faq-data";

export function Faq({ items = FAQ_ITEMS }: { items?: typeof FAQ_ITEMS } = {}) {
  return <FaqAccordion type="single" className="mt-0" items={items} />;
}
