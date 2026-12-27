<template>
  <div
    v-if="isShown"
    class="mb-2 shrink-0 rounded bg-gray-900 px-2 py-1 leading-5"
    :class="{
      'border border-green-500': ranked.length,
    }"
  >
    <div class="flex justify-between">
      <span class="text-gray-500">{{ t(":flip_advisor") }}</span>
      <span
        v-if="isEvaluating"
        class="text-gray-500"
        :title="t(':flip_progress_hint')"
        ><i class="fas fa-dna fa-spin" /> {{ progressText }}</span
      >
      <button v-else-if="!evaluation" @click="evaluate">
        {{ t(":flip_check") }}
      </button>
      <button v-else-if="hasFailed" @click="evaluate">{{ t("Retry") }}</button>
      <span v-else-if="!ranked.length" :title="sellReason">{{
        isNotEvaluated ? t(":flip_unknown") : t(":flip_sell")
      }}</span>
      <span v-else :title="t(':flip_now_hint')"
        >{{ t(":flip_now") }}: {{ priceText(currentPrice) }}</span
      >
    </div>
    <template v-if="ranked.length">
      <div
        v-for="option in ranked"
        :key="keyOf(option)"
        class="mt-1 border-t border-gray-700 pt-1"
      >
        <button
          class="flex w-full justify-between text-left"
          :aria-expanded="isOpen(option)"
          @click="toggle(option)"
        >
          <span
            ><i
              class="fas w-4"
              :class="isOpen(option) ? 'fa-caret-down' : 'fa-caret-right'"
            />{{
              option.chance === null
                ? t(":flip_reveal", [salePriceText(option)])
                : t(":flip_summary", [
                    salePriceText(option),
                    priceText(option.cost),
                  ])
            }}</span
          >
          <span v-if="option.chance !== null">{{
            chanceText(option.chance)
          }}</span>
        </button>
        <template v-if="isOpen(option)">
          <div v-for="(step, i) in option.steps" :key="i">
            {{ i + 1 }}.
            <template v-for="(part, j) in splitStep(step)" :key="j">
              <crafting-item-price
                v-if="part.refName"
                :ref-name="part.refName"
                :text="part.text"
              />
              <template v-else>{{ part.text }}</template>
            </template>
          </div>
          <div
            v-if="option.hits.length"
            class="mt-1 flex justify-between gap-2"
          >
            <span class="whitespace-nowrap">{{
              option.chance === null ? t(":flip_pick") : t(":flip_aim")
            }}</span>
            <span class="text-right">
              <div v-for="hit in option.hits" :key="hit.ref">
                {{ hitText(hit) }}
              </div>
            </span>
          </div>
          <div v-if="option.chance !== null" class="flex justify-between">
            <span :title="t(':flip_chance_hint')">{{ t(":flip_chance") }}</span>
            <span>{{ chanceText(option.chance) }}</span>
          </div>
          <div
            v-if="option.bonus?.hits.length"
            class="flex justify-between gap-2"
            :title="option.bonus.hits.map(hitText).join('\n')"
          >
            <span>{{ t(":flip_bonus") }}</span>
            <span class="text-right">{{
              t(":flip_bonus_value", [
                chanceText(option.bonus.chance),
                optionPrices.length ? priceText(option.bonusPrice) : "...",
              ])
            }}</span>
          </div>
          <div v-if="option.chance !== null" class="flex justify-between">
            <span>{{ t(":flip_cost") }}</span>
            <span>{{ priceText(option.cost) }}</span>
          </div>
          <div class="flex justify-between">
            <span :title="t(':flip_potential_hint')">{{
              t(":flip_potential")
            }}</span>
            <span>{{ salePriceText(option) }}</span>
          </div>
        </template>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import {
  computed,
  defineComponent,
  onUnmounted,
  PropType,
  shallowRef,
  watch,
} from "vue";
import type { FlipOption } from "@ipc/types";
import type { ParsedItem } from "@/parser";
import { useI18nNs } from "@/web/i18n";
import CraftingItemPrice from "./CraftingItemPrice.vue";
import { craftingItemPrice, formatAmount } from "./craftingItemPrice";
import { craftingCost, hitText, splitStep } from "./crafting-items";
import { fetchDivinePrice } from "./divinePotential";
import {
  canAddAffixes,
  evaluateInBackend,
  FlipResult,
  hardFilter,
} from "./evaluateFlip";
import { rankOptions } from "./rankOptions";
import { serializeItem } from "./serializeItem";

