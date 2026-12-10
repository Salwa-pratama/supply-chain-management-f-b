import { IsNumber, IsOptional, IsString, Min, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class PaymentItemDto {
  @ApiProperty({ example: "PRD-0001" })
  @IsString()
  productId!: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: 25000 })
  @IsNumber()
  @Min(0)
  price!: number;
}

export class CreatePaymentDto {
  @ApiProperty({ example: "ORDER-123" })
  @IsString()
  orderId!: string;

  @ApiProperty({ example: 50000 })
  @IsNumber()
  @Min(1)
  grossAmount!: number;

  @ApiPropertyOptional({ example: "John Doe" })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional({ example: "john@example.com" })
  @IsOptional()
  @IsString()
  customerEmail?: string;

  @ApiPropertyOptional({ example: "081234567890" })
  @IsOptional()
  @IsString()
  customerPhone?: string;

  @ApiPropertyOptional({ type: [PaymentItemDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => PaymentItemDto)
  items?: PaymentItemDto[];
}

export class SnapTransactionResponseDto {
  @ApiProperty({ example: "midtrans-order-123" })
  orderId!: string;

  @ApiProperty({ example: "https://app.sandbox.midtrans.com/snap/v3/redirection/..." })
  redirectUrl!: string;

  @ApiProperty({ example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." })
  token!: string;
}