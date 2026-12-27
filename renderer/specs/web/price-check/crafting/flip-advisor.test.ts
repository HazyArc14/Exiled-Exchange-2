import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FlipEvaluation, IpcEvent } from "@ipc/types";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { Host } from "@/web/background/IPC";
import { createPotentialQuery } from "@/web/price-check/crafting/divinePotential";
import {
  canAddAffixes,
  evaluateInBackend,
  type FlipResult,
  hardFilter,
} from "@/web/price-check/crafting/evaluateFlip";
import {
  type PricedOption,
  rankOptions,
} from "@/web/price-check/crafting/rankOptions";
import { serializeItem } from "@/web/price-check/crafting/serializeItem";
import {
  ArmourHighValueRareItem,
  CharmQuality,
  HighDamageRareItem,
  Mageblood,
  NormalItem,
  RareMap,
  RequiresOneAttribute,
  UncutSkillGem,
  WandRareItem,
} from "@specs/Parser/items";
import { setupTests } from "@specs/vitest.setup";

const RUBY_CHARM = `Item Class: Charms
Rarity: Normal
Ruby Charm
--------
Lasts 4 Seconds
Consumes 40 of 40 Charges on use
Currently has 0 Charges
+25% to Fire Resistance
--------
Requires: Level 5
--------
Item Level: 8
--------
Used automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.
`;

const KEEP = ["# to maximum Life"];
const OPTIONS = [{ steps: ["Exalt", "Price check"], hits: [], chance: 0.1 }];
const NOT_WORTH: FlipResult = { verdict: "SELL", reason: "not_worth" };

function snapshot(text: string) {
  return serializeItem(parseClipboard(text)._unsafeUnwrap());
}

beforeEach(async () => {
  setupTests();
  await init("en");
});

describe("serializeItem", () => {
  it("captures the class, open affixes and tiers", () => {
    const item = snapshot(WandRareItem.rawText);

    expect(item).toMatchObject({
      category: "Wand",
      rarity: "Rare",
      itemLevel: 82,
      corrupted: false,
      mirrored: false,
      openPrefixes: 1,
      openSuffixes: 1,
    });
    expect(item.mods).toContainEqual(
      expect.objectContaining({
        type: "explicit",
        generation: "prefix",
        tier: 1,
        stats: [{ ref: "Gain #% of Damage as Extra Cold Damage" }],
      }),
    );
  });

  it("captures fractured and desecrated mods", () => {
    const item = snapshot(HighDamageRareItem.rawText);

    expect(item.mods.map((mod) => mod.type)).toEqual(
      expect.arrayContaining(["implicit", "fractured", "desecrated"]),
    );
    expect([item.openPrefixes, item.openSuffixes]).toEqual([0, 0]);
  });

  it("survives a trip through JSON unchanged", () => {
    const item = snapshot(HighDamageRareItem.rawText);
    expect(JSON.parse(JSON.stringify(item))).toEqual(item);
  });
});

describe("canAddAffixes", () => {
  it.each([
    ["normal charm", RUBY_CHARM, true],
    ["full magic charm", CharmQuality.rawText, false],
    ["normal helmet", NormalItem.rawText, true],
    ["rare with open slots", WandRareItem.rawText, true],
    ["full rare", ArmourHighValueRareItem.rawText, false],
    ["corrupted", `${WandRareItem.rawText}--------\nCorrupted\n`, false],
    ["mirrored", `${WandRareItem.rawText}--------\nMirrored\n`, false],
    ["unidentified", RequiresOneAttribute.rawText, false],
    ["unique", Mageblood.rawText, false],
    ["waystone", RareMap.rawText, false],
    ["skill gem", UncutSkillGem.rawText, false],
  ])("%s", (_name, text, expected) => {
    expect(canAddAffixes(snapshot(text))).toBe(expected);
  });

  it("hides sanctified, unmodifiable and jewel items", () => {
    const item = snapshot(WandRareItem.rawText);
    expect(canAddAffixes({ ...item, sanctified: true })).toBe(false);
    expect(canAddAffixes({ ...item, unmodifiable: true })).toBe(false);
    // there are no crafting rules for jewels
    expect(canAddAffixes({ ...item, category: "Jewel" })).toBe(false);
  });
});

