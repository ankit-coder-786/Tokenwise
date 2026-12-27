// database/entities/exclusion.entity.ts
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('exclusions')
export class ExclusionEntity {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column({ type: 'text' })
  billing_month!: string;

  @Column({ type: 'text' })
  kind!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'text', nullable: true })
  event_id!: string | null;

  @Column({ type: 'text', nullable: true })
  model!: string | null;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;
}