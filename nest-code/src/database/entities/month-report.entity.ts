// database/entities/month-report.entity.ts
import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('month_reports')
export class MonthReportEntity {
  @PrimaryColumn({ type: 'text' })
  billing_month!: string;

  @Column({ type: 'jsonb' })
  drilldowns_json!: Record<string, unknown>;

  @Column({ type: 'jsonb' })
  price_sheet_json!: unknown[];

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;
}