import { ACCESSORY, ARMOUR, ItemCategory, WEAPON } from "@/parser/meta";

/** Classes whose crafted rares can reach Divine prices. */
export const FLIP_CATEGORIES: ReadonlySet<string> = new Set([
  ...WEAPON,
  ...ARMOUR,
  ...ACCESSORY,
  ItemCategory.Quiver,
]);

/** Flasks and charms take affixes too, but never become rare. */
export const AFFIX_CATEGORIES: ReadonlySet<string> = new Set([
  ...FLIP_CATEGORIES,
  ItemCategory.Flask,
  ItemCategory.Charm,
]);

/** A starting guess, not a game rule: tune it to what sells. */
export const MIN_ITEM_LEVEL = 75;

/** What counts as a quick win, in Divine Orbs. */
export const QUICK_WIN_PRICE = 1;

/** Below this chance a craft is a gamble, whatever it could sell for. */
export const QUICK_WIN_CHANCE = 0.05;
