<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { format, parseISO, subDays } from 'date-fns'
import { fetchSettlementPrices, saveSettlementPrices, settlementSources } from '../api/orderSettlement'
import type { SettlementConfig, SettlementDateBasis, SettlementOrderType } from '../api/orderSettlement'
import { centsToYuan, yuanToCents } from '../product/sku'
import SettlementCardSelect from './SettlementCardSelect.vue'

const props = defineProps<{ initialCardId: number | null; optionsVersion: number }>()
const emit = defineEmits<{ (event: 'close'): void; (event: 'saved'): void }>()
const message = useMessage()
const cardId = ref(props.initialCardId)
const orderType = ref<SettlementOrderType | null>(null)
const cardName = ref('')
const priceDateBasis = ref<SettlementDateBasis>('applied')
const savedBasis = ref<SettlementDateBasis | null>(null)
const version = ref<number | null>(null)
const rows = ref<{ key: number; start: string | null; price: string }[]>([])
const loading = ref(false)
const saving = ref(false)
const failure = ref('')
let nextKey = 0

function fillForm(config: SettlementConfig) {
  cardId.value = config.id
  orderType.value = config.order_type
  cardName.value = config.card_name
  priceDateBasis.value = config.price_date_basis
  savedBasis.value = config.price_date_basis
  version.value = config.version
  rows.value = config.rules.map(rule => ({
    key: ++nextKey, start: rule.start_date, price: centsToYuan(rule.settlement_price),
  }))
}

async function selectCard(id: number | null) {
  cardId.value = id
  version.value = null
  failure.value = ''
  if (id === null) {
    orderType.value = null
    cardName.value = ''
    priceDateBasis.value = 'applied'
    savedBasis.value = null
    rows.value = [{ key: ++nextKey, start: null, price: '' }]
    return
  }
  loading.value = true
  try {
    const { data, error } = await fetchSettlementPrices(id)
    if (error || !data)
      throw new Error(error?.msg || '价格配置加载失败')
    fillForm(data)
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
  if ((cardId.value !== null && version.value === null) || loading.value || saving.value)
    return
  try {
    if (!orderType.value || !cardName.value.trim())
      throw new Error('请填写订单来源和卡种名称')
    const rules = rows.value.map((row, index) => {
      if (index > 0 && (!row.start || row.start <= (rows.value[index - 1].start ?? '')))
        throw new Error(`第 ${index + 1} 段须填写生效日期，且晚于上一段`)
      return { start_date: row.start, settlement_price: yuanToCents(row.price.trim(), `第 ${index + 1} 段结算价`) }
    })
    saving.value = true
    const { data, error } = await saveSettlementPrices({
      ...(cardId.value !== null && version.value !== null ? { card_id: cardId.value, version: version.value } : {}),
      order_type: orderType.value,
      card_name: cardName.value.trim(),
      price_date_basis: priceDateBasis.value,
      rules,
    })
    if (error || !data) {
      failure.value = error?.msg || '价格配置保存失败'
      return
    }
    fillForm(data)
    failure.value = ''
    message.success('卡种配置已保存')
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

onMounted(() => selectCard(props.initialCardId))
</script>

<template>
  <n-modal
    :show="true" preset="card" title="设置结算价格"
    class="w-760px max-w-95vw" :mask-closable="false" :closable="!saving" :close-on-esc="!saving"
    @update:show="emit('close')"
  >
    <div class="flex items-start gap-12px mb-16px">
      <SettlementCardSelect
        :key="optionsVersion" :value="cardId" :disabled="loading || saving" editing
        @update:value="selectCard"
      />
      <n-button :disabled="loading || saving" @click="selectCard(null)">
        新增卡种
      </n-button>
    </div>
    <n-alert v-if="failure" type="error" class="mb-12px">
      {{ failure }}
      <n-button v-if="cardId !== null" size="small" :disabled="loading || saving" @click="selectCard(cardId)">
        {{ version === null ? '重试' : '放弃修改并重新读取' }}
      </n-button>
    </n-alert>
    <n-spin :show="loading">
      <template v-if="cardId === null || version !== null">
        <n-form label-placement="top" :disabled="loading || saving">
          <n-form-item label="订单来源" required>
            <n-select v-model:value="orderType" :options="settlementSources" :disabled="cardId !== null || saving" placeholder="请选择来源" />
          </n-form-item>
          <n-form-item label="卡种名称" required>
            <n-input v-model:value="cardName" :maxlength="128" placeholder="请输入结算使用的卡种名称" />
            <template #feedback>
              卡种名称用于匹配科启的产品名称或其他订单的申请卡种。改名后，历史订单会重新匹配。
            </template>
          </n-form-item>
          <n-form-item label="计价时间" required>
            <n-radio-group v-model:value="priceDateBasis">
              <n-space>
                <n-radio value="applied">
                  按申请时间
                </n-radio>
                <n-radio value="qualified">
                  按达标时间
                </n-radio>
              </n-space>
            </n-radio-group>
          </n-form-item>
        </n-form>
        <n-alert v-if="savedBasis && savedBasis !== priceDateBasis" type="warning" class="mb-12px">
          保存后，该卡种的历史自动计价订单将按新的计价时间重新计算。已设自定义价的订单保持原价。
        </n-alert>
        <p class="mb-12px">
          自动计价使用{{ priceDateBasis === 'applied' ? '申请日' : '达标日' }}生效的规则价。缺少该日期时，自动计价订单暂不计入日报。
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
        关闭
      </n-button>
      <n-button type="primary" :loading="saving" :disabled="(cardId !== null && version === null) || loading || saving" @click="save">
        {{ cardId === null ? '保存新卡种' : '保存修改' }}
      </n-button>
    </n-space>
  </n-modal>
</template>
