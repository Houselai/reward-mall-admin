<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { format, startOfMonth } from 'date-fns'
import { exportSettlementReport, fetchSettlementReport } from '../api/orderSettlement'
import type { SettlementDay, SettlementFilters, SettlementReport } from '../api/orderSettlement'
import type { CatalogExport } from '../api/catalogTransfer'
import { centsToYuan } from '../product/sku'
import SettlementCardSelect from './SettlementCardSelect.vue'
import SettlementPrices from './SettlementPrices.vue'

const message = useMessage()
function monthToDate(): [string, string] {
  const today = new Date()
  return [format(startOfMonth(today), 'yyyy-MM-dd'), format(today, 'yyyy-MM-dd')]
}

const range = ref<[string, string]>(monthToDate())
const cardId = ref<number | null>(null)
const optionsVersion = ref(0)
let filters: SettlementFilters = { date_from: range.value[0], date_to: range.value[1] }
const report = ref<SettlementReport | null>(null)
const failure = ref('')
const loading = ref(false)
const exporting = ref(false)
const exported = ref<CatalogExport | null>(null)
const showExport = ref(false)
const showPrices = ref(false)
const pagination = reactive({
  page: 1,
  pageSize: 10,
  itemCount: 0,
  showSizePicker: true,
  pageSizes: [10, 20, 50, 100],
  prefix: ({ itemCount }: { itemCount?: number }) => `共 ${itemCount ?? 0} 天`,
})
let requestId = 0

const columns = computed<DataTableColumns<SettlementDay>>(() => [
  { title: '申请日期', key: 'date' },
  ...(cardId.value === null ? sourceColumns : priceColumns),
  { title: cardId.value === null ? '达标总单数' : '达标单数', key: 'order_count', align: 'right' },
  { title: '结算总价（元）', key: 'total_amount', align: 'right', render: row => centsToYuan(row.total_amount) },
])
const sourceColumns: DataTableColumns<SettlementDay> = [
  { title: '科启达标单数', key: 'keqi_count', align: 'right' },
  { title: '科启金额（元）', key: 'keqi_amount', align: 'right', render: row => 'keqi_amount' in row ? centsToYuan(row.keqi_amount) : '—' },
  { title: '其他达标单数', key: 'other_count', align: 'right' },
  { title: '其他金额（元）', key: 'other_amount', align: 'right', render: row => 'other_amount' in row ? centsToYuan(row.other_amount) : '—' },
]
const priceColumns: DataTableColumns<SettlementDay> = [
  { title: '当日规则价（元）', key: 'settlement_price', align: 'right', render: row => 'settlement_price' in row ? centsToYuan(row.settlement_price) : '—' },
]
function summaryRow() {
  if (!report.value)
    return []
  const { summary } = report.value
  return {
    date: { value: '筛选范围合计' },
    ...('keqi_count' in summary && {
      keqi_count: { value: summary.keqi_count },
      keqi_amount: { value: centsToYuan(summary.keqi_amount) },
      other_count: { value: summary.other_count },
      other_amount: { value: centsToYuan(summary.other_amount) },
    }),
    order_count: { value: summary.order_count },
    total_amount: { value: centsToYuan(summary.total_amount) },
  }
}

async function load() {
  const id = ++requestId
  failure.value = ''
  report.value = null
  pagination.itemCount = 0
  loading.value = true
  try {
    const { data, error } = await fetchSettlementReport({ ...filters, page: pagination.page, step: pagination.pageSize })
    if (id !== requestId)
      return
    if (error || !data)
      throw new Error(error?.msg || '结算日报加载失败')
    report.value = data
    pagination.itemCount = data.total
  }
  catch (error) {
    if (id === requestId) {
      report.value = null
      pagination.itemCount = 0
      failure.value = error instanceof Error ? error.message : '结算日报加载失败'
    }
  }
  finally {
    if (id === requestId)
      loading.value = false
  }
}

function changePage(page: number) {
  pagination.page = page
  load()
}

function changePageSize(size: number) {
  pagination.pageSize = size
  changePage(1)
}

function search() {
  filters = { date_from: range.value[0], date_to: range.value[1] }
  if (cardId.value !== null)
    filters.card_id = cardId.value
  changePage(1)
}

function reset() {
  range.value = monthToDate()
  cardId.value = null
  search()
}

async function handleExport() {
  if (exporting.value || !report.value)
    return
  if (report.value.total > 10000) {
    message.warning('单次最多导出 10000 天，请缩小日期范围后查询')
    return
  }
  exporting.value = true
  try {
    const applied = filters
    const { data, error } = await exportSettlementReport(applied)
    if (error || !data || applied !== filters)
      return
    exported.value = data
    showExport.value = true
  }
  catch {
    message.error('导出失败，请重试')
  }
  finally {
    exporting.value = false
  }
}

function selectCard(id: number | null) {
  cardId.value = id
  search()
}

function pricesSaved() {
  optionsVersion.value++
  load()
}

onMounted(load)
</script>

<template>
  <div class="h-full">
    <n-card class="shadow-sm rounded-5px">
      <n-form label-placement="top" :show-feedback="false" @submit.prevent="search">
        <n-grid cols="1 s:2 l:3" responsive="screen" :x-gap="16" :y-gap="12">
          <n-form-item-gi label="申请日期">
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
        </n-space>
      </n-form>
    </n-card>
    <n-card title="每日结算" class="shadow-sm rounded-5px mt-5px">
      <template #header-extra>
        <n-space>
          <n-button @click="showPrices = true">
            设置结算价格
          </n-button>
          <n-button :disabled="loading || !report || exporting" :loading="exporting" @click="handleExport">
            导出日报
          </n-button>
          <n-button :loading="loading" @click="load">
            刷新
          </n-button>
        </n-space>
      </template>
      <n-alert v-if="failure" type="error" class="mb-15px">
        {{ failure }}
      </n-alert>
      <n-data-table
        remote :columns="columns" :data="report?.list ?? []" :row-key="row => row.date" :loading="loading"
        :pagination="pagination" :summary="summaryRow" :scroll-x="cardId === null ? 1000 : 820"
        @update:page="changePage" @update:page-size="changePageSize"
      />
    </n-card>
    <SettlementPrices v-if="showPrices" :initial-card-id="cardId" :options-version="optionsVersion" @close="showPrices = false" @saved="pricesSaved" />
    <n-modal v-model:show="showExport" preset="card" title="结算日报导出" class="w-520px max-w-95vw">
      <template v-if="exported">
        <p class="mb-12px">
          已导出 {{ exported.total }} 天的结算明细及合计。
        </p>
        <n-button tag="a" type="primary" :href="exported.url" :download="exported.filename" target="_blank" rel="noopener noreferrer">
          下载 {{ exported.filename }}
        </n-button>
      </template>
    </n-modal>
  </div>
</template>
