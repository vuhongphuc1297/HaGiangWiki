import assert from 'node:assert/strict';
import test from 'node:test';
import { amountInput, formattedAmount, groupExpenses, positiveAmount } from '../src/features/expenses/expense.form.ts';
import type { Expense } from '../src/types/api.ts';

test('VND input preserves exact dong through formatting including values beyond Number precision', () => {
  for (const value of ['1', '101001', '9007199254740993', '9223372036854775807']) {
    const display = formattedAmount(value);
    assert.equal(amountInput(display), value);
    assert.equal(positiveAmount(amountInput(display)), value);
  }
  assert.equal(formattedAmount('600000'), '600.000');
  assert.equal(amountInput('000600000'), '600000');
});

test('invalid monetary input never silently becomes a positive expense', () => {
  for (const value of ['', '0', '-1', '+1', '1e3', 'NaN', '100 đ', 'abc', '9223372036854775808']) {
    assert.equal(positiveAmount(amountInput(value)), null, value);
  }
});

test('clearing or correcting a draft amount keeps it editable after validation errors', () => {
  assert.equal(formattedAmount(amountInput('')), '');
  assert.equal(positiveAmount('0'), null);
  assert.equal(positiveAmount(amountInput('100.000')), '100000');
  assert.equal(formattedAmount(amountInput('101.001')), '101.001');
});

test('manual categories retain order and empty groups, with exact totals for old and uncategorized expenses', () => {
  const row = (category: string | null, amount: string): Expense => ({
    id: amount, tripId: 'trip', title: 'Khoản chi', amount, payerMemberId: 'a', splitType: 'EQUAL',
    category, stopId: null, version: 1, createdAt: '', updatedAt: '', deletedAt: null,
  });
  const groups = groupExpenses({ categories: ['Đồ ăn', 'Quà'] }, [
    row('  ĐỒ  ĂN  '.normalize('NFD'), '9223372036854775807'), row('Đồ ăn', '1'),
    row('Vé tham quan', '1000'), row(null, '2000'),
  ]);
  assert.deepEqual(groups.map(([, group]) => [group.name, group.total, group.expenses.length]), [
    ['Đồ ăn', 9223372036854775808n, 2], ['Quà', 0n, 0], ['Vé tham quan', 1000n, 1], ['Chưa phân loại', 2000n, 1],
  ]);
  assert.deepEqual(groupExpenses({}, []), []);
});
