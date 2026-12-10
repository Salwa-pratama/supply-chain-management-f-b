import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class MidtransNotificationDto {
  @ApiProperty({ example: "midtrans-order-123" })
  order_id!: string;

  @ApiProperty({ example: "200" })
  status_code!: string;

  @ApiProperty({ example: "4023456789" })
  transaction_id!: string;

  @ApiProperty({ example: "50000" })
  gross_amount!: string;

  @ApiProperty({ example: "credit_card" })
  payment_type!: string;

  @ApiProperty({ example: "2024-01-15 10:30:00" })
  transaction_time!: string;

  @ApiProperty({ example: "settlement" })
  transaction_status!: string;

  @ApiProperty({ example: "success" })
  fraud_status!: string;

  @ApiProperty({ example: "sha256_hash_signature" })
  signature_key!: string;

  @ApiPropertyOptional({ example: "bank_transfer" })
  payment_option_type?: string;

  @ApiPropertyOptional({ example: "bca" })
  bank?: string;

  @ApiPropertyOptional({ example: "VA_NUMBER" })
  va_number?: string;

  @ApiPropertyOptional({ example: "pending" })
  status_message?: string;

  @ApiPropertyOptional({ example: "midtrans" })
  merchant_id?: string;
}

export class PaymentStatusDto {
  @ApiProperty({ example: "ORDER-123" })
  orderId!: string;

  @ApiProperty({ example: "settlement" })
  transactionStatus!: string;

  @ApiProperty({ example: "success" })
  fraudStatus!: string;

  @ApiProperty({ example: "4023456789" })
  midtransTransactionId!: string;

  @ApiProperty({ example: 50000 })
  grossAmount!: number;

  @ApiProperty({ example: "credit_card" })
  paymentType!: string;

  @ApiProperty({ example: "2024-01-15 10:30:00" })
  transactionTime!: string;

  @ApiPropertyOptional()
  rawNotification?: MidtransNotificationDto;
}