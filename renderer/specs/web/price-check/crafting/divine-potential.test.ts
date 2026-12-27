import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { HighDamageRareItem, WandRareItem } from "@specs/Parser/items";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { fetchDivinePrice } from "@/web/price-check/crafting/divinePotential";
import * as trade from "@/web/price-check/trade/pathofexile-trade";

vi.mock("@/web/price-check/trade/pathofexile-trade", async (original) => ({
  ...(await original<typeof trade>()),
  requestTradeResultList: vi.fn(),
  requestResults: vi.fn(),
}));
vi.mock("@/web/background/Leagues", () => ({
  useLeagues: () => ({ selectedId: { value: "Standard" } }),
}));

const KEEP = ["Gain #% of Damage as Extra Cold Damage"];
const KEEP_TWO = [...KEEP, "#% increased Spell Damage"];

function mockListings(prices: Array<[number, string]>) {
  vi.mocked(trade.requestTradeResultList).mockResolvedValue({
    id: "query",
    result: prices.map((_, i) => String(i)),
    total: prices.length,
  });
  vi.mocked(trade.requestResults).mockResolvedValue(
    prices.map(([priceAmount, priceCurrency]) => ({
      priceAmount,
      priceCurrency,
    })) as trade.PricingResult[],
  );
}

describe("fetchDivinePrice", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  // a new roll for each test, because prices are cached by search
  let min = 0;
  beforeEach(() => {
    min += 1;
    vi.mocked(trade.requestTradeResultList).mockClear();
  });
  const potential = async (keep = KEEP) =>
    await fetchDivinePrice(
      parseClipboard(WandRareItem.rawText)._unsafeUnwrap(),
      keep,
      [{ ref: "#% increased Cast Speed", min, desecrated: false }],
    );

  it("prices near the bottom but skips a bait listing", async () => {
    mockListings([
      [0.1, "divine"],
      [4, "divine"],
      [12, "divine"],
      [30, "divine"],
    ]);
    expect(await potential()).toBe(4);
  });

  it("searches once for the same item", async () => {
    mockListings([[4, "divine"]]);
    await potential();
    expect(await potential()).toBe(4);
    expect(trade.requestTradeResultList).toHaveBeenCalledTimes(1);
  });

  it("asks for fewer kept affixes when the exact item is too rare", async () => {
    mockListings([[45, "divine"]]);
    vi.mocked(trade.requestResults).mockResolvedValueOnce([
      { priceAmount: 45, priceCurrency: "divine" },
    ] as trade.PricingResult[]);
    vi.mocked(trade.requestResults).mockResolvedValueOnce(
      [3, 4, 5, 6, 7].map((priceAmount) => ({
        priceAmount,
        priceCurrency: "divine",
      })) as trade.PricingResult[],
    );
    expect(await potential(KEEP_TWO)).toBe(4);
    const [query] = vi.mocked(trade.requestTradeResultList).mock.calls[1];
    expect(query.query.stats[0]).toMatchObject({
      type: "count",
      value: { min: 1 },
    });
  });

  it("does not ask for the damage affixes of a weapon", async () => {
    mockListings(Array(5).fill([4, "divine"]));
    const damage = "#% increased Physical Damage";
    const weapon = parseClipboard(HighDamageRareItem.rawText)._unsafeUnwrap();
    expect(weapon.statsByType.map(({ stat }) => stat.ref)).toContain(damage);
    expect(await fetchDivinePrice(weapon, [damage])).toBe(4);
    const [query] = vi.mocked(trade.requestTradeResultList).mock.calls[0];
    expect(query.query.stats[0].filters).toEqual([]);
  });

  it("stops searching once the item is no longer shown", async () => {
    mockListings([[4, "divine"]]);
    const controller = new AbortController();
    vi.mocked(trade.requestResults).mockImplementationOnce(async () => {
      controller.abort();
      return [{ priceAmount: 4, priceCurrency: "divine" }] as never;
    });
    const item = parseClipboard(WandRareItem.rawText)._unsafeUnwrap();
    const hits = [{ ref: "#% increased Cast Speed", min, desecrated: false }];
    await expect(
      fetchDivinePrice(item, KEEP_TWO, hits, controller.signal),
    ).rejects.toThrow();
    // without the signal, a second, looser search would follow
    expect(trade.requestTradeResultList).toHaveBeenCalledTimes(1);
  });

  it("returns null when nothing similar is listed", async () => {
    mockListings([]);
    expect(await potential()).toBeNull();
  });

  it("fails instead of guessing when prices cannot be converted", async () => {
    mockListings([[5, "exalted"]]);
    await expect(potential()).rejects.toThrow("No exchange rates");
  });
});
