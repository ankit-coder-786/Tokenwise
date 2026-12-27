import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { describe, expect, it } from 'vitest';
import { runTokenwiseEngine } from '../../src/domain/engine.js';
import { DEFAULT_CONFIG } from '../../src/domain/config.js';

const DATA_DIR = path.resolve(process.cwd(), './src/data');
const OUT_FILE = path.resolve(process.cwd(), './results/summary.json');

function readCsv<T>(filename: string): T[] {
  const filePath = path.join(DATA_DIR, filename);
  return parse(fs.readFileSync(filePath, 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    trim: false,
  }) as T[];
}

describe('Tokenwise engine dry run (data/ pack)', () => {
  it('processes the 2026-11 CSVs and writes a spec-compliant results/summary.json', () => {
    const out = runTokenwiseEngine({
      config: DEFAULT_CONFIG,
      usageEvents: readCsv('usage_events.csv'),
      priceSheet: readCsv('price_sheet.csv'),
      aliases: readCsv('model_aliases.csv'),
      departments: readCsv('departments.csv'),
      projects: readCsv('projects.csv'),
      userDeptHistory: readCsv('user_department_history.csv'),
    });

    const { summary } = out;

    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2));

    expect(summary.billing_month).toBe(DEFAULT_CONFIG.billingMonth);
    expect(summary.rows_in_file).toBeGreaterThan(0);

    // Required zero-count keys must always be present
    expect(Object.keys(summary.excluded_rows).sort()).toEqual([
      'CACHED_EXCEEDS_INPUT',
      'DUPLICATE_CONFLICT',
      'DUPLICATE_EXACT',
      'INVALID_STATUS',
      'INVALID_TIMESTAMP',
      'INVALID_TOKENS',
      'OUT_OF_PERIOD',
    ]);
    expect(Object.keys(summary.unpriced_events).sort()).toEqual([
      'NO_PRICE_IN_EFFECT',
      'UNKNOWN_MODEL',
    ]);
    expect(Object.keys(summary.attribution_counts).sort()).toEqual([
      'PROJECT',
      'UNALLOCATED',
      'USER',
    ]);

    // Sorting checks
    const deptCodes = summary.departments.map((d) => d.department_code);
    expect(deptCodes).toEqual([...deptCodes].sort((a, b) => a.localeCompare(b)));

    const unpricedModels = Object.keys(summary.unpriced_by_model);
    expect(unpricedModels).toEqual([...unpricedModels].sort((a, b) => a.localeCompare(b)));

    // Totals check (exact cents via integer comparison)
    const toCents = (usd: string) => Math.round(Number(usd) * 100);
    expect(toCents(summary.total_direct_cost_usd) + toCents(summary.platform_fee_allocated_usd)).toBe(
      toCents(summary.grand_total_usd),
    );
  });
});