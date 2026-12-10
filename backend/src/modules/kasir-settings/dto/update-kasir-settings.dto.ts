import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, IsBoolean, IsEnum } from "class-validator";

export class UpdateKasirSettingsDto {
  @ApiPropertyOptional({ description: "Header teks struk (mis. nama toko, alamat)" })
  @IsOptional()
  @IsString()
  receiptHeader?: string;

  @ApiPropertyOptional({ description: "Footer teks struk (mis. terima kasih, CS)" })
  @IsOptional()
  @IsString()
  receiptFooter?: string;

  @ApiPropertyOptional({ description: "Otomatis cetak struk setelah transaksi", default: true })
  @IsOptional()
  @IsBoolean()
  autoPrintReceipt?: boolean;

  @ApiPropertyOptional({ description: "Nama printer thermal (kosong = default sistem)" })
  @IsOptional()
  @IsString()
  printerName?: string;

  @ApiPropertyOptional({ description: "Aktifkan pembayaran tunai", default: true })
  @IsOptional()
  @IsBoolean()
  enableCash?: boolean;

  @ApiPropertyOptional({ description: "Aktifkan pembayaran QRIS", default: true })
  @IsOptional()
  @IsBoolean()
  enableQris?: boolean;

  @ApiPropertyOptional({ description: "Aktifkan pembayaran EDC", default: true })
  @IsOptional()
  @IsBoolean()
  enableEdc?: boolean;

  @ApiPropertyOptional({ description: "Merchant ID QRIS" })
  @IsOptional()
  @IsString()
  qrisMerchantId?: string;

  @ApiPropertyOptional({ description: "Merchant ID EDC" })
  @IsOptional()
  @IsString()
  edcMerchantId?: string;

  @ApiPropertyOptional({ description: "Mata uang", default: "IDR", enum: ["IDR"] })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: "Locale tampilan", default: "id-ID", enum: ["id-ID", "en-US"] })
  @IsOptional()
  @IsString()
  locale?: string;

  @ApiPropertyOptional({ description: "Zona waktu", default: "Asia/Jakarta" })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ description: "Tipe order default", default: "dine-in", enum: ["dine-in", "takeaway", "delivery"] })
  @IsOptional()
  @IsEnum(["dine-in", "takeaway", "delivery"])
  defaultOrderType?: string;

  @ApiPropertyOptional({ description: "Wajib pilih pelanggan sebelum order", default: false })
  @IsOptional()
  @IsBoolean()
  requireCustomer?: boolean;

  @ApiPropertyOptional({ description: "Otomatis assign meja saat order baru", default: false })
  @IsOptional()
  @IsBoolean()
  autoAssignTable?: boolean;
}