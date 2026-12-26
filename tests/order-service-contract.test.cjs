const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'services', 'orderService.ts'),
  'utf8',
);

test('order detail, update and cancellation use registered core order routes', () => {
  assert.ok(source.includes("api.get(`/v1/orders/${orderId}`)"));
  assert.ok(source.includes("api.put(`/v1/orders/${orderId}`, updates)"));
  assert.ok(source.includes("api.put(`/v1/orders/${orderId}/cancel`, { reason })"));
});

test('tracking and order history use registered rider-location and admin timeline routes', () => {
  assert.ok(source.includes("/v1/orders/${orderId}/rider-location"));
  assert.ok(source.includes("/v1/admin/orders/${orderId}/timeline"));
});

test('search, analytics, stats and refunds use registered backend endpoints', () => {
  assert.ok(source.includes("api.get('/v1/admin/orders', { params: { page: 1, limit: 20, search: query } })"));
  assert.ok(source.includes("api.get('/v1/analytics/orders'"));
  assert.ok(source.includes("api.get('/v1/admin/orders/status-summary')"));
  assert.ok(source.includes("/v1/admin/orders/${orderId}/refund"));
});

test('admin status notes use the backend reason field', () => {
  assert.ok(source.includes("{ status, ...(notes ? { reason: notes } : {}) }"));
});

test('status filters are translated to the backend order_status query key', () => {
  assert.ok(source.includes("params.order_status = filters.status"));
  assert.ok(source.includes("delete params.status"));
});

test('order items are read from the authorized order-detail response', () => {
  assert.ok(source.includes("data: order?.order_items || []"));
});

test('item-level partial refunds fail closed because the backend accepts amount-only requests', () => {
  assert.ok(source.includes('if (items.length > 0)'));
  assert.ok(source.includes('Item-level refunds are not supported by the backend'));
  assert.ok(source.includes('amount,\n      reason'));
  assert.ok(!source.includes('      items,\n      reason'));
});

test('external already-paid refund reconciliation uses the finance-gated order refund route', () => {
  const financeSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'services', 'financeService.ts'),
    'utf8',
  );
  assert.ok(financeSource.includes("api.post(`/v1/admin/orders/${orderId}/refund`"));
  assert.ok(financeSource.includes('already_paid: true'));
  assert.ok(financeSource.includes('external_reference: string'));
  assert.ok(financeSource.includes('vendor_refund_amount: number'));
  assert.ok(financeSource.includes('rider_delivery_refund_amount: number'));
  assert.ok(financeSource.includes('platform_refund_amount: number'));
});
