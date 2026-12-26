import { Decimal } from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface BillingConfig {
    billingMonth: string;   // eg. 2026-11
    platformFeeUsd: string; // eg. 1200.00
    daysInMonth: number;    // eg. 30
}

export const DEFAULT_CONFIG: BillingConfig = {
    billingMonth: '2026-11',
    platformFeeUsd: '1200.00',
    daysInMonth: 30,
}

export function toDec(value: string | number){
    return new Decimal(value)
}

export function fmtMoney(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function fmtPct(value: Decimal): string {
  return value.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
}