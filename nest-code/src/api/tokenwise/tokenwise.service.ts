// src/api/tokenwise.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { parse } from 'csv-parse/sync';
import { ImportBatchEntity } from '../../database/entities/import-batch.entity.js';
import { DepartmentChargeEntity } from '../../database/entities/department-charge.entity.js';
import { ExclusionEntity } from '../../database/entities/exclusion.entity.js';
import { MonthReportEntity } from '../../database/entities/month-report.entity.js';
import { DEFAULT_CONFIG } from '../../domain/config.js';
import { RawUsageEvent } from '../../domain/normalize.js';
import { AliasRow, DeptRow, PriceRow, ProjectRow, runTokenwiseEngine, UserDeptRow } from '../../domain/engine.js';

function parseCsv<T>(buf?: Buffer): T[] {
  if (!buf || buf.length === 0) return [];
  return parse(buf.toString('utf8'), { columns: true, skip_empty_lines: true, trim: false }) as T[];
}

@Injectable()
export class TokenwiseService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ImportBatchEntity) private readonly batches: Repository<ImportBatchEntity>,
    @InjectRepository(DepartmentChargeEntity) private readonly deptCharges: Repository<DepartmentChargeEntity>,
    @InjectRepository(ExclusionEntity) private readonly exclusions: Repository<ExclusionEntity>,
    @InjectRepository(MonthReportEntity) private readonly reports: Repository<MonthReportEntity>,
  ) {}

  async importFiles(files: Record<string, Express.Multer.File[]>, billingMonth?: string) {
    const config = { ...DEFAULT_CONFIG, billingMonth: billingMonth || DEFAULT_CONFIG.billingMonth };

    const result = runTokenwiseEngine({
      config,
      usageEvents: parseCsv<RawUsageEvent>(files.usage_events?.[0]?.buffer),
      priceSheet: parseCsv<PriceRow>(files.price_sheet?.[0]?.buffer),
      aliases: parseCsv<AliasRow>(files.model_aliases?.[0]?.buffer),
      departments: parseCsv<DeptRow>(files.departments?.[0]?.buffer),
      projects: parseCsv<ProjectRow>(files.projects?.[0]?.buffer),
      userDeptHistory: parseCsv<UserDeptRow>(files.user_department_history?.[0]?.buffer),
    });

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(DepartmentChargeEntity, { billing_month: config.billingMonth });
      await manager.delete(ExclusionEntity, { billing_month: config.billingMonth });
      await manager.delete(MonthReportEntity, { billing_month: config.billingMonth });

      const existing = await manager.findOne(ImportBatchEntity, {
        where: { billing_month: config.billingMonth },
      });
      const batch = manager.create(ImportBatchEntity, {
        id: existing?.id,
        billing_month: config.billingMonth,
        summary_json: result.summary as unknown as Record<string, unknown>,
      });
      await manager.save(ImportBatchEntity, batch);

      const deptRows = result.summary.departments.map((d) =>
        manager.create(DepartmentChargeEntity, {
          billing_month: config.billingMonth,
          department_code: d.department_code,
          department_name: d.department_name,
          direct_cost_usd: d.direct_cost_usd,
          platform_share_usd: d.platform_share_usd,
          total_charge_usd: d.total_charge_usd,
          budget_usd: d.budget_usd === '' ? null : d.budget_usd,
          pct_of_budget: d.pct_of_budget === '' ? null : d.pct_of_budget,
          status: d.status,
          breach_date: d.breach_date,
        }),
      );
      await manager.save(DepartmentChargeEntity, deptRows);

      const exRows = result.exclusionRows.map((ex) =>
        manager.create(ExclusionEntity, {
          billing_month: config.billingMonth,
          kind: ex.kind,
          reason: ex.reason,
          event_id: ex.event_id || null,
          model: ex.model || null,
          payload: (ex.payload ?? {}) as Record<string, unknown>,
        }),
      );
      if (exRows.length) await manager.save(ExclusionEntity, exRows, { chunk: 500 });

      await manager.save(
        MonthReportEntity,
        manager.create(MonthReportEntity, {
          billing_month: config.billingMonth,
          drilldowns_json: result.drilldowns as unknown as Record<string, unknown>,
          price_sheet_json: result.priceSheetReport as unknown[],
        }),
      );
    });

    return {
      billing_month: config.billingMonth,
      rows_in_file: result.summary.rows_in_file,
      billed_events: result.summary.billed_events,
      excluded_total: Object.values(result.summary.excluded_rows).reduce((a, b) => a + b, 0),
      unpriced_total:
        result.summary.unpriced_events.UNKNOWN_MODEL + result.summary.unpriced_events.NO_PRICE_IN_EFFECT,
    };
  }

  async getSummary(month = DEFAULT_CONFIG.billingMonth) {
    const batch = await this.batches.findOne({ where: { billing_month: month } });
    if (!batch) throw new NotFoundException(`No import for ${month}`);
    return batch.summary_json;
  }

  async getDepartments(month = DEFAULT_CONFIG.billingMonth) {
    const summary = (await this.getSummary(month)) as Record<string, unknown>;
    return {
      billing_month: month,
      unallocated_direct_cost_usd: summary.unallocated_direct_cost_usd,
      platform_fee_allocated_usd: summary.platform_fee_allocated_usd,
      grand_total_usd: summary.grand_total_usd,
      departments: summary.departments,
    };
  }

  async getDepartmentDetail(code: string, month = DEFAULT_CONFIG.billingMonth) {
    const report = await this.reports.findOne({ where: { billing_month: month } });
    if (!report) throw new NotFoundException(`No report for ${month}`);
    const drilldowns = report.drilldowns_json as Record<string, unknown>;
    const detail = drilldowns[code.toUpperCase()];
    if (!detail) throw new NotFoundException(`Department ${code} not found`);
    return detail;
  }

  async getExclusions(month = DEFAULT_CONFIG.billingMonth) {
    const items = await this.exclusions.find({
      where: { billing_month: month },
      order: { id: 'ASC' },
    });
    return { billing_month: month, items };
  }

  async getPrices(month = DEFAULT_CONFIG.billingMonth) {
    const report = await this.reports.findOne({ where: { billing_month: month } });
    if (!report) throw new NotFoundException(`No report for ${month}`);
    return { billing_month: month, periods: report.price_sheet_json };
  }

  async getChargebackCsv(month = DEFAULT_CONFIG.billingMonth): Promise<string> {
    const summary = (await this.getSummary(month)) as { departments: Array<Record<string, string>> };
    const header =
      'department_code,department_name,direct_cost_usd,platform_share_usd,total_charge_usd,budget_usd,pct_of_budget,status,breach_date';
    const lines = summary.departments.map((d) =>
      [
        d.department_code,
        `"${d.department_name.replace(/"/g, '""')}"`,
        d.direct_cost_usd,
        d.platform_share_usd,
        d.total_charge_usd,
        d.budget_usd,
        d.pct_of_budget,
        d.status,
        d.breach_date,
      ].join(','),
    );
    return [header, ...lines].join('\n');
  }
}