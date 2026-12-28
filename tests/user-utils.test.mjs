import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_FILTERS, duplicateNameIds, filterUsers, formatPhone, kenyanDigits,
  signupsByMonth, sortUsers, toCsv,
} from '../src/pages/users/userUtils.ts';

const users = [
  { id: '1', first_name: 'Ann', last_name: 'Test', email: 'ann@example.com', phone_number: '0712345678', role: 'customer', status: 'active', created_at: '2026-01-10T00:00:00Z' },
  { id: '2', first_name: 'ann', last_name: 'test', phone_number: '+254112345678', role: 'rider', status: 'inactive', created_at: '2026-03-10T00:00:00Z' },
  { id: '3', first_name: '=SUM(A1)', last_name: '', role: 'admin', status: 'active' },
];

test('Kenyan phone numbers are normalised and others left alone', () => {
  assert.equal(kenyanDigits('0712 345 678'), '254712345678');
  assert.equal(formatPhone('712345678'), '+254 712 345 678');
  assert.equal(kenyanDigits('12345'), null);
  assert.equal(formatPhone('+44 20 7946 0000'), '+44 20 7946 0000');
});

test('search matches id and either phone format, and filters combine', () => {
  const dup = duplicateNameIds(users);
  const ids = f => filterUsers(users, { ...NO_FILTERS, ...f }, dup).map(u => u.id);
  assert.deepEqual([...dup].sort(), ['1', '2']);
  assert.deepEqual(ids({ search: '#2' }), ['2']);
  assert.deepEqual(ids({ search: '0112345' }), ['2']);
  assert.deepEqual(ids({ search: '+254 712' }), ['1']);
  assert.deepEqual(ids({ role: 'rider', status: 'active' }), []);
});

test('newest first puts accounts without a join date last', () => {
  assert.deepEqual(sortUsers(users, 'joined', 'desc').map(u => u.id), ['2', '1', '3']);
});

test('signup totals are cumulative and include empty months', () => {
  assert.deepEqual(signupsByMonth(users).map(m => m.total), [1, 1, 2]);
});

test('CSV cells cannot start a spreadsheet formula', () => {
  const csv = toCsv(users);
  assert.ok(csv.includes('"\'=SUM(A1)"'));
  assert.ok(csv.includes('"+254112345678"'));
});
