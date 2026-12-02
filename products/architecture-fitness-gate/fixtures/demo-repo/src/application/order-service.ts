// src/application/order-service.ts
import { Order } from '../domain/order';

export class OrderService {
  async createOrder(id: string) {
    const order = new Order(id);
    return order;
  }
}