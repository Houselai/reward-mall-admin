<script setup lang="ts">
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { saveOrderSettlementPrice } from '../api/orderSettlement'
import type { OrderSettlementPrice, SettlementOrderType } from '../api/orderSettlement'
import { centsToYuan, yuanToCents } from '../product/sku'

const props = defineProps<{ order: OrderSettlementPrice; orderType: SettlementOrderType }>()
const emit = defineEmits<{ (event: 'saved'): void }>()
const message = useMessage()
const editing = ref(false)
const price = ref('')
const saving = ref(false)
const failure = ref('')

function openEdit() {
  price.value = props.order.missing_price_date && props.order.custom_settlement_price === null ? '' : centsToYuan(props.order.settlement_price)
  failure.value = ''
  editing.value = true
}

async function save(input: string | null) {
  if (saving.value)
    return
  try {
    const cents = input === null ? null : yuanToCents(input.trim(), '结算价格')
    saving.value = true
    const { error } = await saveOrderSettlementPrice(props.orderType, props.order.id, cents)
    if (error) {
      failure.value = error.msg || '保存失败，请刷新列表后重试'
      return
    }
    editing.value = false
    message.success(cents === null ? '已恢复自动计价' : '订单结算价已保存')
    emit('saved')
  }
  catch (error) {
    failure.value = saving.value ? '保存结果未确认，请刷新列表核对' : (error instanceof Error ? error.message : '请输入有效金额')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <n-space align="center" :size="6">
    <n-tag v-if="order.missing_price_date && order.custom_settlement_price === null" type="warning" size="small">
      缺少计价日期
    </n-tag>
    <span v-else>{{ centsToYuan(order.settlement_price) }}</span>
    <n-tag v-if="order.can_edit_settlement_price && order.custom_settlement_price !== null" size="small">
      自定义
    </n-tag>
    <n-button v-if="order.can_edit_settlement_price" text type="primary" aria-label="编辑结算价" @click="openEdit">
      编辑
    </n-button>
  </n-space>
  <n-modal v-if="editing" v-model:show="editing" preset="card" title="编辑订单结算价" class="w-420px max-w-95vw" :mask-closable="false" :closable="!saving" :close-on-esc="!saving">
    <n-form @submit.prevent="save(price)">
      <n-form-item label="结算价格（元）" required :feedback="failure || undefined" :validation-status="failure ? 'error' : undefined">
        <n-input v-model:value="price" placeholder="0.00" :disabled="saving" @update:value="failure = ''" />
      </n-form-item>
      <p class="mb-15px">
        保存后，该订单按输入价格结算。后续卡种调价仅影响自动计价订单。
      </p>
      <n-alert v-if="order.missing_price_date" type="warning" class="mb-15px">
        该订单缺少计价日期，自动计价时暂不计入日报。手动设置价格后，仅计入有对应日期的日报。
      </n-alert>
      <n-space justify="end">
        <n-button v-if="order.custom_settlement_price !== null" :disabled="saving" @click="save(null)">
          恢复自动计价
        </n-button>
        <n-button :disabled="saving" @click="editing = false">
          取消
        </n-button>
        <n-button type="primary" attr-type="submit" :loading="saving" :disabled="saving">
          保存
        </n-button>
      </n-space>
    </n-form>
  </n-modal>
</template>
