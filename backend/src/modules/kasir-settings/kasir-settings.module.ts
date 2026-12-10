import { Module } from "@nestjs/common";
import { KasirSettingsService } from "./kasir-settings.service";
import { KasirSettingsController } from "./kasir-settings.controller";
import { BusinessModule } from "../business/business.module";

@Module({
  imports: [BusinessModule],
  controllers: [KasirSettingsController],
  providers: [KasirSettingsService],
  exports: [KasirSettingsService],
})
export class KasirSettingsModule {}