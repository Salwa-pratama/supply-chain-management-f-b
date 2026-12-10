import {
  Controller,
  Get,
  Put,
  Query,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags, ApiQuery } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ServiceResponse } from "../../common/models/service_response";
import { KasirSettingsService } from "./kasir-settings.service";
import { UpdateKasirSettingsDto } from "./dto/update-kasir-settings.dto";

@ApiTags("Kasir Settings")
@Controller("kasir/settings")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("JWT-auth")
export class KasirSettingsController {
  constructor(private readonly kasirSettingsService: KasirSettingsService) {}

  @Get()
  @ApiOperation({ summary: "Ambil pengaturan kasir (level business atau branch)" })
  @ApiQuery({ name: "branchId", required: false, description: "ID cabang (opsional, untuk setting per cabang)" })
  async getSettings(
    @CurrentUser("id") userId: string,
    @Query("branchId") branchId?: string
  ) {
    const data = await this.kasirSettingsService.getSettings(userId, branchId);
    return ServiceResponse.success("Pengaturan kasir berhasil dimuat", data);
  }

  @Put()
  @ApiOperation({ summary: "Update pengaturan kasir (level business atau branch)" })
  @ApiQuery({ name: "branchId", required: false, description: "ID cabang (opsional, untuk setting per cabang)" })
  async updateSettings(
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateKasirSettingsDto,
    @Query("branchId") branchId?: string
  ) {
    const data = await this.kasirSettingsService.updateSettings(userId, dto, branchId);
    return ServiceResponse.success("Pengaturan kasir berhasil diperbarui", data);
  }

  @Get("all")
  @ApiOperation({ summary: "Ambil semua pengaturan kasir (business + semua branch)" })
  async getAllSettings(@CurrentUser("id") userId: string) {
    const data = await this.kasirSettingsService.getAllSettings(userId);
    return ServiceResponse.success("Semua pengaturan kasir berhasil dimuat", data);
  }
}