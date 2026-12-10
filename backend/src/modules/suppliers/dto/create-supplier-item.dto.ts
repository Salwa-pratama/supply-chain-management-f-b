import { IsBoolean, IsNumber, IsOptional, IsString, Min } from "class-validator";

export class CreateSupplierItemDto {
  @IsString()
  name!: string;

  @IsString()
  unit!: string; // kg, liter, pcs, pack

  @IsNumber()
  @Min(0)
  price!: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  stockQty?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  stock?: number;

  @IsBoolean()
  @IsOptional()
  isAvailable?: boolean;

  @IsString()
  @IsOptional()
  category?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  minOrder?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  leadTimeDays?: number;
}

export class UpdateSupplierItemDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  price?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  stockQty?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  stock?: number;

  @IsBoolean()
  @IsOptional()
  isAvailable?: boolean;
}