export default defineComponent({
  name: "FlipAdvisor",
  components: { CraftingItemPrice },
  props: {
    item: {
      type: Object as PropType<ParsedItem>,
      required: true,
    },
    mode: {
      type: String as PropType<"auto" | "manual">,
      required: true,
    },
  },
  setup(props) {
    const { t } = useI18nNs("price_check");
    const evaluation = shallowRef<FlipResult | null>(null);
    const isEvaluating = shallowRef(false);
    const hasFailed = shallowRef(false);
    const currentPrice = shallowRef<number | null>(null);
    const optionPrices = shallowRef<Array<number | null>>([]);
    /** `null`: the best option so far, "": none */
    const openedKey = shallowRef<string | null>(null);
    let running = new AbortController();
    onUnmounted(() => {
      running.abort();
    });

    const snapshot = computed(() => serializeItem(props.item));
    const isShown = computed(() => canAddAffixes(snapshot.value));

    const ranked = computed(() => {
      if (evaluation.value?.verdict !== "CRAFT") return [];
      const priced = evaluation.value.options.map((option, i) => ({
        ...option,
        cost: craftingCost(option.steps, craftingItemPrice),
        price: optionPrices.value[i] ?? null,
        // the first option is a single normal affix, the same as a bonus
        bonusPrice: optionPrices.value[0] ?? null,
      }));
      return rankOptions(priced, currentPrice.value);
    });

    const isNotEvaluated = computed(
      () =>
        evaluation.value?.verdict === "SELL" &&
        evaluation.value.reason === "not_evaluated",
    );

    const keyOf = (option: FlipOption) => option.steps.join();
    const isOpen = (option: FlipOption) =>
      keyOf(option) === (openedKey.value ?? keyOf(ranked.value[0]));
    function toggle(option: FlipOption) {
      openedKey.value = isOpen(option) ? "" : keyOf(option);
    }

    function priceText(divines: number | null) {
      if (divines === null) return t(":flip_potential_none");
      return divines < 0.01
        ? t(":flip_div_low")
        : t(":flip_div", [formatAmount(divines)]);
    }

    function salePriceText(option: FlipOption) {
      if (evaluation.value?.verdict !== "CRAFT") return "";
      const index = evaluation.value.options.findIndex(
        ({ steps }) => steps === option.steps,
      );
      const isPriced = index < optionPrices.value.length;
      return isPriced ? priceText(optionPrices.value[index]) : "...";
    }

    async function evaluate() {
      const { item } = props;
      running.abort();
      running = new AbortController();
      const { signal } = running;
      hasFailed.value = false;
      openedKey.value = null;
      currentPrice.value = null;
      optionPrices.value = [];
      evaluation.value = hardFilter(snapshot.value);
      if (evaluation.value) return;

      isEvaluating.value = true;
      const evaluated = await evaluateInBackend(snapshot.value);
      // another item may have been checked while waiting
      if (signal.aborted) return;
      evaluation.value = evaluated;

      if (evaluated.verdict === "CRAFT") {
        const { keep, options } = evaluated;
        try {
          const now = await fetchDivinePrice(item, keep, [], signal);
          if (signal.aborted) return;
          currentPrice.value = now;
          // one by one, the trade site only allows a few searches at a time
          for (const { hits } of options) {
            const price = await fetchDivinePrice(item, keep, hits, signal);
            if (signal.aborted) return;
            optionPrices.value = [...optionPrices.value, price];
          }
        } catch {
          if (signal.aborted) return;
          hasFailed.value = true;
        }
      }
      isEvaluating.value = false;
    }

    watch(
      () => [props.item, props.mode],
      () => {
        running.abort();
        evaluation.value = null;
        isEvaluating.value = false;
        hasFailed.value = false;
        if (props.mode === "auto" && isShown.value) evaluate();
      },
      { immediate: true },
    );

    return {
      t,
      splitStep,
      hitText,
      isShown,
      evaluation,
      isEvaluating,
      hasFailed,
      evaluate,
      ranked,
      keyOf,
      isOpen,
      toggle,
      progressText: computed(() =>
        evaluation.value?.verdict === "CRAFT"
          ? t(":flip_progress", [
              optionPrices.value.length + 1,
              evaluation.value.options.length,
            ])
          : t(":flip_evaluating"),
      ),
      currentPrice,
      priceText,
      salePriceText,
      optionPrices,
      chanceText: (chance: number) =>
        t(":flip_chance_value", [Math.round(1 / chance)]),
      isNotEvaluated,
      sellReason: computed(() => {
        if (isNotEvaluated.value) return t(":flip_not_evaluated");
        return evaluation.value?.verdict === "CRAFT"
          ? t(":flip_no_quick_win")
          : undefined;
      }),
    };
  },
});
</script>
