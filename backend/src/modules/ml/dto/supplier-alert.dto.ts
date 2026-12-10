import { Type } from "class-transformer";
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class SupplierAlertItemDto {
  @ApiProperty({ example: "SUP-001" })
  @IsString()
  supplierId!: string;

  @ApiProperty({ example: "Kopi Nusantara" })
  @IsString()
  supplierName!: string;

  @ApiProperty({ example: "coffee" })
  @IsString()
  category!: string;

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(0)
  currentStock!: number;

  @ApiProperty({ example: 20 })
  @IsInt()
  @Min(0)
  minStock!: number;

  @ApiProperty({ example: 0.95 })
  @IsNumber()
  @Min(0)
  supplierReliability!: number;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(1)
  leadTimeDays!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(0)
  daysSinceLastOrder!: number;

  @ApiProperty({ example: 0.9 })
  @IsNumber()
  @Min(0)
  onTimeDeliveryRate!: number;
}

export class SupplierAlertRequestDto {
  @ApiProperty({ type: [SupplierAlertItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SupplierAlertItemDto)
  alerts!: SupplierAlertItemDto[];
}

export class SupplierAlertResponseItemDto {
  @ApiProperty({ example: "SUP-001" })
  supplierId!: string;

  @ApiProperty({ example: "Kopi Nusantara" })
  supplierName!: string;

  @ApiProperty({ example: 0.75 })
  riskScore!: number;

  @ApiProperty({ example: "high" })
  riskLevel!: string;

  @ApiProperty({ example: "stockout_risk" })
  alertType!: string;

  @ApiProperty({ example: "Place reorder soon. Stock below minimum threshold." })
  recommendedAction!: string;

  @ApiPropertyOptional({ example: 3 })
  estimatedDaysToStockout?: number;

  @ApiProperty()
  generatedAt!: Date;
}

export class BatchSupplierAlertResponseDto {
  @ApiProperty({ type: [SupplierAlertResponseItemDto] })
  alerts!: SupplierAlertResponseItemDto[];

  @ApiProperty({ example: 5 })
  totalSuppliers!: number;

  @ApiProperty({ example: 1 })
  highRiskCount!: number;

  @ApiProperty({ example: 0 })
  criticalRiskCount!: number;
}