describe("an unrevealed desecrated affix", () => {
  const unrevealed = (text: string) =>
    text.replace(
      /(\{ Suffix Modifier "of the Hearth")/,
      '{ Suffix Modifier "Veiled" }\nDesecrated Suffix\n$1',
    );

  it("is shown and sent to Stage B, whatever the item level", () => {
    const item = snapshot(
      unrevealed(WandRareItem.rawText).replace("Level: 82", "Level: 40"),
    );
    expect(item.mods).toContainEqual(
      expect.objectContaining({ type: "veiled", generation: "suffix" }),
    );
    expect(canAddAffixes({ ...item, openPrefixes: 0, openSuffixes: 0 })).toBe(
      true,
    );
    expect(hardFilter(item)).toBeNull();
  });
});

describe("createPotentialQuery", () => {
  const item = () => parseClipboard(WandRareItem.rawText)._unsafeUnwrap();
  const keep = ["Gain #% of Damage as Extra Cold Damage"];

  const hit = (ref: string, desecrated = false) => ({
    ref,
    min: 20,
    desecrated,
  });

  it("keeps good rolls and asks for one of the hits", () => {
    const { query } = createPotentialQuery(item(), keep, [
      hit("#% increased Cast Speed"),
    ])!;

    expect(query.stats[0].filters).toEqual([
      { id: expect.stringMatching(/^explicit\./), value: { min: 25 } },
    ]);
    expect(query.stats[1]).toMatchObject({
      type: "count",
      value: { min: 1 },
      filters: [{ value: { min: 20 } }],
    });
    expect(query.filters.type_filters?.filters.category?.option).toBe(
      "weapon.wand",
    );
  });

  it("compares weapons by damage per second", () => {
    const sword = parseClipboard(HighDamageRareItem.rawText)._unsafeUnwrap();
    const { query } = createPotentialQuery(sword, [], [])!;
    const { pdps, dps } = query.filters.equipment_filters!.filters;
    const shown =
      ((sword.weaponPHYSICAL ?? 0) + (sword.weaponELEMENTAL ?? 0)) *
      sword.weaponAS!;
    const min = (pdps ?? dps)!.min!;
    expect(min).toBeGreaterThan(shown * 0.5);
    expect(min).toBeLessThan(shown);

    const wand = createPotentialQuery(item(), keep, [])!;
    expect(wand.query.filters.equipment_filters).toBeUndefined();
  });

  it("also searches the Well of Souls version of an affix", () => {
    const { query } = createPotentialQuery(item(), keep, [
      hit("# to Level of all Skills", true),
    ])!;
    expect(query.stats[1].filters.map(({ id }) => id.split(".")[0])).toEqual(
      expect.arrayContaining(["desecrated"]),
    );
  });

  it("stays within the trade site's complexity limit", () => {
    const hits = Array(20).fill(hit("#% increased Cast Speed"));
    const { query } = createPotentialQuery(item(), keep, hits)!;
    expect(query.stats.flatMap((group) => group.filters)).toHaveLength(10);
  });

  it("gives up when no good affix can be searched", () => {
    expect(createPotentialQuery(item(), [], [])).toBeNull();
  });
});

describe("rankOptions", () => {
  const option = (
    name: string,
    cost: number | null,
    price: number | null,
    chance: number | null,
  ): PricedOption => ({
    steps: [name],
    hits: [],
    cost,
    price,
    chance,
    bonusPrice: null,
  });
  const names = (options: PricedOption[], currentPrice: number | null = 0) =>
    rankOptions(options, currentPrice).map(({ steps }) => steps[0]);

  it("puts likely Divine sales before long shots and small sales", () => {
    const longShot = option("long shot", 0.01, 50, 0.01);
    const small = option("small", 0.001, 0.5, 0.5);
    const quick = option("quick", 0.2, 5, 1 / 6);
    expect(names([longShot, small, quick])[0]).toBe("quick");
  });

  it("prefers the bigger return for each Divine spent", () => {
    const cheap = option("cheap", 0.1, 4, 0.2);
    const pricey = option("pricey", 0.5, 6, 0.2);
    expect(names([pricey, cheap])).toEqual(["cheap", "pricey"]);
  });

  it("leaves out crafts that lose money on average", () => {
    expect(names([option("loss", 1, 5, 0.1)])).toEqual([]);
    const flip = option("flip", 0.2, 5, 0.1);
    expect(names([flip])).toEqual(["flip"]);
    // the same flip gains nothing when the item already sells for that
    expect(names([flip], 4)).toEqual([]);
  });

  it("keeps a craft without listings, but last", () => {
    const rare = option("rare", 0.2, null, 0.5);
    const flip = option("flip", 0.2, 5, 0.1);
    expect(names([rare, flip])).toEqual(["flip", "rare"]);
    expect(names([option("no cost", null, 5, 0.5)])).toEqual([]);
  });

  it("keeps a reveal, which costs nothing more", () => {
    expect(names([option("reveal", 0, 1, null)], 4)).toEqual(["reveal"]);
  });

  it("counts what the other revealed affixes are worth", () => {
    const flip = option("flip", 0.2, 1, 0.1);
    expect(names([flip])).toEqual([]);
    const bonus = { hits: [], chance: 0.1 };
    expect(names([{ ...flip, bonus, bonusPrice: 5 }])).toEqual(["flip"]);
  });
});

describe("hardFilter", () => {
  it.each([
    ["low-level white charm", RUBY_CHARM],
    [
      "low item level rare",
      WandRareItem.rawText.replace("Level: 82", "Level: 40"),
    ],
  ])("rejects %s", (_name, text) => {
    expect(hardFilter(snapshot(text))).toEqual(NOT_WORTH);
  });

  it.each([
    ["high ilvl rare with open affixes", WandRareItem.rawText],
    [
      "high ilvl normal base",
      NormalItem.rawText.replace(/Item Level: \d+/, "Item Level: 82"),
    ],
  ])("passes %s to Stage B", (_name, text) => {
    expect(hardFilter(snapshot(text))).toBeNull();
  });
});

describe("evaluateInBackend", () => {
  const sendEvent = vi.mocked(Host.sendEvent);
  let respond: (requestId: string, result: FlipEvaluation) => void;

  function snapshotAt(itemLevel: number) {
    // each test uses its own level because results are cached by content
    return { ...snapshot(WandRareItem.rawText), itemLevel };
  }

  function answerWith(result: Partial<FlipEvaluation>) {
    sendEvent.mockImplementation((event: IpcEvent) => {
      if (event.name !== "CLIENT->MAIN::evaluate-flip") return;
      respond(event.payload.requestId, {
        evaluated: true,
        worth: false,
        options: [],
        keep: KEEP,
        ...result,
      });
    });
  }

  beforeEach(() => {
    sendEvent.mockReset();
    vi.mocked(Host.onEvent).mockImplementation((_name, cb) => {
      const controller = new AbortController();
      respond = (requestId, result) => {
        if (!controller.signal.aborted) {
          (cb as (e: unknown) => void)({ requestId, result });
        }
      };
      return controller;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(Host.onEvent).mockImplementation(() => new AbortController());
    sendEvent.mockReset();
  });

  it("returns steps and caches them", async () => {
    answerWith({ worth: true, options: OPTIONS });

    const expected = {
      verdict: "CRAFT",
      options: OPTIONS,
      keep: KEEP,
    };
    expect(await evaluateInBackend(snapshotAt(101))).toEqual(expected);
    expect(await evaluateInBackend(snapshotAt(101))).toEqual(expected);
    expect(sendEvent).toHaveBeenCalledTimes(1);
  });

  it("treats a craft without options as not worth", async () => {
    answerWith({ worth: true });
    expect(await evaluateInBackend(snapshotAt(102))).toEqual(NOT_WORTH);
  });

  it("does not cache an item the rules could not judge", async () => {
    answerWith({ evaluated: false });

    const expected = { verdict: "SELL", reason: "not_evaluated" };
    expect(await evaluateInBackend(snapshotAt(103))).toEqual(expected);
    expect(await evaluateInBackend(snapshotAt(103))).toEqual(expected);
    expect(sendEvent).toHaveBeenCalledTimes(2);
  });

  it("ignores other clients' responses and times out", async () => {
    vi.useFakeTimers();
    const pending = evaluateInBackend(snapshotAt(104));
    respond("someone-else", {
      evaluated: true,
      worth: true,
      options: OPTIONS,
      keep: KEEP,
    });
    await vi.advanceTimersByTimeAsync(8_000);

    expect(await pending).toEqual({ verdict: "SELL", reason: "not_evaluated" });
  });

  it("falls back when the socket is unavailable", async () => {
    sendEvent.mockImplementation(() => {
      throw new Error("socket closed");
    });
    expect(await evaluateInBackend(snapshotAt(105))).toEqual({
      verdict: "SELL",
      reason: "not_evaluated",
    });
  });
});
