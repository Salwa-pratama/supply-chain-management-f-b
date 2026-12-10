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

export class StockPredictionItemDto {
  @ApiProperty({ example: "PRD-0001" })
  @IsString()
  productId!: string;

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

  @ApiProperty({ example: "SUP-001" })
  @IsString()
  supplierId!: string;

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

  @ApiPropertyOptional({ example: 7 })
  @IsOptional()
  @IsInt()
  @Min(1)
  predictionHorizonDays?: number = 7;
}

export class StockPredictionRequestDto {
  @ApiProperty({ type: [StockPredictionItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockPredictionItemDto)
  predictions!: StockPredictionItemDto[];
}

export class StockPredictionResponseItemDto {
  @ApiProperty({ example: "PRD-0001" })
  productId!: string;

  @ApiProperty({ example: 350 })
  predictedDemand!: number;

  @ApiProperty({ example: 7 })
  predictionHorizonDays!: number;

  @ApiProperty({ example: 0.85 })
  confidenceScore!: number;

  @ApiProperty({ example: 735 })
  recommendedReorderPoint!: number;

  @ApiProperty({ example: 1500 })
  recommendedOrderQuantity!: number;

  @ApiProperty({ example: "medium" })
  riskLevel!: string;

  @ApiProperty()
  generatedAt!: Date;
}

export class BatchStockPredictionResponseDto {
  @ApiProperty({ type: [StockPredictionResponseItemDto] })
  predictions!: StockPredictionResponseItemDto[];

  @ApiProperty({ example: 10 })
  totalProducts!: number;

  @ApiProperty({ example: 2 })
  highRiskCount!: number;

  @ApiProperty({ example: 1 })
  criticalRiskCount!: number;
}