import type { FlipHit, FlipItemSnapshot } from "../../../ipc/types";
import pools from "./affix-pools.json";

export type Side = "prefix" | "suffix";
export const LORDS = ["Ulaman", "Amanamu", "Kurgal"] as const;
export type Lord = (typeof LORDS)[number];

/** Copied from poe2db.tw in December 2026, `lord` marks Well of Souls affixes. */
type PoolRow = [
  side: Side,
  lord: Lord | null,
  families: string,
  refs: string[],
  tiers: Array<[level: number, weight: number, min: number | null]>,
];

export interface PoolAffix {
  lord: Lord | null;
  refs: string[];
  /** Best tier last. */
  tiers: Array<{ level: number; weight: number; min: number | null }>;
}

export interface Odds {
  hits: FlipHit[];
  chance: number;
}

const POOLS = pools as unknown as Record<string, PoolRow[] | undefined>;
const HIT_TIERS = 2;
const MAX_NORMAL_HITS = 4;
/** Each one takes two filters in a trade search. */
const MAX_LORD_HITS = 3;
const MAX_REVEAL_HITS = 6;

/** Affixes that can still roll on the open sides. */
export function openPool(
  item: FlipItemSnapshot,
  sides: ReadonlySet<Side>,
): PoolAffix[] {
  const category = item.category ?? "";
  const rows = POOLS[category] ?? POOLS[`${category}:${item.defences}`] ?? [];

  const taken = new Set(
    rows
      .filter(([side, , , refs]) =>
        item.mods.some(
          (mod) =>
            mod.generation === side &&
            mod.stats.length === refs.length &&
            mod.stats.every((stat) => refs.includes(stat.ref)),
        ),
      )
      .flatMap(([, , families]) => families.split("|")),
  );

  return rows.flatMap(([side, lord, families, refs, allTiers]) => {
    if (!sides.has(side)) return [];
    if (families.split("|").some((family) => taken.has(family))) return [];
    const tiers = allTiers
      .filter(([level]) => level <= (item.itemLevel ?? 0))
      .map(([level, weight, min]) => ({ level, weight, min }));
    return tiers.length ? [{ lord, refs, tiers }] : [];
  });
}

/** Odds of one random affix being a top tier of the first list that can roll. */
export function normalOdds(
  pool: PoolAffix[],
  wanted: ReadonlyArray<readonly string[]>,
  minLevel = 0,
): Odds {
  const affixes = pool
    .filter((affix) => !affix.lord)
    .map((affix) => ({
      ...affix,
      tiers: affix.tiers.filter((tier) => tier.level >= minLevel),
    }))
    .filter((affix) => affix.tiers.length);
  const hits = pickHits(affixes, wanted, MAX_NORMAL_HITS);

  const total = sum(affixes.flatMap((affix) => affix.tiers));
  const lucky = sum(hits.flatMap((affix) => affix.tiers.slice(-HIT_TIERS)));
  return { hits: hits.map(toHit), chance: total ? lucky / total : 0 };
}

/** Assumes a lord's affixes are equally likely, their weights are not public. */
export function lordOdds(
  pool: PoolAffix[],
  wanted: ReadonlyArray<readonly string[]>,
  lord: Lord,
): Odds {
  const affixes = pool.filter((affix) => affix.lord === lord);
  const hits = pickHits(affixes, wanted, MAX_LORD_HITS);
  return {
    hits: hits.map(toHit),
    chance: affixes.length ? hits.length / affixes.length : 0,
  };
}

/** What to pick at the Well of Souls when the omen that was used is unknown. */
export function revealHits(
  pool: PoolAffix[],
  wanted: ReadonlyArray<readonly string[]>,
): FlipHit[] {
  return pickHits(pool, wanted, MAX_REVEAL_HITS).map(toHit);
}

function pickHits(
  affixes: PoolAffix[],
  wanted: ReadonlyArray<readonly string[]>,
  max: number,
): PoolAffix[] {
  for (const refs of wanted) {
    const hits = refs.flatMap((ref) =>
      affixes
        .filter((affix) => affix.refs.length === 1 && affix.refs[0] === ref)
        .slice(0, 1),
    );
    if (hits.length) return hits.slice(0, max);
  }
  return [];
}

function toHit({ refs, lord, tiers }: PoolAffix): FlipHit {
  return {
    ref: refs[0],
    min: tiers.slice(-HIT_TIERS)[0].min,
    desecrated: lord !== null,
  };
}

function sum(tiers: PoolAffix["tiers"]) {
  return tiers.reduce((total, tier) => total + tier.weight, 0);
}
