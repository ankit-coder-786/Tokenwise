import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";


@Entity()
export class MonthReport {
    @PrimaryColumn()
    billingMonth: string;

    @Column({type: "jsonb"})
    drilldownJson: Record<string, any>

    @Column({type: "jsonb"})
    priceSheetJson: Record<string, any>

    @UpdateDateColumn({type: 'timestamptz'})
    updatedAt: Date;
}