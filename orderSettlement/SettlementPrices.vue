<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { format, parseISO, subDays } from 'date-fns'
import { fetchSettlementPrices, saveSettlementPrices } from '../api/orderSettlement'
import type { SettlementOrderType } from '../api/orderSettlement'
import { centsToYuan, yuanToCents } from '../product/sku'

const props = defineProps<{ orderType: SettlementOrderType }>()
const emit = defineEmits<{ (event: 'close'): void; (event: 'saved'): void }>()
const message = useMessage()
const version = ref<number | null>(null)
const rows = ref<{ key: number; start: string | null; price: string }[]>([])
const loading = ref(false)
const saving = ref(false)
const failure = ref('')
let nextKey = 0

async function load() {
  loading.value = true
  failure.value = ''
  try {
    const { data, error } = await fetchSettlementPrices(props.orderType)
    if (error || !data)
      throw new Error(error?.msg || '价格配置加载失败')
    version.value = data.version
    rows.value = data.rules.map(rule => ({
      key: ++nextKey, start: rule.start_date, price: centsToYuan(rule.settlement_price),
    }))
  }
  catch (error) {
    failure.value = error instanceof Error ? error.message : '价格配置加载失败'
  }
  finally {
    loading.value = false
  }
}

function endDate(index: number) {
  const next = rows.value[index + 1]
  if (!next)
    return '无截止日期'
  return next.start ? format(subDays(parseISO(next.start), 1), 'yyyy-MM-dd') : '待填写下段生效日'
}

function addAfter(index: number) {
  rows.value.splice(index + 1, 0, { key: ++nextKey, start: null, price: '' })
}

async function save() {
  if (version.value === null || loading.value || saving.value)
    return
  try {
    const rules = rows.value.map((row, index) => {
      if (index > 0 && (!row.start || row.start <= (rows.value[index - 1].start ?? '')))
        throw new Error(`第 ${index + 1} 段须填写生效日期，且晚于上一段`)
      return { start_date: row.start, settlement_price: yuanToCents(row.price.trim(), `第 ${index + 1} 段结算价`) }
    })
    saving.value = true
    const { error } = await saveSettlementPrices(props.orderType, version.value, rules)
    if (error) {
      failure.value = error.msg || '价格配置保存失败'
      return
    }
    message.success('结算价格已保存')
    emit('saved')
  }
  catch (error) {
    if (saving.value)
      failure.value = '保存结果未确认，请重新读取价格后核对'
    else
      message.warning(error instanceof Error ? error.message : '请检查价格区间')
  }
  finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <n-modal
    :show="true" preset="card" :title="`${orderType === 'keqi' ? '科启订单' : '其他订单'}结算价格`"
    class="w-760px max-w-95vw" :mask-closable="false" :closable="!saving" :close-on-esc="!saving"
    @update:show="emit('close')"
  >
    <n-alert v-if="failure" type="error" class="mb-12px">
      {{ failure }}
      <n-button size="small" :disabled="loading || saving" @click="load">
        {{ version === null ? '重试' : '放弃修改并重新读取' }}
      </n-button>
    </n-alert>
    <n-spin :show="loading">
      <template v-if="version !== null">
        <p class="mb-12px">
          {{ orderType === 'keqi' ? '科启订单按已达标订单的达标时间结算。' : '其他订单按达标日期结算，缺少达标日期的订单金额为零，也不计入日报。' }}
          修改历史价格后，订单明细、日报及后续导出都会重新计算。
        </p>
        <div class="overflow-x-auto">
          <n-table size="small" :single-line="false" class="min-w-600px">
            <thead>
              <tr><th>生效日期</th><th>截止日期（含）</th><th>每单结算价（元）</th><th>操作</th></tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in rows" :key="row.key">
                <td>
                  <span v-if="index === 0">无开始日期</span>
                  <n-date-picker v-else v-model:formatted-value="row.start" type="date" value-format="yyyy-MM-dd" :disabled="loading || saving" />
                </td>
                <td>{{ endDate(index) }}</td>
                <td><n-input v-model:value="row.price" placeholder="0.00" :disabled="loading || saving" /></td>
                <td>
                  <n-space :wrap="false">
                    <n-button text type="primary" :disabled="loading || saving" @click="addAfter(index)">
                      新增下段
                    </n-button>
                    <n-button v-if="index > 0" text type="error" :disabled="loading || saving" @click="rows.splice(index, 1)">
                      移除
                    </n-button>
                  </n-space>
                </td>
              </tr>
            </tbody>
          </n-table>
        </div>
      </template>
    </n-spin>
    <n-space justify="end" class="mt-16px">
      <n-button :disabled="saving" @click="emit('close')">
        取消
      </n-button>
      <n-button type="primary" :loading="saving" :disabled="version === null || loading || saving" @click="save">
        保存价格
      </n-button>
    </n-space>
  </n-modal>
</template>
