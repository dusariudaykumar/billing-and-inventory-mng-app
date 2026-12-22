import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { invoiceNumberText, lineBreakMark } from '../format.ts';
import { spokenText } from '../lib/plain-text.ts';

const zeroWidthSpace = '\u200B';

test('shows "#" and the number, wrapping only after each "-"', () => {
  assert.equal(
    invoiceNumberText('SRD-2024-25-00012345').shown,
    `#SRD-${zeroWidthSpace}2024-${zeroWidthSpace}25-${zeroWidthSpace}00012345`
  );
});

test('gives screen readers the number as typed', () => {
  assert.equal(invoiceNumberText('SRD-2024-25-00012345').spoken, '#SRD-2024-25-00012345');
});

test('every text that shows a number gives screen readers the number as typed', () => {
  const shown = invoiceNumberText('SRD-2024-25-00012345').shown;
  // The texts of the Delete bill dialog title, a Bills list row, a Home recent bill and a Paid bills row.
  const texts = [
    'Delete bill ' + shown + '?',
    [shown, ' · 9701555539', ' · 2 items'].join(''),
    shown + ' · 22\u00A0Dec\u00A02026',
    shown,
    ['Invoice ', shown, ' is ready'],
  ];
  for (const text of texts) {
    const spoken = spokenText(text, false, lineBreakMark);
    assert.ok(spoken?.includes('#SRD-2024-25-00012345'), String(text));
    assert.ok(!spoken?.includes(lineBreakMark), String(text));
  }
  assert.equal(spokenText('#0250', false, lineBreakMark), undefined);
});

const appRoot = join(import.meta.dirname, '..', '..');
// The PDF is laid out by the print engine, not by the phone's text layout.
const notOnScreen = ['src/format.ts', 'src/bill/invoice-html.ts'];

const showsNumberTheOldWay = [
  // "#" glued to a number: '#' + bill.invoiceNumber, `#${invoiceNumber}`, #{data.invoiceNumber}
  /#(?:['"`]\s*\+\s*|\$\{\s*|\{\s*)[\w.?]*[Nn]umber\b/,
  // "#" glued to its own wrap: #{wrapAfterHyphens(...)}
  /#(?:['"`]\s*\+\s*|\$\{\s*|\{\s*)wrapAfterHyphens\(/,
  /wrapAfterHyphens\([^)]*[Nn]umber/,
  // A bare number as a JSX child: <Text>{bill.invoiceNumber}</Text>
  /(?:^|>)\s*\{\s*[\w.?]*invoiceNumber\s*\}/,
];

function linesShowingNumberTheOldWay(source: string) {
  return source
    .split('\n')
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => showsNumberTheOldWay.some((pattern) => pattern.test(line)));
}

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

test('the check finds each old way of showing an invoice number', () => {
  const oldWays = [
    "<Text variant='label'>{'#' + bill.invoiceNumber}</Text>",
    "title={'#' + bill.invoiceNumber}",
    "value={invoiceNumber ? '#' + invoiceNumber : 'Not set'}",
    'invoice #{data.invoiceNumber}',
    "{'Send invoice ' + (data ? ' #' + data.invoiceNumber : '')}",
    'Invoice #{wrapAfterHyphens(data.invoiceNumber)} is ready',
    '`Could not load bill #${invoiceNumber}, so nothing was sent.`',
    "? '#' + shownNumber",
    '<Text>{bill.invoiceNumber}</Text>',
  ];
  for (const line of oldWays) {
    assert.equal(linesShowingNumberTheOldWay(line).length, 1, line);
  }
  assert.deepEqual(
    linesShowingNumberTheOldWay("title={invoiceNumberText(bill.invoiceNumber).shown}"),
    []
  );
});

test('every screen shows an invoice number through invoiceNumberText', () => {
  const misses = ['app', 'src'].flatMap((folder) =>
    sourceFiles(join(appRoot, folder))
      .map((path) => relative(appRoot, path))
      .filter((path) => !notOnScreen.includes(path))
      .flatMap((path) =>
        linesShowingNumberTheOldWay(readFileSync(join(appRoot, path), 'utf8')).map(
          ({ line, number }) => `${path}:${number}: ${line}`
        )
      )
  );
  assert.deepEqual(misses, [], 'Show these invoice numbers with invoiceNumberText from format.ts.');
});

// The kit Text gives screen readers each text without its line-break marks, so every text must be the kit's.
const ownTextAllowed = ['src/components/ui/text.tsx', 'src/components/ui/dialog.tsx'];

function importsReactNativeText(source: string) {
  return /import\s*\{[^}]*\bText\b[^}]*\}\s*from\s*'react-native'/.test(source);
}

test('the check finds a React Native Text import', () => {
  assert.equal(importsReactNativeText("import { Pressable, Text, View } from 'react-native';"), true);
  assert.equal(importsReactNativeText("import { Text } from '@/components/ui/text';"), false);
  assert.equal(importsReactNativeText("import { TextInput, View } from 'react-native';"), false);
});

test('every screen draws text with the kit Text', () => {
  const misses = ['app', 'src']
    .flatMap((folder) => sourceFiles(join(appRoot, folder)))
    .map((path) => relative(appRoot, path))
    .filter((path) => !ownTextAllowed.includes(path))
    .filter((path) => importsReactNativeText(readFileSync(join(appRoot, path), 'utf8')));
  assert.deepEqual(misses, [], 'Use Text from @/components/ui/text in these files.');
});
