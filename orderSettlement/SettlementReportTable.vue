<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { exportSettlementReport, fetchSettlementReport } from '../api/orderSettlement'
import type { SettlementDateBasis, SettlementDay, SettlementFilters, SettlementReport } from '../api/orderSettlement'
import type { CatalogExport } from '../api/catalogTransfer'
import { centsToYuan } from '../product/sku'

const props = defineProps<{ basis: SettlementDateBasis; filters: SettlementFilters }>()
const message = useMessage()
const title = computed(() => props.basis === 'applied' ? '按申请时间统计' : '按达标时间统计')
const allCards = computed(() => props.filters.card_id === undefined)
const report = ref<SettlementReport | null>(null)
const failure = ref('')
const loading = ref(false)
const exporting = ref(false)
const exported = ref<CatalogExport | null>(null)
const showExport = ref(false)
const pagination = reactive({
  page: 1,
  pageSize: 10,
  itemCount: 0,
  showSizePicker: true,
  pageSizes: [10, 20, 50, 100],
  prefix: ({ itemCount }: { itemCount?: number }) => `共 ${itemCount ?? 0} 天`,
})
let requestId = 0

const sourceColumns: DataTableColumns<SettlementDay> = [
  { title: '科启达标单数', key: 'keqi_count', align: 'right' },
  { title: '科启金额（元）', key: 'keqi_amount', align: 'right', render: row => 'keqi_amount' in row ? centsToYuan(row.keqi_amount) : '—' },
  { title: '其他达标单数', key: 'other_count', align: 'right' },
  { title: '其他金额（元）', key: 'other_amount', align: 'right', render: row => 'other_amount' in row ? centsToYuan(row.other_amount) : '—' },
]
const priceColumns: DataTableColumns<SettlementDay> = [
  { title: '当日规则价（元）', key: 'settlement_price', align: 'right', render: row => 'settlement_price' in row ? centsToYuan(row.settlement_price) : '—' },
]
const columns = computed<DataTableColumns<SettlementDay>>(() => [
  { title: props.basis === 'applied' ? '申请日期' : '达标日期', key: 'date' },
  ...(allCards.value ? sourceColumns : report.value?.price_date_basis === props.basis ? priceColumns : []),
  { title: allCards.value ? '达标总单数' : '达标单数', key: 'order_count', align: 'right' },
  { title: '结算总价（元）', key: 'total_amount', align: 'right', render: row => centsToYuan(row.total_amount) },
])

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
    const { data, error } = await fetchSettlementReport({ ...props.filters, date_basis: props.basis, page: pagination.page, step: pagination.pageSize })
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

async function handleExport() {
  if (exporting.value || !report.value)
    return
  if (report.value.total > 10000) {
    message.warning('单次最多导出 10000 天，请缩小日期范围后查询')
    return
  }
  exporting.value = true
  try {
    const applied = props.filters
    const { data, error } = await exportSettlementReport({ ...applied, date_basis: props.basis })
    if (error || !data || applied !== props.filters)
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

watch(() => props.filters, () => {
  showExport.value = false
  changePage(1)
}, { immediate: true })
</script>

<template>
  <n-card :title="title" class="shadow-sm rounded-5px mt-5px">
    <template #header-extra>
      <n-space>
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
      :pagination="pagination" :summary="summaryRow" :scroll-x="allCards ? 1000 : 600"
      @update:page="changePage" @update:page-size="changePageSize"
    />
  </n-card>
  <n-modal v-model:show="showExport" preset="card" :title="`${title} · 导出日报`" class="w-520px max-w-95vw">
    <template v-if="exported">
      <p class="mb-12px">
        已导出 {{ exported.total }} 天的结算明细及合计。
      </p>
      <n-button tag="a" type="primary" :href="exported.url" :download="exported.filename" target="_blank" rel="noopener noreferrer">
        下载 {{ exported.filename }}
      </n-button>
    </template>
  </n-modal>
</template>
