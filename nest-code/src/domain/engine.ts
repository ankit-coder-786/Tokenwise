import { Decimal } from 'decimal.js';
import { BillingConfig, fmtMoney, toDec } from './config.js';
import { RawUsageEvent } from './normalize.js';
import { ExclusionReason, ValidatedEvent, validateEvent } from './validate.js';
import { deduplicateEvents } from './dedupe.js';
import { allocatePlatformFeeCents, DeptDirectCost, formatSummaryDeptRow } from './chargeback.js';

// ============================================================================
// Data Structures & Interfaces
// ============================================================================

export interface PriceRow {
  model: string;
  effective_from: string; // YYYY-MM-DD
  input_usd_per_mtok: string;
  cached_input_usd_per_mtok: string;
  output_usd_per_mtok: string;
}

export interface AliasRow {
  alias: string;
  model: string;
}

export interface DeptRow {
  department_code: string;
  department_name: string;
  monthly_budget_usd: string;
}

export interface ProjectRow {
  project_code: string;
  project_name: string;
  owning_department_code: string;
}

export interface UserDeptRow {
  user_email: string;
  department_code: string;
  effective_from: string; // YYYY-MM-DD
}

export interface EngineInput {
  config: BillingConfig;
  usageEvents: RawUsageEvent[];
  priceSheet: PriceRow[];
  aliases: AliasRow[];
  departments: DeptRow[];
  projects: ProjectRow[];
  userDeptHistory: UserDeptRow[];
}

// ============================================================================
// Core Billing & Chargeback Engine
// ============================================================================

/**
 * Processes raw LLM usage events against pricing sheets, aliases, and organizational
 * hierarchies to produce department chargebacks, exclusion logs, and cost drilldowns.
 */
