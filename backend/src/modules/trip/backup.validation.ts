import { z } from 'zod';
import { cleanExpenseCategory } from '../expense/expense.validation.js';
import { packingTitleKey } from '../packing/packing.templates.js';

export const BACKUP_MAX_BYTES = 4 * 1024 * 1024;
export const BACKUP_LIMITS = {
  members: 2,
  stops: 750,
  expenses: 2_500,
  settlements: 1_000,
  expenseCategories: 250,
  packingCategories: 250,
  packingItems: 1_000,
} as const;

const text = (max: number) => z.string().max(max).refine((value) => !value.includes('\0'));
const requiredText = (max: number) => text(max).refine((value) => value.trim().length > 0);
const id = z.string().regex(/^[A-Za-z0-9_-]{1,200}$/);
const date = z.iso.date().refine((value) => !value.startsWith('0000-'));
const timestamp = z.iso.datetime({ precision: 3 }).refine((value) => !value.startsWith('0000-'));
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();
const timezone = requiredText(100).refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Múi giờ không hợp lệ.');
const money = z.string().refine((value) => /^(0|[1-9]\d{0,18})$/.test(value)
  && BigInt(value) <= 9_223_372_036_854_775_807n, 'Số tiền phải là chuỗi số nguyên trong giới hạn lưu trữ.');
const positiveMoney = money.refine((value) => value !== '0', 'Số tiền phải lớn hơn 0.');

// Reject oversized collections before validating their individual elements.
function collection<T extends z.ZodType>(item: T, limit: number) {
  return z.custom<unknown[]>((value) => Array.isArray(value) && value.length <= limit,
    `Cần một danh sách có tối đa ${limit} mục.`).pipe(z.array(item));
}

const trip = z.strictObject({
  id, title: requiredText(200), startDate: date, durationDays: z.int().min(1).max(30),
  vehicle: z.enum(['XE_MAY', 'O_TO', 'MAY_BAY']), budget: money, timezone,
});
const member = z.strictObject({
  id, nickname: requiredText(50), displayName: requiredText(50),
  role: z.enum(['OWNER', 'MEMBER']), status: z.enum(['ACTIVE', 'REVOKED']),
});
const stop = z.strictObject({
  id, name: requiredText(160), category: requiredText(60).nullable(), day: z.int().min(0).max(30),
  orderIndex: z.int().min(0).max(2_147_483_647), arriveTime: localTime, leaveTime: localTime,
  latitude: z.number().min(-90).max(90).nullable(), longitude: z.number().min(-180).max(180).nullable(),
  estimatedCost: money, notes: text(2_000).nullable(),
});
const expense = z.strictObject({
  id, stopId: id.nullable(), payerMemberId: id, amount: positiveMoney, title: requiredText(160),
  category: requiredText(60).nullable(), splitType: z.enum(['EQUAL', 'FOR_OTHER', 'PERSONAL']), createdAt: timestamp,
});
const settlement = z.strictObject({
  id, fromMemberId: id, toMemberId: id, amount: positiveMoney, transferDate: timestamp,
  notes: text(2_000).nullable(), createdAt: timestamp,
});
const expenseCategory = z.strictObject({ name: requiredText(60) });
const packingCategory = z.strictObject({ id, name: requiredText(60) });
const packingItem = z.strictObject({ id, title: requiredText(160), categoryId: id.nullable(), isPacked: z.boolean() });

export const tripBackupSchema = z.strictObject({
  schemaVersion: z.literal(1), exportedAt: timestamp, exporterMemberId: id, trip,
  members: collection(member, BACKUP_LIMITS.members),
  stops: collection(stop, BACKUP_LIMITS.stops),
  expenses: collection(expense, BACKUP_LIMITS.expenses).default([]),
  settlements: collection(settlement, BACKUP_LIMITS.settlements).default([]),
  expenseCategories: collection(expenseCategory, BACKUP_LIMITS.expenseCategories).default([]),
  packingCategories: collection(packingCategory, BACKUP_LIMITS.packingCategories).default([]),
  packingItems: collection(packingItem, BACKUP_LIMITS.packingItems).default([]),
}).superRefine((backup, ctx) => {
  function issue(path: (string | number)[], message: string) {
    ctx.addIssue({ code: 'custom', path, message });
  }
  const idCollections = ['members', 'stops', 'expenses', 'settlements', 'packingCategories', 'packingItems'] as const;
  for (const field of idCollections) {
    if (new Set(backup[field].map((item) => item.id)).size !== backup[field].length) {
      issue([field], 'Mã trong danh sách phải duy nhất.');
    }
  }
  for (const [field, keys] of [
    ['expenseCategories', backup.expenseCategories.map(({ name }) => cleanExpenseCategory(name).toLowerCase())],
    ['packingCategories', backup.packingCategories.map(({ name }) => packingTitleKey(name))],
  ] as const) {
    if (new Set(keys).size !== keys.length) issue([field], 'Tên danh mục trong danh sách phải duy nhất.');
  }
  const memberIds = new Set(backup.members.map((item) => item.id));
  const stopIds = new Set(backup.stops.map((item) => item.id));
  const packingCategoryIds = new Set(backup.packingCategories.map((item) => item.id));
  if (backup.members.filter((item) => item.role === 'OWNER').length !== 1) {
    issue(['members'], 'Bản sao lưu cần một chủ chuyến đi.');
  }
  if (!backup.members.some((item) => item.id === backup.exporterMemberId && item.status === 'ACTIVE')) {
    issue(['exporterMemberId'], 'Người tạo bản sao lưu phải là thành viên đang tham gia.');
  }
  backup.stops.forEach((item, index) => {
    if (item.day > backup.trip.durationDays) issue(['stops', index, 'day'], 'Ngày vượt thời lượng chuyến đi.');
    if ((item.latitude === null) !== (item.longitude === null)) {
      issue(['stops', index, 'latitude'], 'Vĩ độ và kinh độ phải cùng có giá trị hoặc cùng để trống.');
    }
  });
  backup.expenses.forEach((item, index) => {
    if (!memberIds.has(item.payerMemberId)) issue(['expenses', index, 'payerMemberId'], 'Không tìm thấy người trả trong bản sao lưu.');
    if (item.stopId !== null && !stopIds.has(item.stopId)) issue(['expenses', index, 'stopId'], 'Không tìm thấy điểm dừng trong bản sao lưu.');
    if (item.splitType === 'FOR_OTHER' && memberIds.size !== 2) issue(['expenses', index, 'splitType'], 'Chi hộ cần hai thành viên.');
  });
  backup.settlements.forEach((item, index) => {
    if (!memberIds.has(item.fromMemberId)) issue(['settlements', index, 'fromMemberId'], 'Không tìm thấy người chuyển trong bản sao lưu.');
    if (!memberIds.has(item.toMemberId) || item.fromMemberId === item.toMemberId) {
      issue(['settlements', index, 'toMemberId'], 'Người nhận phải là thành viên khác trong bản sao lưu.');
    }
  });
  backup.packingItems.forEach((item, index) => {
    if (item.categoryId !== null && !packingCategoryIds.has(item.categoryId)) {
      issue(['packingItems', index, 'categoryId'], 'Không tìm thấy danh mục hành trang cá nhân trong bản sao lưu.');
    }
  });
});

export type TripBackup = z.output<typeof tripBackupSchema>;
