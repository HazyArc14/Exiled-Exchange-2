<template>
  <ui-popover
    class="cursor-help whitespace-nowrap text-blue-300 underline"
    tabindex="0"
    placement="top"
    boundary="#price-window"
  >
    <template #target>{{ text }}</template>
    <template #content>
      <div class="rounded bg-gray-800 px-2 py-1 text-gray-100">
        <template v-if="prices.length">
          <div
            v-for="price in prices"
            :key="price.refName"
            class="flex justify-between gap-4 whitespace-nowrap"
          >
            <span>{{ currencyName(price.refName) }}</span>
            <span>{{ price.amount }}</span>
          </div>
          <div v-if="mostTraded" class="whitespace-nowrap text-gray-400">
            {{ t(":flip_most_traded", [currencyName(mostTraded)]) }}
          </div>
        </template>
        <template v-else>{{ t(":flip_item_no_price") }}</template>
      </div>
    </template>
  </ui-popover>
</template>

<script lang="ts">
import { computed, defineComponent } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import { useI18nNs } from "@/web/i18n";
import UiPopover from "@/web/ui/Popover.vue";
import { mostTradedCurrency, pricesByCurrency } from "./craftingItemPrice";

export default defineComponent({
  name: "CraftingItemPrice",
  components: { UiPopover },
  props: {
    refName: {
      type: String,
      required: true,
    },
    text: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    const { t } = useI18nNs("price_check");

    return {
      t,
      prices: computed(() => pricesByCurrency(props.refName)),
      mostTraded: computed(() => mostTradedCurrency(props.refName)),
      currencyName: (refName: string) =>
        ITEM_BY_REF("ITEM", refName)?.[0].name ?? refName,
    };
  },
});
</script>
