import type { FlipOption } from "@ipc/types";
import { QUICK_WIN_CHANCE, QUICK_WIN_PRICE } from "./flip-rules";

export interface PricedOption extends FlipOption {
  /** Divine cost of the materials, `null` when a price is unknown. */
  cost: number | null;
  /** Divine price after a hit, `null` when nothing similar is listed. */
  price: number | null;
  /** Divine price after hitting `bonus` instead. */
  bonusPrice: number | null;
}

/**
 * Leaves out crafts that lose money on average. Quick wins come first, then
 * the biggest return for each Divine spent, then those without a price or chance.
 */
export function rankOptions(
  options: PricedOption[],
  currentPrice: number | null,
): PricedOption[] {
  return options
    .flatMap((option) => {
      const { cost, price, chance } = option;
      if (cost === null) return [];
      if (price === null || chance === null) {
        return [{ option, isQuickWin: false, returnRate: 0 }];
      }
      const gainAt = (sale: number | null) =>
        Math.max(0, (sale ?? 0) - (currentPrice ?? 0));
      const gain =
        chance * gainAt(price) +
        (1 - chance) * (option.bonus?.chance ?? 0) * gainAt(option.bonusPrice);
      if (gain <= cost) return [];
      const isQuickWin = price >= QUICK_WIN_PRICE && chance >= QUICK_WIN_CHANCE;
      return [{ option, isQuickWin, returnRate: gain / cost }];
    })
    .sort(
      (a, b) =>
        Number(b.isQuickWin) - Number(a.isQuickWin) ||
        b.returnRate - a.returnRate,
    )
    .map(({ option }) => option);
}
