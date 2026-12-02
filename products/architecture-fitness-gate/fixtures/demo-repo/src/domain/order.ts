// src/domain/order.ts
import { DB } from '../infrastructure/db';

export class Order {
  constructor(public id: string) {}

  async process() {
    const db = new DB();
    await db.saveOrder(this.id);
  }
}