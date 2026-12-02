<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchSettlementCards, settlementSources } from '../api/orderSettlement'
import type { SettlementCard, SettlementOrderType } from '../api/orderSettlement'

const props = defineProps<{ value: number | null; orderType?: SettlementOrderType; disabled?: boolean; editing?: boolean }>()
const emit = defineEmits<{ (event: 'update:value', value: number | null): void }>()
const cards = ref<SettlementCard[]>([])
const loading = ref(false)
const failed = ref(false)
const options = computed(() => {
  const option = (card: SettlementCard) => ({ label: card.card_name, value: card.id })
  if (props.orderType)
    return cards.value.map(option)
  return settlementSources.map(source => ({
    type: 'group' as const, label: source.label, key: source.value,
    children: cards.value.filter(card => card.order_type === source.value)
      .map(card => ({ value: card.id, label: `${card.card_name}（${source.label}）` })),
  })).filter(group => group.children.length)
})

async function load() {
  loading.value = true
  failed.value = false
  try {
    const { data, error } = await fetchSettlementCards(props.orderType)
    if (error || !data)
      throw new Error()
    cards.value = data
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="w-full">
    <n-select
      :value="value" :options="options" :loading="loading" :disabled="disabled" filterable :clearable="!editing"
      :placeholder="editing ? '选择已有卡种' : '全部卡种'" @update:value="emit('update:value', $event)"
    />
    <n-button v-if="failed" text type="error" @click="load">
      卡种加载失败，点击重试
    </n-button>
  </div>
</template>
