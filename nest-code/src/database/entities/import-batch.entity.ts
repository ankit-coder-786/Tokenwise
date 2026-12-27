// database/entities/import-batch.entity.ts
import { Column, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('import_batches')
export class ImportBatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text', unique: true })
  billing_month!: string;

  @Column({ type: 'jsonb' })
  summary_json!: Record<string, unknown>;

  @UpdateDateColumn({ type: 'timestamptz' })
  imported_at!: Date;
}