import { usePoeninja } from "@/web/background/Prices";

export interface CurrencyPrice {
  refName: string;
  amount: string;
}

const CURRENCIES = ["Exalted Orb", "Chaos Orb", "Divine Orb"];

/** Price of one item in Divine Orbs, or `null` when it is unknown. */
export function craftingItemPrice(refName: string): number | null {
  return findPrice(refName)?.primaryValue ?? null;
}

/** Price of one item in each main currency, without those of unknown value. */
export function pricesByCurrency(
  refName: string,
  priceOf: (refName: string) => number | null = craftingItemPrice,
): CurrencyPrice[] {
  const price = priceOf(refName);
  if (price === null) return [];
  return CURRENCIES.flatMap((currency) => {
    const value = currency === "Divine Orb" ? 1 : priceOf(currency);
    return value
      ? [{ refName: currency, amount: formatAmount(price / value) }]
      : [];
  });
}

export function formatAmount(amount: number): string {
  if (amount >= 10) return String(Math.round(amount));
  return String(Number(amount.toPrecision(2)));
}

const TRADED_FOR: Record<string, string | undefined> = {
  exalted: "Exalted Orb",
  chaos: "Chaos Orb",
  divine: "Divine Orb",
};

/** The currency with the most trades on the exchange for this item. */
export function mostTradedCurrency(refName: string): string | undefined {
  const price = findPrice(refName);
  if (!price || !("maxVolumeCurrency" in price)) return undefined;
  return TRADED_FOR[String(price.maxVolumeCurrency)];
}

function findPrice(refName: string) {
  const { findPriceByQuery, initialLoading } = usePoeninja();
  // also makes callers rerun after a refresh, the price list is not reactive
  if (initialLoading()) return null;
  return findPriceByQuery({ ns: "ITEM", name: refName, variant: undefined });
}
