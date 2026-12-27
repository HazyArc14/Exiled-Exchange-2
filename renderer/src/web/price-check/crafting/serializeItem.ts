import type { FlipItemSnapshot, FlipModSnapshot } from "@ipc/types";
import type { ParsedItem } from "@/parser";
import { statSourcesTotal } from "@/parser/modifiers";
import { explicitModifierCount } from "../filters/common";
import { itemMaxModifiersBySlot } from "../filters/create-stat-filters";
import { ItemHasEmptyModifier } from "../filters/interfaces";

export function serializeItem(item: ParsedItem): FlipItemSnapshot {
  const { prefixes, suffixes } = explicitModifierCount(item);
  const max = itemMaxModifiersBySlot(
    item,
    item.statsByType.map((calc) => ({
      statRef: calc.stat.ref,
      roll: statSourcesTotal(calc.sources),
    })),
  );

  return {
    category: item.category ?? null,
    rarity: item.rarity ?? null,
    itemLevel: item.itemLevel ?? null,
    corrupted: Boolean(item.isCorrupted),
    mirrored: Boolean(item.isMirrored),
    sanctified: Boolean(item.isSanctified),
    unmodifiable: Boolean(item.isUnmodifiable),
    unidentified: item.isUnidentified,
    openPrefixes: Math.max(0, max[ItemHasEmptyModifier.Prefix] - prefixes),
    openSuffixes: Math.max(0, max[ItemHasEmptyModifier.Suffix] - suffixes),
    defences: [
      item.armourAR && "str",
      item.armourEV && "dex",
      item.armourES && "int",
    ]
      .filter(Boolean)
      .join("_"),
    mods: item.newMods.map(({ info, stats }): FlipModSnapshot => ({
      type: info.type,
      generation: info.generation ?? null,
      tier: info.tier ?? null,
      stats: stats.map(({ stat }) => ({ ref: stat.ref })),
    })),
  };
}
