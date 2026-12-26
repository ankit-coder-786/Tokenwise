import { Column, Entity, PrimaryColumn } from "typeorm";


@Entity()
export class DepartmentCharge {
    @PrimaryColumn()
    billingMonth: string;

    @PrimaryColumn()
    departmentCode: string;

    @Column()
    departmentName: string;

    @Column({
        type: 'numeric',
        precision: 14,
        scale: 2,
    })
    directCostUsd: string;

    @Column({
        type: 'numeric',
        precision: 14,
        scale: 2,
    })
    platformShareUsd: string;

    @Column({
        type: 'numeric',
        precision: 14,
        scale: 2,
    })
    totalChargeUsd: string;

    @Column({
        type: 'numeric',
        precision: 14,
        scale: 2,
        nullable: true,
    })
    budgetUsd: string | null;

    @Column({
        type: 'numeric',
        precision: 7,
        scale: 1,
        nullable: true,
    })
    pctOfBudget: string | null;

    @Column({ type: 'text' })
    status: string;

    @Column({ type: 'text', default: '' })
    breachDate: string;
}