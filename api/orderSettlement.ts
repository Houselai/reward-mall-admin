import { giftMallRequest } from '../config/request'
import type { CatalogExport } from './catalogTransfer'

export type SettlementOrderType = 'keqi' | 'other'

export interface SettlementRule {
  start_date: string | null
  settlement_price: number
}

interface SettlementConfig {
  order_type: SettlementOrderType
  version: number
  rules: (SettlementRule & { end_date: string | null })[]
}

export interface SettlementFilters {
  date_from: string
  date_to: string
  order_type?: SettlementOrderType
}

interface SettlementTotals {
  keqi_count: number
  keqi_amount: number
  other_count: number
  other_amount: number
  total_amount: number
}

export interface SettlementDay extends SettlementTotals {
  date: string
}

export interface SettlementReport {
  list: SettlementDay[]
  summary: SettlementTotals
  total: number
  page: number
  step: number
}

const jsonConfig = { headers: { 'Content-Type': 'application/json' } }

export function fetchSettlementPrices(order_type: SettlementOrderType) {
  return giftMallRequest.post<SettlementConfig>('/admin/order_settlement/price_config.json', { order_type }, jsonConfig)
}

export function saveSettlementPrices(order_type: SettlementOrderType, version: number, rules: SettlementRule[]) {
  return giftMallRequest.post<SettlementConfig>('/admin/order_settlement/save_price_config.json', { order_type, version, rules }, jsonConfig)
}

export function fetchSettlementReport(params: SettlementFilters & { page: number; step: number }) {
  return giftMallRequest.post<SettlementReport>('/admin/order_settlement/list.json', params, jsonConfig)
}

export function exportSettlementReport(params: SettlementFilters) {
  return giftMallRequest.post<CatalogExport>('/admin/order_settlement/export.json', params, jsonConfig)
}
