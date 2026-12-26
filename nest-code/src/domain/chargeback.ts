import {Decimal} from 'decimal.js';
import { fmtMoney, toDec } from './config.js';

export interface DeptDirectCost {
    department_code: string;
    department_name: string;
    budget_usd: string | null;
    direct_cost_unrounded: Decimal;
    daily_direct_unrounded: Record<number, Decimal>; // day 1..30
}

export function allocatePlatformFeeCents(
    departments: DeptDirectCost[],
    platformFeeUsd: string,
): Map<string, Decimal> {
    const shares = new Map<string, Decimal>();
    for (const d of departments) shares.set(d.department_code, new Decimal(0));

    const eligible = departments.filter(
        (d) => d.department_code !== 'UNALLOCATED' && d.direct_cost_unrounded.gt(0),
    );
    if (eligible.length === 0) return shares;

    const totalDirect = eligible.reduce((acc, d) => acc.plus(d.direct_cost_unrounded), new Decimal(0));
    const totalFeeCents = toDec(platformFeeUsd).mul(100).floor();

    const remainders = eligible.map((d) => {
        const exactCents = totalFeeCents.mul(d.direct_cost_unrounded).div(totalDirect);
        const floorCents = exactCents.floor();
        return {
            code: d.department_code,
            floorCents,
            rem: exactCents.minus(floorCents),
        };
    });

    const allocatedFloor = remainders.reduce((acc, r) => acc.plus(r.floorCents), new Decimal(0));
    let leftover = totalFeeCents.minus(allocatedFloor).toNumber();

    remainders.sort((a, b) => {
        const cmp = b.rem.cmp(a.rem);
        return cmp !== 0 ? cmp : a.code.localeCompare(b.code);
    });

    for (let i = 0; i < leftover; i++) {
        remainders[i].floorCents = remainders[i].floorCents.plus(1);
    }

    for (const r of remainders) {
        shares.set(r.code, r.floorCents.div(100));
    }

    return shares;
}

export function findBreachDay(
    dept: DeptDirectCost,
    platformShare: Decimal,
    daysInMonth: number,
    billingMonth: string,
): string {
    if (!dept.budget_usd) return '';
    const budget = toDec(dept.budget_usd);
    let cumulativeDirect = new Decimal(0);

    for (let d = 1; d <= daysInMonth; d++) {
        cumulativeDirect = cumulativeDirect.plus(dept.daily_direct_unrounded[d] ?? 0);
        const feeAccrued = platformShare.mul(d).div(daysInMonth);
        if (cumulativeDirect.plus(feeAccrued).gt(budget)) {
            return `${billingMonth}-${String(d).padStart(2, '0')}`;
        }
    }
    return '';
}

export function formatSummaryDeptRow(
    dept: DeptDirectCost,
    share: Decimal,
    daysInMonth: number,
    billingMonth: string,
) {
    const directRounded = toDec(fmtMoney(dept.direct_cost_unrounded));
    const totalCharge = directRounded.plus(share);
    const breachDate = findBreachDay(dept, share, daysInMonth, billingMonth);

    if (!dept.budget_usd) {
        return {
            department_code: dept.department_code,
            department_name: dept.department_name,
            direct_cost_usd: fmtMoney(dept.direct_cost_unrounded),
            platform_share_usd: fmtMoney(share),
            total_charge_usd: fmtMoney(totalCharge),
            budget_usd: '',
            pct_of_budget: '',
            status: 'No budget',
            breach_date: '',
        };
    }

    const budget = toDec(dept.budget_usd);
    const pctStr = totalCharge.div(budget).mul(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1);
    const pctNum = Number(pctStr);
    const status =
        pctNum < 80 ? 'OK' : pctNum < 100 ? 'Watch' : pctNum < 120 ? 'Over' : 'Critical';

    return {
        department_code: dept.department_code,
        department_name: dept.department_name,
        direct_cost_usd: fmtMoney(dept.direct_cost_unrounded),
        platform_share_usd: fmtMoney(share),
        total_charge_usd: fmtMoney(totalCharge),
        budget_usd: fmtMoney(budget),
        pct_of_budget: pctStr,
        status,
        breach_date: breachDate,
    };
}