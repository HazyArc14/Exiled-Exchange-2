import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init, ITEM_BY_REF } from "@/assets/data";
import {
  CRAFTING_ITEMS,
  craftingCost,
  hitText,
  splitStep,
} from "@/web/price-check/crafting/crafting-items";
import { pricesByCurrency } from "@/web/price-check/crafting/craftingItemPrice";
import { ITEM_CLASSES } from "../../../../../main/src/flip-advisor/item-classes";

const PRICES: Record<string, number | undefined> = {
  "Preserved Collarbone": 0.2,
  "Omen of the Sovereign": 0.001,
  "Chaos Orb": 0.04,
  "Exalted Orb": 0.003,
};
const priceOf = (name: string) => PRICES[name] ?? null;

describe("splitStep", () => {
  it("marks every item and keeps the text intact", () => {
    const step = "Use a Greater Regal Orb, then a Preserved Rib (adds one)";
    const parts = splitStep(step);

    expect(parts.map((part) => part.text).join("")).toBe(step);
    expect(parts.flatMap((part) => part.refName ?? [])).toEqual([
      "Greater Regal Orb",
      "Preserved Rib",
    ]);
  });

  it("leaves steps without items alone", () => {
    const step = "Price check again and list it";
    expect(splitStep(step)).toEqual([{ text: step }]);
  });

  it("covers the bone of every item class", () => {
    for (const { bone } of Object.values(ITEM_CLASSES)) {
      expect(splitStep(`Preserved ${bone}`)[0].refName).toBeDefined();
    }
  });
});

describe("craftingCost", () => {
  const steps = [
    "Activate Omen of the Sovereign",
    "Desecrate with a Preserved Collarbone",
    "List it",
  ];

  it("adds up every item", () => {
    expect(craftingCost(steps, priceOf)).toBeCloseTo(0.201);
  });

  it("gives no total when a price is missing", () => {
    expect(craftingCost([...steps, "Preserved Rib"], priceOf)).toBeNull();
  });
});

describe("hitText", () => {
  it.each([
    ["# to Level of all Skills", 1, "+1 to Level of all Skills"],
    ["#% to Quality of all Skills", 3, "+3% to Quality of all Skills"],
    [
      "Aura Skills have #% increased Magnitudes",
      8,
      "Aura Skills have 8% increased Magnitudes",
    ],
    [
      "Attacks Chain an additional time",
      null,
      "Attacks Chain an additional time",
    ],
  ])("%s at %s", (ref, min, expected) => {
    expect(hitText({ ref, min, desecrated: false })).toBe(expected);
  });
});

it("names an affix with two rolls without numbers", () => {
  const ref = "Adds # to # Fire damage to Attacks";
  expect(hitText({ ref, min: 14, desecrated: false })).toBe(
    "Adds Fire damage to Attacks",
  );
});

describe("pricesByCurrency", () => {
  it("converts to exalted, chaos and divine", () => {
    expect(pricesByCurrency("Preserved Collarbone", priceOf)).toEqual([
      { refName: "Exalted Orb", amount: "67" },
      { refName: "Chaos Orb", amount: "5" },
      { refName: "Divine Orb", amount: "0.2" },
    ]);
  });

  it("is empty without a price", () => {
    expect(pricesByCurrency("Preserved Rib", priceOf)).toEqual([]);
  });
});

describe("CRAFTING_ITEMS", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });

  it.each(CRAFTING_ITEMS)("%s can be traded", (name) => {
    expect(ITEM_BY_REF("ITEM", name)?.[0].tradeTag).toBeTruthy();
  });
});
