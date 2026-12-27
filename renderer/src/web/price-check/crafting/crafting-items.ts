import type { FlipHit } from "@ipc/types";

/** Items the crafting steps can name, by `refName`. */
export const CRAFTING_ITEMS = [
  "Greater Exalted Orb",
  "Greater Regal Orb",
  "Omen of the Blackblooded",
  "Omen of the Liege",
  "Omen of the Sovereign",
  "Preserved Collarbone",
  "Preserved Jawbone",
  "Preserved Rib",
];

const ITEM_NAMES = CRAFTING_ITEMS.join("|");
const ITEM_NAME = new RegExp(`(${ITEM_NAMES})`, "g");

export interface StepPart {
  text: string;
  refName?: string;
}

export function splitStep(step: string): StepPart[] {
  const parts: StepPart[] = [];
  let end = 0;
  for (const match of step.matchAll(ITEM_NAME)) {
    if (match.index > end) parts.push({ text: step.slice(end, match.index) });
    parts.push({ text: match[0], refName: match[1] });
    end = match.index + match[0].length;
  }
  if (end < step.length) parts.push({ text: step.slice(end) });
  return parts;
}

/** Divine cost of every item in the steps, or `null` if any price is unknown. */
export function craftingCost(
  steps: string[],
  priceOf: (refName: string) => number | null,
): number | null {
  let total = 0;
  for (const step of steps) {
    for (const [, refName] of step.matchAll(ITEM_NAME)) {
      const price = priceOf(refName);
      if (price === null) return null;
      total += price;
    }
  }
  return total;
}

/** Shows a roll as in the item text, "# to Spirit" at 30 as "+30 to Spirit". */
export function hitText({ ref, min }: FlipHit): string {
  // "Adds # to # Fire Damage" has two rolls, one number would mislead
  if (min === null || /# to #/.test(ref)) return ref.replace("# to # ", "");
  return ref.replace("#", /^#%? to /.test(ref) ? `+${min}` : String(min));
}
