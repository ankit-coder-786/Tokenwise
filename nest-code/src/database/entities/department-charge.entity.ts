// database/entities/department-charge.entity.ts
import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('department_charges')
export class DepartmentChargeEntity {
  @PrimaryColumn({ type: 'text' })
  billing_month!: string;

  @PrimaryColumn({ type: 'text' })
  department_code!: string;

  @Column({ type: 'text' })
  department_name!: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  direct_cost_usd!: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  platform_share_usd!: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  total_charge_usd!: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  budget_usd!: string | null;

  @Column({ type: 'numeric', precision: 7, scale: 1, nullable: true })
  pct_of_budget!: string | null;

  @Column({ type: 'text' })
  status!: string;

  @Column({ type: 'text', default: '' })
  breach_date!: string;
}