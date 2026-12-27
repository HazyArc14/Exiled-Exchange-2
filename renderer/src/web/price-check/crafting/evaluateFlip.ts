import type { FlipEvaluation, FlipItemSnapshot, FlipOption } from "@ipc/types";
import { ItemRarity } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { Host } from "@/web/background/IPC";
import {
  AFFIX_CATEGORIES,
  FLIP_CATEGORIES,
  MIN_ITEM_LEVEL,
} from "./flip-rules";

export type FlipResult =
  | { verdict: "CRAFT"; options: FlipOption[]; keep: string[] }
  | {
      verdict: "SELL";
      reason: "not_worth" | "not_evaluated";
    };

const NOT_WORTH: FlipResult = { verdict: "SELL", reason: "not_worth" };
const NOT_EVALUATED: FlipResult = { verdict: "SELL", reason: "not_evaluated" };

const EVALUATION_TIMEOUT_MS = 8_000;

const cache = new Map<string, FlipResult>();

export function canAddAffixes(item: FlipItemSnapshot): boolean {
  if (
    item.corrupted ||
    item.mirrored ||
    item.sanctified ||
    item.unmodifiable ||
    item.unidentified ||
    !item.category ||
    !AFFIX_CATEGORIES.has(item.category)
  ) {
    return false;
  }

  if (isUnrevealed(item)) return true;

  const hasOpenSlot = item.openPrefixes + item.openSuffixes > 0;
  switch (item.rarity) {
    case ItemRarity.Normal:
      return true;
    case ItemRarity.Magic:
      return hasOpenSlot || FLIP_CATEGORIES.has(item.category);
    case ItemRarity.Rare:
      return hasOpenSlot;
    default:
      return false;
  }
}

function isUnrevealed(item: FlipItemSnapshot) {
  return item.mods.some((mod) => mod.type === ModifierType.Veiled);
}

/**
 * Stage A, for items that pass `canAddAffixes`. Returns a final "SELL", or
 * `null` when Stage B has to decide.
 */
export function hardFilter(item: FlipItemSnapshot): FlipResult | null {
  if (!item.category || !FLIP_CATEGORIES.has(item.category)) return NOT_WORTH;
  if (isUnrevealed(item)) return null;
  return (item.itemLevel ?? 0) < MIN_ITEM_LEVEL ? NOT_WORTH : null;
}

/** Stage B. Never rejects: a failed evaluation is reported as a "SELL". */
export async function evaluateInBackend(
  item: FlipItemSnapshot,
): Promise<FlipResult> {
  const key = JSON.stringify(item);
  const cached = cache.get(key);
  if (cached) return cached;

  let response: FlipEvaluation;
  try {
    response = await requestEvaluation(item);
  } catch {
    return NOT_EVALUATED;
  }
  if (!response.evaluated) return NOT_EVALUATED;

  const result: FlipResult =
    response.worth && response.options.length
      ? { verdict: "CRAFT", options: response.options, keep: response.keep }
      : NOT_WORTH;
  cache.set(key, result);
  return result;
}

async function requestEvaluation(
  itemSnapshot: FlipItemSnapshot,
): Promise<FlipEvaluation> {
  const requestId = `${Date.now()}-${Math.random()}`;

  return await new Promise((resolve, reject) => {
    const listener = Host.onEvent("MAIN->CLIENT::flip-evaluated", (e) => {
      if (e.requestId !== requestId) return;
      stop();
      resolve(e.result);
    });
    const timeout = setTimeout(() => {
      stop();
      reject(new Error("Flip evaluation timed out"));
    }, EVALUATION_TIMEOUT_MS);
    function stop() {
      clearTimeout(timeout);
      listener.abort();
    }

    try {
      Host.sendEvent({
        name: "CLIENT->MAIN::evaluate-flip",
        payload: { requestId, itemSnapshot },
      });
    } catch (e) {
      stop();
      throw e;
    }
  });
}
