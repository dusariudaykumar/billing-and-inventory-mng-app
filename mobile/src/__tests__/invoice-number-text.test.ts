import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { invoiceNumberText, isSplitInsideGroup } from '../format.ts';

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

test('a number broken only after its "-" is not split; one broken inside "00012345" is', () => {
  assert.equal(isSplitInsideGroup(['#SRD-\u200B', '2024-\u200B25-\u200B', '00012345']), false);
  assert.equal(isSplitInsideGroup(['#SRD-\u200B', '2024-\u200B25-\u200B', '0001234', '5']), true);
  assert.equal(isSplitInsideGroup(['#0250']), false);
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
