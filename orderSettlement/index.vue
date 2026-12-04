<script setup lang="ts">
import { ref } from 'vue'
import { format, startOfMonth } from 'date-fns'
import type { SettlementFilters } from '../api/orderSettlement'
import SettlementCardSelect from './SettlementCardSelect.vue'
import SettlementPrices from './SettlementPrices.vue'
import SettlementReportTable from './SettlementReportTable.vue'

function monthToDate(): [string, string] {
  const today = new Date()
  return [format(startOfMonth(today), 'yyyy-MM-dd'), format(today, 'yyyy-MM-dd')]
}

const range = ref<[string, string]>(monthToDate())
const cardId = ref<number | null>(null)
const optionsVersion = ref(0)
const filters = ref<SettlementFilters>({ date_from: range.value[0], date_to: range.value[1] })
const showPrices = ref(false)

function search() {
  filters.value = {
    date_from: range.value[0],
    date_to: range.value[1],
    ...(cardId.value !== null && { card_id: cardId.value }),
  }
}

function reset() {
  range.value = monthToDate()
  cardId.value = null
  search()
}

function selectCard(id: number | null) {
  cardId.value = id
  search()
}

function pricesSaved() {
  optionsVersion.value++
  filters.value = { ...filters.value }
}

</script>

<template>
  <div class="h-full">
    <n-card class="shadow-sm rounded-5px">
      <n-form label-placement="top" :show-feedback="false" @submit.prevent="search">
        <n-grid cols="1 s:2 l:3" responsive="screen" :x-gap="16" :y-gap="12">
          <n-form-item-gi label="日期范围">
            <n-date-picker v-model:formatted-value="range" type="daterange" value-format="yyyy-MM-dd" class="w-full" />
          </n-form-item-gi>
          <n-form-item-gi label="卡种名称">
            <SettlementCardSelect :key="optionsVersion" :value="cardId" @update:value="selectCard" />
          </n-form-item-gi>
        </n-grid>
        <n-space class="mt-15px">
          <n-button type="primary" attr-type="submit">
            查询
          </n-button>
          <n-button @click="reset">
            重置
          </n-button>
          <n-button @click="showPrices = true">
            设置结算价格
          </n-button>
        </n-space>
      </n-form>
    </n-card>
    <SettlementReportTable basis="qualified" :filters="filters" />
    <SettlementReportTable basis="applied" :filters="filters" />
    <SettlementPrices v-if="showPrices" :initial-card-id="cardId" :options-version="optionsVersion" @close="showPrices = false" @saved="pricesSaved" />
  </div>
</template>
