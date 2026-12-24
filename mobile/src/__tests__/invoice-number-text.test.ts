import assert from 'node:assert/strict';
import { test } from 'node:test';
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
