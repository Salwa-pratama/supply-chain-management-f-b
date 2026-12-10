import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { ScheduleModule } from "@nestjs/schedule";
import { MlService } from "./ml.service";
import { MlController } from "./ml.controller";
import { MlCronService } from "./ml-cron.service";
import { BusinessModule } from "../business/business.module";

@Module({
  imports: [
    HttpModule.register({
      timeout: 120000,
      maxRedirects: 5,
    }),
    ScheduleModule.forRoot(),
    BusinessModule,
  ],
  controllers: [MlController],
  providers: [MlService, MlCronService],
  exports: [MlService, MlCronService],
})
export class MlModule {}