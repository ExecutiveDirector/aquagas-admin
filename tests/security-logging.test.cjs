const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const apiSource = fs.readFileSync(
  path.join(__dirname, '..', 'src', 'services', 'api.ts'),
  'utf8',
);

test('API client never logs token previews, JWT payloads, or authorization headers', () => {
  assert.doesNotMatch(apiSource, /console\\.(?:log|info|warn|error)\\([^\\n]*(?:token\\.substring|Token payload|Headers sent|authorization)/i);
});

test('API client does not log response bodies or persisted user information', () => {
  assert.doesNotMatch(apiSource, /console\\.(?:log|info|warn|error)\\([^\\n]*(?:response\\.data|error\\.response\\?\\.data|localStorage\\.getItem\\(['"]userInfo)/i);
});

test('login and request failures log messages rather than whole error objects', () => {
  assert.doesNotMatch(apiSource, /console\\.error\\([^\\n]*,\\s*error\\s*\\)/);
});
