-- AlterTable
ALTER TABLE `orders` ADD COLUMN `midtrans_order_id` VARCHAR(191) NULL,
    ADD COLUMN `midtrans_transaction_id` VARCHAR(191) NULL,
    ADD COLUMN `payment_status` VARCHAR(191) NULL DEFAULT 'pending';
