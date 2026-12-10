import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { MlService } from "./ml.service";
import { MlController } from "./ml.controller";
import { BusinessModule } from "../business/business.module";

@Module({
  imports: [
    HttpModule.register({
      timeout: 120000,
      maxRedirects: 5,
    }),
    BusinessModule,
  ],
  controllers: [MlController],
  providers: [MlService],
  exports: [MlService],
})
export class MlModule {}