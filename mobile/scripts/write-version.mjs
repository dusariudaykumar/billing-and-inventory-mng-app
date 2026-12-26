import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { release } from '../src/data/release.ts';
import details from '../release.json' with { type: 'json' };

const output = 'android/app/build/outputs/apk/release/output-metadata.json';
const [built] = JSON.parse(readFileSync(output, 'utf8')).elements;
if (built.versionCode !== details.versionCode || built.versionName !== details.versionName) {
  throw new Error('The Android build does not match the version in release.json.');
}
const apk = readFileSync(process.argv[2]);
const manifest = release.parse({
  ...details,
  size: apk.length,
  sha256: createHash('sha256').update(apk).digest('hex'),
});
writeFileSync(process.argv[3], JSON.stringify(manifest, null, 2) + '\n');
