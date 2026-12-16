import { giftMallRequest } from '../config/request'
import type { CatalogExport } from './catalogTransfer'

export type SettlementOrderType = 'keqi' | 'other'

export type SettlementDateBasis = 'applied' | 'qualified'

export const settlementSources: { label: string; value: SettlementOrderType }[] = [
  { label: '科启订单', value: 'keqi' }, { label: '其他订单', value: 'other' },
]

export interface OrderSettlementPrice {
  id: number
  settlement_price: number
  custom_settlement_price: number | null
  can_edit_settlement_price: boolean
  missing_price_date: boolean
}

export interface SettlementCard {
  id: number
  order_type: SettlementOrderType
  card_name: string
  price_date_basis: SettlementDateBasis
}

export interface SettlementRule {
  start_date: string | null
  settlement_price: number
}

export interface SettlementConfig extends SettlementCard {
  version: number
  rules: (SettlementRule & { end_date: string | null })[]
}

export interface SettlementFilters {
  date_from: string
  date_to: string
  card_id?: number
}

interface SettlementTotals {
  order_count: number
  total_amount: number
}

interface SettlementSourceTotals extends SettlementTotals {
  keqi_count: number
  keqi_amount: number
  other_count: number
  other_amount: number
}

interface SettlementCardDay extends SettlementTotals {
  settlement_price: number
}

export type SettlementDay = { date: string } & (SettlementSourceTotals | SettlementCardDay | SettlementTotals)

export interface SettlementReport {
  list: SettlementDay[]
  summary: SettlementSourceTotals | SettlementTotals
  price_date_basis: SettlementDateBasis | null
  total: number
  page: number
  step: number
}

const jsonConfig = { headers: { 'Content-Type': 'application/json' } }

export function fetchSettlementCards(order_type?: SettlementOrderType) {
  return giftMallRequest.post<SettlementCard[]>('/admin/order_settlement/card_options.json', { order_type }, jsonConfig)
}

export function fetchSettlementPrices(card_id: number) {
  return giftMallRequest.post<SettlementConfig>('/admin/order_settlement/price_config.json', { card_id }, jsonConfig)
}

export function saveSettlementPrices(params: {
  card_id?: number
  version?: number
  order_type: SettlementOrderType
  card_name: string
  price_date_basis: SettlementDateBasis
  rules: SettlementRule[]
}) {
  return giftMallRequest.post<SettlementConfig>('/admin/order_settlement/save_price_config.json', params, jsonConfig)
}

export function saveOrderSettlementPrice(order_type: SettlementOrderType, order_id: number, custom_settlement_price: number | null) {
  return giftMallRequest.post('/admin/order_settlement/save_order_price.json', { order_type, order_id, custom_settlement_price }, jsonConfig)
}

export function fetchSettlementReport(params: SettlementFilters & { date_basis?: SettlementDateBasis; page: number; step: number }) {
  return giftMallRequest.post<SettlementReport>('/admin/order_settlement/list.json', params, jsonConfig)
}

export function exportSettlementReport(params: SettlementFilters & { date_basis?: SettlementDateBasis }) {
  return giftMallRequest.post<CatalogExport>('/admin/order_settlement/export.json', params, jsonConfig)
}
