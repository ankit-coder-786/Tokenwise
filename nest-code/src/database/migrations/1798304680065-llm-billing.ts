import { MigrationInterface, QueryRunner } from "typeorm";

export class LlmBilling1798304680065 implements MigrationInterface {
    name = 'LlmBilling1798304680065'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "department_charge" ("billingMonth" character varying NOT NULL, "departmentCode" character varying NOT NULL, "departmentName" character varying NOT NULL, "directCostUsd" numeric(14,2) NOT NULL, "platformShareUsd" numeric(14,2) NOT NULL, "totalChargeUsd" numeric(14,2) NOT NULL, "budgetUsd" numeric(14,2), "pctOfBudget" numeric(7,1), "status" text NOT NULL, "breachDate" text NOT NULL DEFAULT '', CONSTRAINT "PK_b79367482eacbec14a13abb6bd7" PRIMARY KEY ("billingMonth", "departmentCode"))`);
        await queryRunner.query(`CREATE TABLE "exclusion" ("id" BIGSERIAL NOT NULL, "billingMonth" text NOT NULL, "kind" text NOT NULL, "reason" text NOT NULL, "eventId" text, "model" text, "payload" jsonb NOT NULL, CONSTRAINT "PK_7f8dcde2e607a96d66dce002e74" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "import_batch" ("id" uuid NOT NULL, "billingMount" character varying NOT NULL, "importedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "summaryJson" jsonb NOT NULL, CONSTRAINT "UQ_cc5d43fdd8b8677e70fd6550d64" UNIQUE ("billingMount"), CONSTRAINT "PK_f408daa3bbc77ffc37eca041312" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "import_batch"`);
        await queryRunner.query(`DROP TABLE "exclusion"`);
        await queryRunner.query(`DROP TABLE "department_charge"`);
    }

}
