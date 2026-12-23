const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'services', 'orderService.ts'),
  'utf8',
);

test('order detail, update and cancellation use registered core order routes', () => {
  assert.match(source, /api\.get\(\`\/v1\/orders\/\$\{orderId\}\`\)/);
  assert.match(source, /api\.put\(\`\/v1\/orders\/\$\{orderId\}\`, updates\)/);
  assert.match(source, /api\.put\(\`\/v1\/orders\/\$\{orderId\}\/cancel\`, \{ reason \}\)/);
});

test('tracking and order history use registered rider-location and admin timeline routes', () => {
  assert.match(source, /\/v1\/orders\/\$\{orderId\}\/rider-location/);
  assert.match(source, /\/v1\/admin\/orders\/\$\{orderId\}\/timeline/);
});

test('search, analytics, stats and refunds use registered backend endpoints', () => {
  assert.match(source, /\/v1\/admin\/orders['"], \{ params: \{ page: 1, limit: 20, search: query \} \}/);
  assert.match(source, /\/v1\/analytics\/orders/);
  assert.match(source, /\/v1\/admin\/orders\/status-summary/);
  assert.match(source, /\/v1\/admin\/orders\/\$\{orderId\}\/refund/);
});

test('status filters are translated to the backend order_status query key', () => {
  assert.match(source, /params\.order_status = filters\.status/);
  assert.match(source, /delete params\.status/);
});

test('order items are read from the authorized order-detail response', () => {
  assert.match(source, /api\.get\(\`\/v1\/orders\/\$\{orderId\}\`\)/);
  assert.match(source, /data: order\?\.order_items \|\| \[\]/);
});
