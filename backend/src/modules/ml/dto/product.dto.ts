import { ApiProperty } from "@nestjs/swagger";

export class ProductInfoDto {
  @ApiProperty({ example: "PRD-0001" })
  productId!: string;

  @ApiProperty({ example: "Espresso Coffee" })
  name!: string;

  @ApiProperty({ example: "coffee" })
  category!: string;

  @ApiProperty({ example: 25000 })
  price!: number;

  @ApiProperty({ example: 100 })
  currentStock!: number;

  @ApiProperty({ example: 20 })
  minStock!: number;

  @ApiProperty({ example: "SUP-001" })
  supplierId!: string;
}

export class ProductsResponseDto {
  @ApiProperty({ type: [ProductInfoDto] })
  products!: ProductInfoDto[];

  @ApiProperty({ example: 50 })
  total!: number;
}