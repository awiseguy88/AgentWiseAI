// src/domain/order.test.ts
import { Order } from './order';

// These unit tests exercise domain logic in isolation. They do NOT import
// infrastructure, so they pass regardless of the domain -> infrastructure
// dependency that the architecture gate must catch.
describe('Order', () => {
  it('stores the order id', () => {
    const order = new Order('order-1');
    expect(order.id).toBe('order-1');
  });

  it('creates an instance', () => {
    const order = new Order('order-2');
    expect(order).toBeInstanceOf(Order);
  });
});