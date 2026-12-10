import { forwardRef, Module } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { OrdersController } from "./orders.controller";
import { BusinessModule } from "../business/business.module";
import { PaymentModule } from "../payment/payment.module";

@Module({
  imports: [BusinessModule, forwardRef(() => PaymentModule)],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
