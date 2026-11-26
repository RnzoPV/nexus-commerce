import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntity } from './order.entity';
import { OrderItemEntity } from './order-item.entity';
import { PostgresOrderRepository } from './postgres-order.repository';
import { Order } from '../../../interfaces/order.interfaces';

import { DataSource, In } from 'typeorm';
import { config } from 'dotenv';
import { randomUUID } from 'crypto';

describe('PostgresOrderRepository - Integration', () => {
    let module: TestingModule;
    let dataSource: DataSource;
    let repository: PostgresOrderRepository;
    const createdOrderIds: string[] = [];

    function createTestOrderId(): string {
        const id = randomUUID();
        createdOrderIds.push(id);
        return id;
    }

    beforeAll(async () => {
        config({
            path: '.env.test',
            override: true,
            quiet: true
        });

        const database = process.env.DB_NAME;
        if (database !== 'nexus_orders_test') {
            throw new Error(`Base de datos no permitida para prueba: ${database}`)
        }

        module = await Test.createTestingModule({
            imports: [
                TypeOrmModule.forRoot({
                    type: 'postgres',
                    host: process.env.DB_HOST,
                    port: Number(process.env.DB_PORT),
                    username: process.env.DB_USERNAME,
                    password: process.env.DB_PASSWORD,
                    database,
                    entities: [OrderEntity, OrderItemEntity],
                    synchronize: false,
                    retryAttempts: 0
                }),
                TypeOrmModule.forFeature([
                    OrderEntity,
                    OrderItemEntity
                ])
            ],
            providers: [PostgresOrderRepository]
        }).compile();

        dataSource = module.get(DataSource);

        const [result] = await dataSource.query('SELECT current_database() AS database');

        if (result.database !== 'nexus_orders_test') {
            throw new Error('Base de datos de pruebas incorrecta');
        }

        repository = module.get(PostgresOrderRepository);
    }, 30000)

    afterAll(async () => {
        await module?.close()
    });

    afterEach(async () => {
        if (createdOrderIds.length === 0) return;
        await dataSource.transaction(async (manager) => {
            await manager.delete(OrderItemEntity, {
                orderId: In(createdOrderIds)
            });
            await manager.delete(OrderEntity, {
                id: In(createdOrderIds)
            });
        });
        createdOrderIds.length = 0;
    });

    it('debe resolver el repositorio mediante NestJS', () => {
        expect(repository).toBeDefined();
        expect(dataSource.isInitialized).toBe(true);
        expect(dataSource.options.database).toBe('nexus_orders_test');
    });

    it('debe guardar una orden con sus items', async () => {
        const order: Order = {
            id: createTestOrderId(),
            status: 'PENDING',
            currency: 'PEN',
            totalCents: 3998,
            items: [{
                productId: 'PROD-001',
                quantity: 2,
                unitPriceCents: 1992,
                subtotalCents: 3998
            }]
        };
        await repository.save(order);

        const saveOrder = await dataSource.getRepository(OrderEntity).findOne({
            where: { id: order.id },
            relations: { items: true }
        });
        expect(saveOrder).not.toBeNull();
        expect(saveOrder?.totalCents).toBe('3998');
        expect(saveOrder?.items).toHaveLength(1);
        expect(saveOrder?.items[0].productId).toBe('PROD-001');
    });

    it('debe recuperar una orden por su id', async () => {
        const orderId = createTestOrderId();
        await dataSource.getRepository(OrderEntity).insert({
            id: orderId,
            status: 'PENDING',
            currency: 'PEN',
            totalCents: '3998'
        });

        await dataSource.getRepository(OrderItemEntity).insert({
            orderId,
            productId: 'PROD-001',
            quantity: 2,
            unitPriceCents: '1999',
            subtotalCents: '3998'
        });

        const order = await repository.findById(orderId);

        expect(order).toEqual({
            id: orderId,
            status: 'PENDING',
            currency: 'PEN',
            totalCents: 3998,
            items: [
                {
                    productId: 'PROD-001',
                    quantity: 2,
                    unitPriceCents: 1999,
                    subtotalCents: 3998,
                },
            ],
        });

    });
    it('debe retornar null cuando la orden no existe', async () => {
        const orderId = randomUUID();

        const order = await repository.findById(orderId);

        expect(order).toBeNull();
    });

    it('debe revertir la transaccion si falla la insercion de items', async () => {
        const order: Order = {
            id: createTestOrderId(),
            status: 'PENDING',
            currency: 'PEN',
            totalCents: 1999,
            items: [{
                productId: 'PROD-001',
                quantity: 1,
                unitPriceCents: 1999,
                subtotalCents: 1999
            }, {
                productId: 'PROD-002',
                quantity: 0,
                unitPriceCents: 1050,
                subtotalCents: 0
            }]
        };
        await expect(repository.save(order)).rejects.toMatchObject({
            driverError: {
                code: '23514'
            },
        });

        const savedOrder = await await dataSource.getRepository(OrderEntity).findOneBy({ id: order.id });
        const savedItems = await dataSource.getRepository(OrderItemEntity).findBy({ orderId: order.id });

        expect(savedOrder).toBeNull();
        expect(savedItems).toHaveLength(0);
    });
});