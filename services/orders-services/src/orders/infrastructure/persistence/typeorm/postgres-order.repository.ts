import {Injectable} from '@nestjs/common';
import {InjectRepository} from '@nestjs/typeorm';
import {Repository} from 'typeorm';
import {OrderEntity} from './order.entity';
import { OrderMapper } from './order.mapper';
import { Order } from '../../../interfaces/order.interfaces';
import { OrderItemEntity } from './order-item.entity';

@Injectable()
export class PostgresOrderRepository{
    constructor(
        @InjectRepository(OrderEntity)
        private readonly ordersRepository: Repository<OrderEntity>
    ){}

    async findById(id:string):Promise<Order|null>{
        const orderEntity = await this.ordersRepository.findOne({
            where:{id},
            relations:{
                items: true
            }
        });

        if(!orderEntity){
            return null;
        }
        return OrderMapper.toDomain(orderEntity);
    }

    async save(order:Order):Promise<void>{
        await this.ordersRepository.manager.transaction(async(manager)=>{
            await manager.insert(OrderEntity,{
                id: order.id,
                status: order.status,
                currency: order.currency,
                totalCents: String(order.totalCents)
            });

            const items = order.items.map((item)=>({
                orderId: order.id,
                productId: item.productId,
                quantity: item.quantity,
                unitPriceCents: String(item.unitPriceCents),
                subtotalCents: String(item.subtotalCents)
            }));
            await manager.insert(OrderItemEntity, items);
        });
    }
}