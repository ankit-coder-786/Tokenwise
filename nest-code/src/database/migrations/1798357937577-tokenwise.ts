import { MigrationInterface, QueryRunner } from "typeorm";

export class Tokenwise1798357937577 implements MigrationInterface {
    name = 'Tokenwise1798357937577'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "department_charges" ("billing_month" text NOT NULL, "department_code" text NOT NULL, "department_name" text NOT NULL, "direct_cost_usd" numeric(14,2) NOT NULL, "platform_share_usd" numeric(14,2) NOT NULL, "total_charge_usd" numeric(14,2) NOT NULL, "budget_usd" numeric(14,2), "pct_of_budget" numeric(7,1), "status" text NOT NULL, "breach_date" text NOT NULL DEFAULT '', CONSTRAINT "PK_5b401719611c122c820fda9cb53" PRIMARY KEY ("billing_month", "department_code"))`);
        await queryRunner.query(`CREATE TABLE "exclusions" ("id" BIGSERIAL NOT NULL, "billing_month" text NOT NULL, "kind" text NOT NULL, "reason" text NOT NULL, "event_id" text, "model" text, "payload" jsonb NOT NULL, CONSTRAINT "PK_1aa551b63ab576ab22f74130a15" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "import_batches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "billing_month" text NOT NULL, "summary_json" jsonb NOT NULL, "imported_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_2dd4368cc517933f898d6f1abd2" UNIQUE ("billing_month"), CONSTRAINT "PK_6162597a2576c03e04bb2c1a2dd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "month_reports" ("billing_month" text NOT NULL, "drilldowns_json" jsonb NOT NULL, "price_sheet_json" jsonb NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f645ba5bc95fc3e3f6c3848084f" PRIMARY KEY ("billing_month"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "month_reports"`);
        await queryRunner.query(`DROP TABLE "import_batches"`);
        await queryRunner.query(`DROP TABLE "exclusions"`);
        await queryRunner.query(`DROP TABLE "department_charges"`);
    }

}
