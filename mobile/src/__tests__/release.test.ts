import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apkUrl, latestRelease, readUpdate } from '../data/release.ts';

const update = {
  versionCode: 10,
  versionName: '1.10.0',
  changes: ['Faster stock search.'],
  size: 64000000,
  sha256: 'a'.repeat(64),
};

test('offers only newer Android builds, including a jump from 9 to 10', () => {
  assert.deepEqual(readUpdate(update, '9'), { data: update });
  assert.deepEqual(readUpdate(update, '10'), { data: null });
  assert.deepEqual(readUpdate(update, '11'), { data: null });
});

test('incomplete or invalid releases never look like a successful check', () => {
  for (const value of [
    null,
    {},
    { ...update, versionCode: 0 },
    { ...update, versionName: '../other' },
    { ...update, size: -1 },
    { ...update, changes: [' '] },
    { ...update, sha256: '' },
  ]) {
    assert.ok(readUpdate(value, '9').error);
  }
  assert.ok(readUpdate(update, null).error);
});

test('downloads the exact GitHub release shown, ignoring any supplied download link', () => {
  const result = readUpdate({ ...update, apkUrl: 'https://example.org/other.apk' }, '9');
  assert.deepEqual(result.data, update);
  assert.equal(
    apkUrl(update.versionName, latestRelease),
    'https://github.com/dusariudaykumar/billing-and-inventory-mng-app/releases/download/app-v1.10.0/srd-billing.apk'
  );
  assert.equal(
    apkUrl(update.versionName, 'http://127.0.0.1:8612/version.json'),
    'http://127.0.0.1:8612/srd-test.apk'
  );
});