export function runTokenwiseEngine(input: EngineInput) {
  const { config } = input;

  // --------------------------------------------------------------------------
  // 1. Build Lookup Maps & Normalize Reference Data
  // --------------------------------------------------------------------------

  // Map model aliases (lowercase) -> canonical model names (lowercase)
  const aliasMap = new Map<string, string>();
  for (const a of input.aliases) {
    aliasMap.set(a.alias.trim().toLowerCase(), a.model.trim().toLowerCase());
  }

  // Group pricing tiers by normalized model name and sort chronologically
  const pricesByModel = new Map<string, PriceRow[]>();
  for (const p of input.priceSheet) {
    const key = p.model.trim().toLowerCase();
    const list = pricesByModel.get(key) ?? [];
    list.push({ ...p, model: key, effective_from: p.effective_from.trim() });
    pricesByModel.set(key, list);
  }
  for (const list of pricesByModel.values()) {
    list.sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  }

  // Index departments by normalized uppercase department code
  const deptMap = new Map<string, DeptRow>();
  for (const d of input.departments) {
    const code = d.department_code.trim().toUpperCase();
    deptMap.set(code, {
      ...d,
      department_code: code,
      department_name: d.department_name.trim(),
      monthly_budget_usd: d.monthly_budget_usd.trim(),
    });
  }

  // Map uppercase project codes -> owning department codes
  const projectOwner = new Map<string, string>();
  for (const pr of input.projects) {
    projectOwner.set(
      pr.project_code.trim().toUpperCase(),
      pr.owning_department_code.trim().toUpperCase()
    );
  }

  // Group user-to-department assignments by email and sort chronologically
  const historyByUser = new Map<string, UserDeptRow[]>();
  for (const h of input.userDeptHistory) {
    const email = h.user_email.trim().toLowerCase();
    const list = historyByUser.get(email) ?? [];
    list.push({
      user_email: email,
      department_code: h.department_code.trim().toUpperCase(),
      effective_from: h.effective_from.trim(),
    });
    historyByUser.set(email, list);
  }
  for (const list of historyByUser.values()) {
    list.sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  }

  // --------------------------------------------------------------------------
  // 2. Deduplicate & Validate Usage Events
  // --------------------------------------------------------------------------

  const excludedCounts: Record<ExclusionReason | 'DUPLICATE_EXACT' | 'DUPLICATE_CONFLICT', number> = {
    DUPLICATE_EXACT: 0,
    DUPLICATE_CONFLICT: 0,
    INVALID_TIMESTAMP: 0,
    OUT_OF_PERIOD: 0,
    INVALID_TOKENS: 0,
    CACHED_EXCEEDS_INPUT: 0,
    INVALID_STATUS: 0,
  };

  // Audit log for all dropped, invalid, or unpriced events
  const exclusionRows: Array<{
    kind: string;
    reason: string;
    event_id: string;
    model: string;
    payload: unknown;
  }> = [];

  // Remove exact and conflicting duplicate event IDs
  const { unique, duplicates } = deduplicateEvents(input.usageEvents);
  for (const dup of duplicates) {
    excludedCounts[dup.reason] += 1;
    exclusionRows.push({
      kind: dup.reason,
      reason: dup.reason,
      event_id: dup.row.event_id,
      model: dup.row.model,
      payload: dup.row,
    });
  }

  // Validate remaining unique events against schema and billing period rules
  let errorEvents = 0;
  const validEvents: ValidatedEvent[] = [];
  for (const row of unique) {
    const res = validateEvent(row, config);
    if (!res.ok) {
      excludedCounts[res.reason] += 1;
      exclusionRows.push({
        kind: 'EXCLUDED',
        reason: res.reason,
        event_id: row.event_id,
        model: row.model,
        payload: row,
      });
      continue;
    }

    // Track failed API calls separately; do not bill error events
    if (res.value.status === 'error') {
      errorEvents += 1;
      continue;
    }

    validEvents.push(res.value);
  }

  // --------------------------------------------------------------------------
  // 3. Initialize Cost Accumulators & Trackers
  // --------------------------------------------------------------------------

  const unpricedCounts = { UNKNOWN_MODEL: 0, NO_PRICE_IN_EFFECT: 0 };
  const unpricedByModel: Record<string, number> = {};
  const attributionCounts = { USER: 0, PROJECT: 0, UNALLOCATED: 0 };
  const billedTokens = { input: 0, cached_input: 0, output: 0 };

  // Initialize direct cost state for every known department
  const deptState = new Map<string, DeptDirectCost>();
  for (const d of deptMap.values()) {
    deptState.set(d.department_code, {
      department_code: d.department_code,
      department_name: d.department_name,
      budget_usd: d.monthly_budget_usd || null,
      direct_cost_unrounded: new Decimal(0),
      daily_direct_unrounded: {},
    });
  }

  let unallocatedDirect = new Decimal(0);
  const costByModel = new Map<string, Decimal>();
  const costByPeriod = new Map<string, Decimal>();
  const costByUser = new Map<string, Decimal>();

  // Granular breakdown per department (including 'UNALLOCATED') for drilldowns
  const deptBreakdown = new Map<
    string,
    { byUser: Map<string, Decimal>; byModel: Map<string, Decimal>; daily: Record<string, Decimal> }
  >();
  const ensureDeptBreakdown = (code: string) => {
    let b = deptBreakdown.get(code);
    if (!b) {
      b = { byUser: new Map(), byModel: new Map(), daily: {} };
      deptBreakdown.set(code, b);
    }
    return b;
  };

  // Pre-seed tracker for every model + effective_from tier in the price sheet
  const pricePeriodsUsed: Array<{
    model: string;
    effective_from: string;
    cost_unrounded: Decimal;
    events: number;
  }> = [];
  const periodTracker = new Map<
    string,
    { model: string; effective_from: string; cost_unrounded: Decimal; events: number }
  >();
  for (const p of input.priceSheet) {
    const model = p.model.trim().toLowerCase();
    const key = `${model}@${p.effective_from.trim()}`;
    if (!periodTracker.has(key)) {
      periodTracker.set(key, {
        model,
        effective_from: p.effective_from.trim(),
        cost_unrounded: new Decimal(0),
        events: 0,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. Price Calculation & Department Attribution Loop
  // --------------------------------------------------------------------------

  for (const ev of validEvents) {
    // Resolve canonical model name directly or via alias mapping
    const resolvedModel = pricesByModel.has(ev.model) ? ev.model : aliasMap.get(ev.model);
    if (!resolvedModel || !pricesByModel.has(resolvedModel)) {
      unpricedCounts.UNKNOWN_MODEL += 1;
      unpricedByModel[ev.model] = (unpricedByModel[ev.model] ?? 0) + 1;
      exclusionRows.push({
        kind: 'UNPRICED',
        reason: 'UNKNOWN_MODEL',
        event_id: ev.event_id,
        model: ev.model,
        payload: ev,
      });
      continue;
    }

    // Find the most recent pricing tier effective on or before the event's UTC date
    const candidates = pricesByModel.get(resolvedModel)!.filter((p) => p.effective_from <= ev.utc_date);
    const priceRow = candidates.at(-1);
    if (!priceRow) {
      unpricedCounts.NO_PRICE_IN_EFFECT += 1;
      unpricedByModel[ev.model] = (unpricedByModel[ev.model] ?? 0) + 1;
      exclusionRows.push({
        kind: 'UNPRICED',
        reason: 'NO_PRICE_IN_EFFECT',
        event_id: ev.event_id,
        model: ev.model,
        payload: ev,
      });
      continue;
    }

    // Calculate token costs (rates are per 1,000,000 tokens; cached tokens are subtracted from total input)
    const uncached = new Decimal(ev.input_tokens - ev.cached_input_tokens);
    const cached = new Decimal(ev.cached_input_tokens);
    const output = new Decimal(ev.output_tokens);

    const cost = uncached
      .mul(toDec(priceRow.input_usd_per_mtok))
      .plus(cached.mul(toDec(priceRow.cached_input_usd_per_mtok)))
      .plus(output.mul(toDec(priceRow.output_usd_per_mtok)))
      .div(1_000_000);

    // Update global token and cost metrics
    billedTokens.input += ev.input_tokens;
    billedTokens.cached_input += ev.cached_input_tokens;
    billedTokens.output += ev.output_tokens;

    costByModel.set(resolvedModel, (costByModel.get(resolvedModel) ?? new Decimal(0)).plus(cost));

    const periodKey = `${resolvedModel}@${priceRow.effective_from}`;
    costByPeriod.set(periodKey, (costByPeriod.get(periodKey) ?? new Decimal(0)).plus(cost));

    const pt = periodTracker.get(periodKey);
    if (pt) {
      pt.cost_unrounded = pt.cost_unrounded.plus(cost);
      pt.events += 1;
    }

    if (ev.user_email) {
      costByUser.set(ev.user_email, (costByUser.get(ev.user_email) ?? new Decimal(0)).plus(cost));
    }

    // BR-13 & BR-14 Attribution:
    // Priority 1: User's active department on the event date
    // Priority 2: Project's owning department
    // Fallback: UNALLOCATED
    let deptCode = 'UNALLOCATED';
    let source: 'USER' | 'PROJECT' | 'UNALLOCATED' = 'UNALLOCATED';

    const hist = ev.user_email
      ? historyByUser.get(ev.user_email)?.filter((h) => h.effective_from <= ev.utc_date)
      : undefined;

    if (hist && hist.length > 0) {
      const candidate = hist.at(-1)!.department_code;
      deptCode = deptMap.has(candidate) ? candidate : 'UNALLOCATED';
      source = 'USER';
    } else if (ev.project_code && projectOwner.has(ev.project_code)) {
      const candidate = projectOwner.get(ev.project_code)!;
      deptCode = deptMap.has(candidate) ? candidate : 'UNALLOCATED';
      source = 'PROJECT';
    }

    attributionCounts[source] += 1;

    // Update department-level drilldown metrics
    const dayNum = Number(ev.utc_date.slice(8, 10));
    const bd = ensureDeptBreakdown(deptCode);
    bd.byModel.set(resolvedModel, (bd.byModel.get(resolvedModel) ?? new Decimal(0)).plus(cost));
    if (ev.user_email) {
      bd.byUser.set(ev.user_email, (bd.byUser.get(ev.user_email) ?? new Decimal(0)).plus(cost));
    }
    bd.daily[ev.utc_date] = (bd.daily[ev.utc_date] ?? new Decimal(0)).plus(cost);

    // Accumulate unrounded direct spend
    if (deptCode === 'UNALLOCATED') {
      unallocatedDirect = unallocatedDirect.plus(cost);
    } else {
      const st = deptState.get(deptCode)!;
      st.direct_cost_unrounded = st.direct_cost_unrounded.plus(cost);
      st.daily_direct_unrounded[dayNum] = (st.daily_direct_unrounded[dayNum] ?? new Decimal(0)).plus(cost);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Platform Fee Allocation & Rounding Reconciliation
  // --------------------------------------------------------------------------

  const deptList = Array.from(deptState.values()).sort((a, b) =>
    a.department_code.localeCompare(b.department_code)
  );

  // Distribute platform fee proportionally across departments with direct usage
  const shares = allocatePlatformFeeCents(deptList, config.platformFeeUsd);
  const hasUsage = deptList.some((d) => d.direct_cost_unrounded.gt(0));

  const departments = deptList.map((d) => {
    const share = shares.get(d.department_code) ?? new Decimal(0);
    return formatSummaryDeptRow(d, share, config.daysInMonth, config.billingMonth);
  });

  // Sum rounded department totals to ensure report line items reconcile cleanly
  const totalDeptDirectRounded = departments.reduce(
    (acc, d) => acc.plus(toDec(d.direct_cost_usd)),
    new Decimal(0)
  );
  const unallocRoundedStr = fmtMoney(unallocatedDirect);
  const totalDirectRounded = totalDeptDirectRounded.plus(toDec(unallocRoundedStr));
  const platformFeeAllocated = hasUsage ? toDec(fmtMoney(toDec(config.platformFeeUsd))) : new Decimal(0);
  const grandTotal = totalDirectRounded.plus(platformFeeAllocated);

  // --------------------------------------------------------------------------
  // 6. Format Summary, Drilldowns, and Price Sheet Reports
  // --------------------------------------------------------------------------

  // Helper to convert a Decimal Map into an alphabetically sorted key-value USD object
  const sortRecord = (m: Map<string, Decimal>) =>
    Object.fromEntries(
      Array.from(m.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, fmtMoney(v)])
    );

  const sortedUnpricedByModel = Object.fromEntries(
    Object.entries(unpricedByModel).sort(([a], [b]) => a.localeCompare(b))
  );

  // Rank top 5 users by spend (descending), breaking ties alphabetically by email
  const top5Users = Array.from(costByUser.entries())
    .sort(([emailA, costA], [emailB, costB]) => {
      const cmp = costB.cmp(costA);
      return cmp !== 0 ? cmp : emailA.localeCompare(emailB);
    })
    .slice(0, 5)
    .map(([user_email, cost]) => ({ user_email, cost_usd: fmtMoney(cost) }));

  for (const v of periodTracker.values()) pricePeriodsUsed.push(v);

  const summary = {
    billing_month: config.billingMonth,
    rows_in_file: input.usageEvents.length,
    excluded_rows: {
      DUPLICATE_EXACT: excludedCounts.DUPLICATE_EXACT,
      DUPLICATE_CONFLICT: excludedCounts.DUPLICATE_CONFLICT,
      INVALID_TIMESTAMP: excludedCounts.INVALID_TIMESTAMP,
      OUT_OF_PERIOD: excludedCounts.OUT_OF_PERIOD,
      INVALID_TOKENS: excludedCounts.INVALID_TOKENS,
      CACHED_EXCEEDS_INPUT: excludedCounts.CACHED_EXCEEDS_INPUT,
      INVALID_STATUS: excludedCounts.INVALID_STATUS,
    },
    error_events: errorEvents,
    unpriced_events: unpricedCounts,
    unpriced_by_model: sortedUnpricedByModel,
    billed_events: validEvents.length - (unpricedCounts.UNKNOWN_MODEL + unpricedCounts.NO_PRICE_IN_EFFECT),
    billed_tokens: billedTokens,
    attribution_counts: attributionCounts,
    departments,
    unallocated_direct_cost_usd: unallocRoundedStr,
    total_direct_cost_usd: fmtMoney(totalDirectRounded),
    platform_fee_allocated_usd: fmtMoney(platformFeeAllocated),
    grand_total_usd: fmtMoney(grandTotal),
    cost_by_model_usd: sortRecord(costByModel),
    cost_by_price_period_usd: sortRecord(costByPeriod),
    top_5_users_by_cost: top5Users,
  };

  // Build daily cumulative burn-up series (including prorated platform fee) per department
  const drilldowns = Object.fromEntries(
    Array.from(deptBreakdown.entries()).map(([code, bd]) => {
      const deptSummary = departments.find((d) => d.department_code === code);
      const share = toDec(deptSummary?.platform_share_usd ?? '0.00');
      const dailySeries: Array<{ date: string; running_charge_usd: string; budget_usd: string }> = [];

      let cumDirect = new Decimal(0);
      for (let day = 1; day <= config.daysInMonth; day++) {
        const dateStr = `${config.billingMonth}-${String(day).padStart(2, '0')}`;
        cumDirect = cumDirect.plus(bd.daily[dateStr] ?? 0);
        // Prorate the department's platform fee share linearly across the month
        const feeAccrued = share.mul(day).div(config.daysInMonth);

        dailySeries.push({
          date: dateStr,
          running_charge_usd: fmtMoney(cumDirect.plus(feeAccrued)),
          budget_usd: deptSummary?.budget_usd ?? '',
        });
      }

      return [
        code,
        {
          summary: deptSummary ?? null,
          by_user: sortRecord(bd.byUser),
          by_model: sortRecord(bd.byModel),
          daily_series: dailySeries,
        },
      ];
    })
  );

  // Generate utilization and spend report for every defined price tier
  const priceSheetReport = Array.from(periodTracker.values())
    .sort((a, b) => `${a.model}@${a.effective_from}`.localeCompare(`${b.model}@${b.effective_from}`))
    .map((p) => ({
      key: `${p.model}@${p.effective_from}`,
      model: p.model,
      effective_from: p.effective_from,
      events: p.events,
      cost_usd: fmtMoney(p.cost_unrounded),
    }));

  return { summary, exclusionRows, drilldowns, priceSheetReport };
}