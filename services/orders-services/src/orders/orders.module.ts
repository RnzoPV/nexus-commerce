import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { InMemoryCatalogAdapter } from './adapters/in-memory-catalog.adapter';
import { CATALOG_PRICING } from './ports/catalog-pricing.token';
import { ORDER_REPOSITORY } from './ports/order-repository.token';
import { OrderEntity } from './infrastructure/persistence/typeorm/order.entity';
import { OrderItemEntity } from './infrastructure/persistence/typeorm/order-item.entity';
import { PostgresOrderRepository } from './infrastructure/persistence/typeorm/postgres-order.repository';

@Module({
  controllers: [OrdersController],
  providers: [
    OrdersService,
    {
      provide: CATALOG_PRICING,
      useClass: InMemoryCatalogAdapter,
    },
    {
      provide: ORDER_REPOSITORY,
      useClass: PostgresOrderRepository,
    },
  ],
  imports:[TypeOrmModule.forFeature([OrderEntity, OrderItemEntity])]
})
export class OrdersModule { }
