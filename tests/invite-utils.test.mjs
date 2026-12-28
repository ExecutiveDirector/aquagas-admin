import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRegistered, mailtoUrl, mergeContacts, parseRows, registeredSets, textToRows, whatsappUrl,
} from '../src/pages/invitations/inviteUtils.ts';

test('pasted lines become contacts and unusable lines are reported', () => {
  const { contacts, unreadable } = parseRows(textToRows(
    'Name, Phone, Email\nJane Doe, 0712 345 678, Jane@Example.com\n0722000111, 0733000222\n+44 20 7946 0000\nbad line\n\n',
  ));
  assert.deepEqual(contacts.map(c => [c.name, c.phone, c.email]), [
    ['Jane Doe', '254712345678', 'jane@example.com'],
    ['', '254722000111', ''],
    ['', '254733000222', ''],
    ['', '442079460000', ''],
  ]);
  assert.deepEqual(unreadable, ['bad line']);
});

test('spreadsheet numbers that lost the leading zero still work', () => {
  assert.equal(parseRows([['Ali', 712345678, null]]).contacts[0].phone, '254712345678');
});

test('repeats are merged and keep their sent status', () => {
  const first = [{ name: '', phone: '254712345678', email: '', whatsappAt: '2026-01-01' }];
  const { list, added, repeated } = mergeContacts(first, parseRows([['Jane', '0712345678', 'j@x.co']]).contacts);
  assert.equal(added, 0);
  assert.equal(repeated, 1);
  assert.deepEqual(list, [{ name: 'Jane', phone: '254712345678', email: 'j@x.co', whatsappAt: '2026-01-01' }]);
});

test('people already registered are recognised by either phone format or email', () => {
  const sets = registeredSets([{ phone_number: '0712345678', email: 'A@B.co' }]);
  assert.equal(isRegistered({ phone: '254712345678', email: '' }, sets), true);
  assert.equal(isRegistered({ phone: '', email: 'a@b.co' }, sets), true);
  assert.equal(isRegistered({ phone: '254700000000', email: '' }, sets), false);
});

test('links carry the message, and emails are hidden in Bcc', () => {
  const url = whatsappUrl({ name: 'Jane Doe', phone: '254712345678', email: '' }, 'Hi {name}: {link}');
  assert.ok(url.startsWith('https://wa.me/254712345678?text=Hi%20Jane%3A'));
  const mail = mailtoUrl(['a@b.co', 'c+d@e.co'], 'Join', 'At {link}');
  assert.ok(mail.startsWith('mailto:?bcc=a%40b.co,c%2Bd%40e.co&subject=Join'));
});
