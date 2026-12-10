-- AlterTable
ALTER TABLE `suppliers` ADD COLUMN `lead_time_days` INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN `reliability` DOUBLE NOT NULL DEFAULT 0.9;
