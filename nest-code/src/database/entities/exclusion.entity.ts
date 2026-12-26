import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

export enum ExclusionKind {
  DUPLICATE_EXACT = 'DUPLICATE_EXACT',
  DUPLICATE_CONFLICT = 'DUPLICATE_CONFLICT',
  EXCLUDED = 'EXCLUDED',
  UNPRICED = 'UNPRICED',
}

@Entity()
export class Exclusion {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'text' })
  billingMonth: string;

  @Column({ type: 'text' })
  kind: ExclusionKind | string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'text', nullable: true })
  eventId: string | null;

  @Column({ type: 'text', nullable: true })
  model: string | null;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;
}
