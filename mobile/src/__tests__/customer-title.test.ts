import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCustomerTitle } from '../bill/customer-title.ts';

// The same cases as the website's test of helpers/customer-title.ts.
test('prints a name once when the company is named like the person', () => {
  assert.equal(formatCustomerTitle('Ram', 'Ram'), 'Ram');
  assert.equal(formatCustomerTitle('Ram ', 'ram'), 'Ram');
  assert.equal(formatCustomerTitle('Ravi 244', 'Ravi 244'), 'Ravi 244');
});

test('prints the company and then the person when they differ', () => {
  assert.equal(formatCustomerTitle('Mahesh Constructions', 'Mahesh'), 'Mahesh Constructions Mahesh');
});

test('prints the person alone when there is no company', () => {
  assert.equal(formatCustomerTitle('', 'Ravi'), 'Ravi');
  assert.equal(formatCustomerTitle(undefined, undefined), '---');
});
