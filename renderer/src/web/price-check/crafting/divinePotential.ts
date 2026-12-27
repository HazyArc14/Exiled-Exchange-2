import type { FlipHit } from "@ipc/types";
import type { ParsedItem } from "@/parser";
import { STAT_BY_REF_V2 } from "@/assets/data";
import { propAt20Quality, QUALITY_STATS } from "@/parser/calc-q20";
import { statSourcesTotal } from "@/parser/modifiers";
import { AppConfig } from "@/web/Config";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import {
  CATEGORY_TO_TRADE_ID,
  requestResults,
  requestTradeResultList,
  type TradeRequest,
} from "../trade/pathofexile-trade";
import { RATE_LIMIT_RULES } from "../trade/common";
import { getCurrencyDetailsId } from "../trends/getDetailsId";

/** The trade site rejects bigger queries as "too complex" when logged out. */
const MAX_STAT_FILTERS = 10;
const ROLL_TOLERANCE = 0.9;
const LISTINGS_TO_PRICE = 10;
/** Fewer are likely to be a few hopeful sellers, not a market price. */
const MIN_LISTINGS = 5;
const PRICE_TTL_MS = 30 * 60 * 1000;

const priceCache = new Map<string, MarketPrice & { at: number }>();

/**
 * Divine price that should sell quickly, from the cheapest listings with every
 * `keep` affix and, when given, one of `hits`. When those are too rare, one
 * `keep` affix may be missing, or all but one if need be. `null` when there are
 * no listings at all. Rejects once `signal` aborts.
 */
export async function fetchDivinePrice(
  item: ParsedItem,
  keepRefs: string[],
  hits: FlipHit[] = [],
  signal?: AbortSignal,
): Promise<number | null> {
  const counted = weaponDamage(item)?.refs ?? [];
  const keep = keepRefs.filter((ref) => !counted.includes(ref));
  const exact = await priceOf(createPotentialQuery(item, keep, hits), signal);
  if (exact.listings >= MIN_LISTINGS || keep.length < 2) return exact.price;

  const minKept = new Set([keep.length - 1, 1]);
  for (const min of minKept) {
    const { price } = await priceOf(
      createPotentialQuery(item, keep, hits, min),
      signal,
    );
    if (price !== null) return price;
  }
  return exact.price;
}

const ELEMENTAL_DAMAGE = [
  "Adds # to # Fire Damage",
  "Adds # to # Cold Damage",
  "Adds # to # Lightning Damage",
];

/** Buyers compare weapons by damage per second, not by the affixes behind it. */
function weaponDamage(item: ParsedItem) {
  if (!item.weaponAS) return null;
  const { flat, incr } = QUALITY_STATS.PHYSICAL_DAMAGE;
  const physical =
    propAt20Quality(item.weaponPHYSICAL ?? 0, { flat, incr }, item).roll.value *
    item.weaponAS;
  const elemental = (item.weaponELEMENTAL ?? 0) * item.weaponAS;
  if (!physical && !elemental) return null;

  const min = (dps: number) => ({ min: Math.floor(dps * ROLL_TOLERANCE) });
  return physical > elemental
    ? { filters: { pdps: min(physical) }, refs: [...flat, ...incr] }
    : {
        filters: { dps: min(physical + elemental) },
        refs: [...flat, ...incr, ...ELEMENTAL_DAMAGE],
      };
}

interface MarketPrice {
  price: number | null;
  listings: number;
}

async function priceOf(
  query: TradeRequest | null,
  signal?: AbortSignal,
): Promise<MarketPrice> {
  const league = useLeagues().selectedId.value;
  if (!league || !query) return { price: null, listings: 0 };

  const key = JSON.stringify([league, query]);
  const cached = priceCache.get(key);
  if (cached && Date.now() - cached.at < PRICE_TTL_MS) return cached;

  await waitForSpareSearch(signal);
  const found = await searchPrice(query, league);
  priceCache.set(key, { ...found, at: Date.now() });
  return found;
}

/** Leaves a third of every rate limit to the user's own price checks. */
async function waitForSpareSearch(signal?: AbortSignal) {
  const isBusy = () =>
    [...RATE_LIMIT_RULES.SEARCH, ...RATE_LIMIT_RULES.FETCH].some(
      ({ available, max }) => available <= Math.floor(max / 3),
    );
  signal?.throwIfAborted();
  while (isBusy()) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    signal?.throwIfAborted();
  }
}

async function searchPrice(
  query: TradeRequest,
  league: string,
): Promise<MarketPrice> {
  const search = await requestTradeResultList(query, league);
  if (!search.result.length) return { price: null, listings: 0 };

  const listings = await requestResults(
    search.id,
    search.result.slice(0, LISTINGS_TO_PRICE),
    { accountName: AppConfig().accountName },
  );
  const prices = listings
    .map((listing) => toDivine(listing.priceCurrency, listing.priceAmount))
    .filter((price) => price !== null);
  if (!prices.length) throw new Error("No exchange rates to price listings");
  return { price: quickSalePrice(prices), listings: prices.length };
}

export function createPotentialQuery(
  item: ParsedItem,
  keepRefs: string[],
  hits: FlipHit[],
  minKept?: number,
): TradeRequest | null {
  const category = item.category && CATEGORY_TO_TRADE_ID.get(item.category);
  if (!category) return null;

  const keep = item.statsByType
    .filter((calc) => keepRefs.includes(calc.stat.ref))
    .flatMap((calc) => {
      const id = calc.stat.trade.ids.explicit?.[0];
      if (!id) return [];
      const total = statSourcesTotal(calc.sources);
      return [
        {
          id,
          value: total && { min: Math.floor(total.value * ROLL_TOLERANCE) },
        },
      ];
    });
  const damage = weaponDamage(item);
  if (!keep.length && !damage) return null;

  const addOneOf = hits
    .flatMap((hit) =>
      tradeIds(hit).map((id) => ({
        id,
        value: hit.min === null ? undefined : { min: hit.min },
      })),
    )
    .slice(0, MAX_STAT_FILTERS - keep.length);

  const { listingType } = AppConfig<PriceCheckWidget>("price-check")!;
  return {
    query: {
      status: {
        option: listingType === "onlineleague" ? "securable" : listingType,
      },
      stats: [
        minKept
          ? { type: "count", value: { min: minKept }, filters: keep }
          : { type: "and", filters: keep },
        ...(addOneOf.length
          ? [{ type: "count" as const, value: { min: 1 }, filters: addOneOf }]
          : []),
      ],
      filters: {
        type_filters: {
          filters: {
            category: { option: category },
            rarity: { option: "nonunique" },
          },
        },
        ...(damage && { equipment_filters: { filters: damage.filters } }),
        misc_filters: { filters: { corrupted: { option: "false" } } },
      },
    },
    sort: { price: "asc" },
  };
}

function tradeIds({ ref, desecrated }: FlipHit): string[] {
  const entry = STAT_BY_REF_V2(ref);
  if (!entry) return [];
  const stats = "stats" in entry ? entry.stats : [entry];
  return stats
    .filter((stat) => stat.ref === ref)
    .flatMap(({ trade: { ids } }) => [
      ...(ids.explicit ?? []),
      ...(desecrated ? (ids.desecrated ?? []) : []),
    ]);
}

function toDivine(currency: string, amount: number): number | null {
  if (currency === "divine") return amount;
  const price = usePoeninja().findPriceByQuery(getCurrencyDetailsId(currency));
  return price && price.primaryValue * amount;
}

/** The lower quartile: near the bottom, but above a bait listing or two. */
function quickSalePrice(prices: number[]): number {
  const sorted = prices.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 4)];
}
