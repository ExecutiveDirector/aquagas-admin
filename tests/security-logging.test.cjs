const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const apiSource = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'services', 'api.ts'),
  'utf8',
);

test('API client never logs token previews, JWT payloads, or authorization headers', () => {
  for (const unsafeLog of [
    "console.log('🔑 Token preview:'",
    "console.log('Token payload:'",
    "console.log('Headers sent:'",
  ]) {
    assert.equal(apiSource.includes(unsafeLog), false, unsafeLog);
  }
});

test('API client does not log response bodies or persisted user information', () => {
  for (const unsafeLog of [
    "console.log('Server response:'",
    "console.log('User info:'",
    "console.log('🔐 Login successful:', response.data)",
    "console.log('💾 User info stored:', userInfo)",
  ]) {
    assert.equal(apiSource.includes(unsafeLog), false, unsafeLog);
  }
});

test('request and login failures do not log complete error objects', () => {
  assert.equal(apiSource.includes("console.error('❌ API Request Error:', error)"), false);
  assert.equal(apiSource.includes("console.error('🔐 Login failed:', error)"), false);
});
