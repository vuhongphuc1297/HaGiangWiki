export const MAX_EXPENSE_AMOUNT = 9_223_372_036_854_775_807n;
import type { Expense, ExpenseLedger } from '../../types/api.ts';

export function expenseCategoryKey(name: string | null) {
  return name?.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() ?? '';
}

type ExpenseGroup = { name: string; total: bigint; expenses: Expense[] };

export function groupExpenses(ledger: Pick<ExpenseLedger, 'categories'>, expenses: Expense[]) {
  const groups = new Map<string, ExpenseGroup>();
  for (const name of ledger.categories ?? []) {
    groups.set(expenseCategoryKey(name), { name, total: 0n, expenses: [] });
  }
  const uncategorized: ExpenseGroup = { name: 'Chưa phân loại', total: 0n, expenses: [] };
  for (const expense of expenses) {
    const key = expenseCategoryKey(expense.category);
    let group = key ? groups.get(key) : uncategorized;
    if (!group) {
      group = { name: expense.category!, total: 0n, expenses: [] };
      groups.set(key, group);
    }
    group.expenses.push(expense);
    group.total += BigInt(expense.amount);
  }
  if (uncategorized.expenses.length) groups.set('', uncategorized);
  return [...groups.entries()];
}

export function amountInput(value: string): string {
  // A minus sign or letters must remain invalid instead of silently becoming a positive amount.
  if (!/^[\d.,\s]*$/.test(value)) return value;
  return value.replace(/[.,\s]/g, '').replace(/^0+(?=\d)/, '');
}

export function formattedAmount(value: string): string {
  return /^\d+$/.test(value) ? new Intl.NumberFormat('vi-VN').format(BigInt(value)) : value;
}

export function positiveAmount(value: string): string | null {
  if (!/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > MAX_EXPENSE_AMOUNT) return null;
  return value;
}
