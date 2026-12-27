import type {
  FlipItemSnapshot,
  FlipModSnapshot,
  FlipOption,
} from "../../../ipc/types";
import {
  type Lord,
  LORDS,
  lordOdds,
  normalOdds,
  type Odds,
  openPool,
  revealHits,
  type Side,
} from "./affix-pools";
import { ITEM_CLASSES, type ItemClassRules } from "./item-classes";
import { JACKPOTS } from "./jackpots";

/** Tier 1 is the best tier in the item text. */
const STRONG_TIER = 2;
const MIN_STRONG_AFFIXES = 2;
/** More would leave no room for the hits in a trade search. */
const MAX_KEPT_AFFIXES = 4;
const AFFIXES_PER_SIDE = 3;
const REVEALED_AFFIXES = 3;
/** Greater Regal and Greater Exalted Orbs share this minimum modifier level. */
const GREATER_ORB_MIN_LEVEL = 35;

const LORD_OMENS: Record<Lord, string> = {
  Ulaman: "Omen of the Sovereign",
  Amanamu: "Omen of the Liege",
  Kurgal: "Omen of the Blackblooded",
};

const LORD_RESISTANCES = [
  "#% to Fire and Chaos Resistances",
  "#% to Cold and Chaos Resistances",
  "#% to Lightning and Chaos Resistances",
];

const FINISH = "Price check again and list it";

/** `null`: the rules cannot judge this item. Empty: not worth crafting. */
export function findOptions(item: FlipItemSnapshot): FlipOption[] | null {
  const rules = item.category ? ITEM_CLASSES[item.category] : undefined;
  if (!rules) return null;

  const wanted = [
    JACKPOTS[item.category!] ?? [],
    [...rules.valued, ...LORD_RESISTANCES],
  ];

  // already paid for, so even a weak item should be revealed before selling
  const unrevealed = item.mods.find((mod) => mod.type === "veiled");
  if (unrevealed) {
    const side = unrevealed.generation as Side;
    return [
      {
        steps: [
          "Reveal at the Well of Souls and pick one of the affixes below",
          "If none show up, pick the best one there",
          FINISH,
        ],
        hits: revealHits(openPool(item, new Set([side])), wanted),
        chance: null,
      },
    ];
  }

  const affixes = affixesOf(item);
  // the parser could not read an affix, it may be the best one
  if (affixes.some((mod) => mod.stats.length === 0)) return null;

  const strong = affixes.filter((mod) => isStrong(mod, rules));
  if (strong.length < (rules.minStrongAffixes ?? MIN_STRONG_AFFIXES)) return [];
  const { required } = rules;
  if (required && !strong.some((mod) => hasStat(mod, required))) return [];

  const isMagic = item.rarity === "Magic";
  if (!isMagic && item.rarity !== "Rare") return [];

  const sides = openSides(item, affixes, isMagic);
  if (!sides.size) return [];

  const pool = openPool(item, sides);
  const isDesecrated = affixes.some((mod) => mod.type === "desecrated");

  const options: FlipOption[] = [
    {
      steps: [
        (isMagic ? "Use a Greater Regal Orb" : "Use a Greater Exalted Orb") +
          (isDesecrated ? " (it is already desecrated)" : ""),
        FINISH,
      ],
      ...normalOdds(pool, wanted, GREATER_ORB_MIN_LEVEL),
    },
  ];

  if (pool.some((affix) => affix.lord) && !isDesecrated) {
    const normal = normalOdds(pool, wanted);
    const oneOf = (reveals: number): Odds => ({
      hits: normal.hits,
      chance: 1 - (1 - normal.chance) ** reveals,
    });
    const desecrate = (odds: Odds, omen?: string): FlipOption => ({
      steps: [
        ...(isMagic ? ["Use a Greater Regal Orb to make it Rare"] : []),
        ...(omen ? [`Activate ${omen}`] : []),
        `Desecrate with a Preserved ${rules.bone}`,
        "Reveal at the Well of Souls and pick the best of 3 affixes",
        FINISH,
      ],
      ...odds,
    });

    const lordOptions = LORDS.filter(() => rules.hasLordOmens)
      .map((lord) => ({
        ...desecrate(lordOdds(pool, wanted, lord), LORD_OMENS[lord]),
        // the omen guarantees one affix, the others are assumed to be normal
        bonus: oneOf(REVEALED_AFFIXES - 1),
      }))
      .filter((option) => option.hits.length);
    // without a lord's affix worth aiming for, an omen would waste a reveal
    options.push(
      ...(lordOptions.length
        ? lordOptions
        : [desecrate(oneOf(REVEALED_AFFIXES))]),
    );
  }

  return options.filter((option) => option.hits.length);
}

/** The top-tier useful affixes, which set the price before crafting. */
export function strongAffixes(item: FlipItemSnapshot): string[] {
  const rules = item.category ? ITEM_CLASSES[item.category] : undefined;
  if (!rules) return [];
  const strong = affixesOf(item).filter((mod) => isStrong(mod, rules));
  return [...rules.valued]
    .filter((ref) => strong.some((mod) => hasStat(mod, ref)))
    .slice(0, MAX_KEPT_AFFIXES);
}

function affixesOf(item: FlipItemSnapshot) {
  return item.mods.filter(
    (mod) => mod.generation === "prefix" || mod.generation === "suffix",
  );
}

function openSides(
  item: FlipItemSnapshot,
  affixes: FlipModSnapshot[],
  isMagic: boolean,
): Set<Side> {
  // a Magic item reports the slots of its own rarity, not those of a Rare
  const open = (side: Side) =>
    isMagic
      ? affixes.filter((mod) => mod.generation === side).length <
        AFFIXES_PER_SIDE
      : (side === "prefix" ? item.openPrefixes : item.openSuffixes) > 0;
  return new Set((["prefix", "suffix"] as const).filter(open));
}

function hasStat(mod: FlipModSnapshot, ref: string) {
  return mod.stats.some((stat) => stat.ref === ref);
}

function isStrong(mod: FlipModSnapshot, rules: ItemClassRules) {
  return (
    mod.tier !== null &&
    mod.tier <= STRONG_TIER &&
    mod.stats.some((stat) => rules.valued.has(stat.ref))
  );
}
