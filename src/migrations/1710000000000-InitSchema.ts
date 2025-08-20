import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1710000000000 implements MigrationInterface {
    name = 'InitSchema1710000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "transactions_raw" (
                "id" SERIAL PRIMARY KEY,
                "accountId" text NOT NULL,
                "referenceDate" timestamptz NOT NULL,
                "creationDate" timestamptz NOT NULL,
                "dueDate" date NOT NULL,
                "startDate" date NOT NULL,
                "endDate" date NOT NULL,
                "isCredit" boolean NOT NULL,
                "amount" numeric(18,2) NOT NULL,
                "natureCode" integer,
                "description" text
            );
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_raw_account_ref" ON "transactions_raw" ("accountId", "referenceDate")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_raw_account_due" ON "transactions_raw" ("accountId", "dueDate")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "ccbs" (
                "id" SERIAL PRIMARY KEY,
                "accountId" text NOT NULL,
                "openDate" date NOT NULL,
                "originDueDate" date NOT NULL,
                "initialPrincipal" numeric(18,2) NOT NULL,
                "currentBalance" numeric(18,2) NOT NULL,
                "closedDate" date
            );
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ccb_account_open" ON "ccbs" ("accountId", "openDate")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "fidc_output" (
                "id" SERIAL PRIMARY KEY,
                "accountId" text NOT NULL,
                "dueDate" date NOT NULL,
                "eventDate" date NOT NULL,
                "amount" numeric(18,2) NOT NULL,
                "description" text NOT NULL,
                "ccbLabel" text,
                "tipo" text NOT NULL,
                "rawId" integer,
                "ccbId" integer,
                "synthetic" boolean DEFAULT false
            );
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_out_account_due_event" ON "fidc_output" ("accountId", "dueDate", "eventDate")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_out_account_due_event"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "fidc_output"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_ccb_account_open"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "ccbs"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_raw_account_ref"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_raw_account_due"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "transactions_raw"`);
    }
}
