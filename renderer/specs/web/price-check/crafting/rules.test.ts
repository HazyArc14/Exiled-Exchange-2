import { beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import type { FlipItemSnapshot, FlipModSnapshot } from "@ipc/types";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { ItemCategory } from "@/parser/meta";
import { FLIP_CATEGORIES } from "@/web/price-check/crafting/flip-rules";
import { serializeItem } from "@/web/price-check/crafting/serializeItem";
import { ITEM_CLASSES } from "../../../../../main/src/flip-advisor/item-classes";
import { JACKPOTS } from "../../../../../main/src/flip-advisor/jackpots";
import pools from "../../../../../main/src/flip-advisor/affix-pools.json";
import {
  findOptions,
  strongAffixes,
} from "../../../../../main/src/flip-advisor/rules";
import {
  ArmourHighValueRareItem,
  RareItem,
  WandRareItem,
} from "@specs/Parser/items";
import { setupTests } from "@specs/vitest.setup";

function readData(file: string) {
  return fs
    .readFileSync(
      path.resolve(__dirname, "../../../../public/data/en", file),
      "utf8",
    )
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function snapshot(text: string) {
  return serializeItem(parseClipboard(text)._unsafeUnwrap());
}

function affix(
  generation: "prefix" | "suffix",
  ref: string,
  tier = 1,
  type = "explicit",
): FlipModSnapshot {
  return {
    type,
    generation,
    tier,
    stats: [{ ref }],
  };
}

const LIFE = affix("prefix", "# to maximum Life");
const FIRE = affix("suffix", "#% to Fire Resistance");
const COLD = affix("suffix", "#% to Cold Resistance", 2);
const WEAK = affix("suffix", "#% to Lightning Resistance", 5);
const DESECRATED = affix("suffix", "#% to Chaos Resistance", 1, "desecrated");

function ring(
  mods: FlipModSnapshot[],
  overrides: Partial<FlipItemSnapshot> = {},
): FlipItemSnapshot {
  const count = (side: string) =>
    mods.filter((mod) => mod.generation === side).length;
  return {
    category: "Ring",
    rarity: "Rare",
    itemLevel: 82,
    corrupted: false,
    mirrored: false,
    sanctified: false,
    unmodifiable: false,
    unidentified: false,
    openPrefixes: 3 - count("prefix"),
    openSuffixes: 3 - count("suffix"),
    defences: "",
    mods,
    ...overrides,
  };
}

const LIFE_AND_SPIRIT = [LIFE, affix("prefix", "# to Spirit")];

// life and spirit T1, energy shield and fire resistance T3, one open suffix
const riftCollar = (overrides: Partial<FlipItemSnapshot> = {}) =>
  ring(
    [
      ...LIFE_AND_SPIRIT,
      affix("prefix", "# to maximum Energy Shield", 3),
      affix("suffix", "#% to Fire Resistance", 3),
      affix("suffix", "# Life Regeneration per second", 7),
    ],
    { category: "Amulet", ...overrides },
  );

const stepsOf = (item: FlipItemSnapshot) =>
  findOptions(item)!.map(({ steps }) => steps.join());

describe("rule data", () => {
  const refs = new Set(
    readData("stats.ndjson").flatMap((entry) =>
      (entry.stats ?? [entry]).map((stat: { ref: string }) => stat.ref),
    ),
  );

  it("only names stats that exist in the game data", () => {
    const used = [
      ...Object.values(ITEM_CLASSES).flatMap((rules) => [...rules.valued]),
      ...Object.values(JACKPOTS).flat(),
    ];
    expect(used.filter((ref) => !refs.has(ref))).toEqual([]);
  });

  it("has an affix pool for every item class", () => {
    const names = Object.keys(pools).map((name) => name.split(":")[0]);
    expect(new Set(names)).toEqual(new Set(Object.keys(ITEM_CLASSES)));
    expect(Object.keys(JACKPOTS).filter((c) => !ITEM_CLASSES[c])).toEqual([]);
  });

  it("only names item classes that exist and pass Stage A", () => {
    const categories = new Set<string>(Object.values(ItemCategory));
    for (const category of Object.keys(ITEM_CLASSES)) {
      expect(categories).toContain(category);
      expect(FLIP_CATEGORIES).toContain(category);
    }
  });
});

describe("findOptions", () => {
  it("offers a cheap exalt and one desecration for each lord", () => {
    const options = findOptions(riftCollar())!;
    expect(options.map(({ steps }) => steps.slice(0, -1))).toEqual([
      ["Use a Greater Exalted Orb"],
      ...["Sovereign", "Liege", "Blackblooded"].map((lord) => [
        `Activate Omen of the ${lord}`,
        "Desecrate with a Preserved Collarbone",
        "Reveal at the Well of Souls and pick the best of 3 affixes",
      ]),
    ]);
  });

  it("aims for the affix that sells, with its share of the lord's pool", () => {
    const sovereign = findOptions(riftCollar())![1];
    expect(sovereign.hits).toEqual([
      { ref: "# to Level of all Skills", min: 1, desecrated: true },
    ]);
    // Ulaman has six amulet suffixes
    expect(sovereign.chance).toBeCloseTo(1 / 6);
    // two more reveals beat the single roll of an exalt
    const exalt = findOptions(riftCollar())![0];
    expect(sovereign.bonus!.hits).toEqual(exalt.hits);
    expect(sovereign.bonus!.chance).toBeGreaterThan(exalt.chance!);
  });

  it("desecrates without an omen when no lord has a useful affix", () => {
    // the only open slot is a prefix, where Spirit is the affix to hit
    const woeMedallion = ring(
      [
        affix("prefix", "#% increased maximum Energy Shield", 2),
        affix("prefix", "# to maximum Mana", 2),
        affix("suffix", "#% increased Cast Speed"),
        affix("suffix", "#% to Chaos Resistance"),
        affix("suffix", "# to Level of all Trap Skills", 3),
      ],
      { category: "Amulet", itemLevel: 81 },
    );
    const [exalt, desecrate, ...others] = findOptions(woeMedallion)!;
    expect(others).toEqual([]);
    expect(desecrate.steps[0]).toBe("Desecrate with a Preserved Collarbone");
    expect(desecrate.hits).toEqual([
      { ref: "# to Spirit", min: 43, desecrated: false },
    ]);
    expect(desecrate.chance).toBeGreaterThan(exalt.chance!);
  });

  it("never aims for an affix that cannot be added", () => {
    const refs = findOptions(riftCollar())!.flatMap(({ hits }) =>
      hits.map((hit) => hit.ref),
    );
    // Spirit is a prefix and all prefixes are taken
    expect(refs).not.toContain("# to Spirit");

    const withLife = findOptions(ring([LIFE, FIRE, COLD]))!;
    for (const { hits } of withLife) {
      expect(hits.map((hit) => hit.ref)).not.toContain("# to maximum Life");
    }
  });

  it("respects the item level", () => {
    const exalt = (itemLevel: number) =>
      findOptions(riftCollar({ itemLevel }))![0].hits[0];
    expect(exalt(82)).toMatchObject({
      ref: "# to Level of all Spell Skills",
      min: 2,
    });
    expect(exalt(74).min).toBe(2);
    expect(findOptions(riftCollar({ itemLevel: 64 }))).toHaveLength(1);
  });

  it("gives every option a chance between 0 and 1", () => {
    for (const { chance } of findOptions(riftCollar())!) {
      expect(chance).toBeGreaterThan(0);
      expect(chance).toBeLessThan(1);
    }
  });

  it("does not desecrate twice", () => {
    const steps = stepsOf(ring([LIFE, FIRE, DESECRATED]));
    expect(steps).toHaveLength(1);
    expect(steps[0]).toContain("it is already desecrated");
  });

  const unrevealedWand = (side: "prefix" | "suffix") =>
    ring(
      [
        affix("prefix", "Gain #% of Damage as Extra Lightning Damage", 2),
        affix("prefix", "# to maximum Mana"),
        affix("suffix", "#% increased Critical Hit Chance for Spells"),
        affix("suffix", "Gain # Life per enemy killed"),
        { ...affix(side, ""), type: "veiled", tier: null, stats: [] },
      ],
      { category: "Wand", itemLevel: 81 },
    );

  it("says what to pick when a desecrated affix is not revealed yet", () => {
    const [reveal, ...others] = findOptions(unrevealedWand("prefix"))!;
    expect(others).toEqual([]);
    expect(reveal.steps[0]).toMatch(/^Reveal at the Well of Souls/);
    expect(reveal.chance).toBeNull();

    const refs = (side: "prefix" | "suffix") =>
      findOptions(unrevealedWand(side))![0].hits.map((hit) => hit.ref);
    const spellDamage = "#% more Spell Damage with Spells that cost Life";
    const area = "Spell Skills have #% increased Area of Effect";
    expect(refs("prefix")).toContain(spellDamage);
    expect(refs("prefix")).not.toContain(area);
    expect(refs("suffix")).toContain(area);
    expect(refs("suffix")).not.toContain(spellDamage);
  });

  it("never says to sell an unrevealed item, however weak", () => {
    const veiled = { ...affix("suffix", ""), type: "veiled", stats: [] };
    expect(findOptions(ring([WEAK, veiled]))).toHaveLength(1);
  });

  it("crafts a weapon whose damage comes from average affixes", () => {
    const crossbow = ring(
      [
        affix("prefix", "#% increased Physical Damage", 5),
        affix("prefix", "Adds # to # Physical Damage", 5),
        affix("prefix", "Adds # to # Lightning Damage", 6),
        affix("suffix", "#% increased Attack Speed"),
      ],
      { category: "Crossbow", itemLevel: 80 },
    );
    const chain = findOptions(crossbow)!.find(({ steps }) =>
      steps[0].includes("Sovereign"),
    )!;
    expect(chain.hits.map((hit) => hit.ref)).toEqual([
      "Attacks Chain an additional time",
    ]);
    expect(chain.chance).toBeCloseTo(1 / 3);
  });

  it("uses no lord omen on armour, where it has no effect", () => {
    const helmet = ring([LIFE, FIRE, COLD], {
      category: "Helmet",
      defences: "int",
    });
    const steps = stepsOf(helmet);
    expect(steps).toHaveLength(2);
    expect(steps[1]).toContain("Preserved Rib");
    expect(steps.join()).not.toContain("Omen");
  });

  it("makes a magic item rare before desecrating", () => {
    const magic = { rarity: "Magic", openPrefixes: 0, openSuffixes: 0 };
    const steps = stepsOf(ring([LIFE, FIRE], magic));
    expect(steps[0]).toContain("Greater Regal Orb");
    expect(steps[1]).toMatch(/^Use a Greater Regal Orb to make it Rare/);
    expect(findOptions(ring([LIFE, WEAK], magic))).toEqual([]);
  });

  it("rejects items without a base to build on", () => {
    expect(findOptions(ring([LIFE, WEAK]))).toEqual([]);
    expect(findOptions(ring([], { rarity: "Normal" }))).toEqual([]);
    const full = { openPrefixes: 0, openSuffixes: 0 };
    expect(findOptions(ring([LIFE, FIRE, COLD], full))).toEqual([]);
  });

  it("requires movement speed on boots", () => {
    const boots = { category: "Boots", defences: "dex" };
    const speed = affix("prefix", "#% increased Movement Speed");
    expect(findOptions(ring([LIFE, FIRE, COLD], boots))).toEqual([]);
    expect(findOptions(ring([speed, FIRE, COLD], boots))).not.toEqual([]);
  });

  it("does not judge jewels or items with an unreadable affix", () => {
    expect(findOptions(ring([LIFE], { category: "Jewel" }))).toBeNull();
    const unreadable = { ...LIFE, stats: [] };
    expect(findOptions(ring([unreadable, FIRE, COLD]))).toBeNull();
  });
});

describe("strongAffixes", () => {
  it("lists top-tier useful affixes only", () => {
    expect(strongAffixes(ring([LIFE, FIRE, WEAK]))).toEqual([
      "# to maximum Life",
      "#% to Fire Resistance",
    ]);
  });
});

describe("real item texts", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("reads the defences of armour", () => {
    const { defences } = snapshot(ArmourHighValueRareItem.rawText);
    expect(Object.keys(pools)).toContain(`Body Armour:${defences}`);
  });

  it("rejects items without two strong affixes", () => {
    expect(findOptions(snapshot(RareItem.rawText))).toEqual([]);
    expect(findOptions(snapshot(WandRareItem.rawText))).toEqual([]);
  });
});
