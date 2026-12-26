import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity()
export class ImportBatch {
    @PrimaryColumn('uuid')
    id: string;

    @Column({unique: true})
    billingMount: string;

    @CreateDateColumn({
        type: "timestamptz"
    })
    importedAt: Date;

    @Column({type: "jsonb"})
    summaryJson: Record<string, any>
}