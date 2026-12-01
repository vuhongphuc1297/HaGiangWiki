import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { User } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { HttpError, TRIP_ACCESS_DENIED } from '../../utils/httpError.js';
import { inTransaction } from '../../utils/transaction.js';
import { cleanExpenseCategory } from '../expense/expense.validation.js';
import { packingTitleKey } from '../packing/packing.templates.js';
import { BACKUP_LIMITS, BACKUP_MAX_BYTES, tripBackupSchema } from './backup.validation.js';
import type { TripBackup } from './backup.validation.js';

// These users only anchor historical ledger members and cannot have application sessions.
export const BACKUP_MEMBER_USER_PREFIX = 'backup_member_';

export function exportTripBackup(tripId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    // A single snapshot covers authorization, every ledger row and personal packing.
    const trip = await tx.trip.findFirst({
      where: { id: tripId, members: { some: { userId, status: 'ACTIVE' } } },
      select: {
        id: true, title: true, startDate: true, durationDays: true, vehicle: true, budget: true, timezone: true,
        members: {
          take: BACKUP_LIMITS.members + 1, orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
          select: { id: true, userId: true, nickname: true, role: true, status: true, user: { select: { displayName: true } } },
        },
        stops: {
          take: BACKUP_LIMITS.stops + 1, where: { deletedAt: null }, orderBy: [{ day: 'asc' }, { orderIndex: 'asc' }, { id: 'asc' }],
          select: {
            id: true, name: true, category: true, day: true, orderIndex: true, arriveTime: true,
            leaveTime: true, latitude: true, longitude: true, estimatedCost: true, notes: true,
          },
        },
        expenses: {
          take: BACKUP_LIMITS.expenses + 1, where: { deletedAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true, stopId: true, payerMemberId: true, amount: true, title: true, category: true, splitType: true, createdAt: true },
        },
        transfers: {
          take: BACKUP_LIMITS.settlements + 1, where: { deletedAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true, fromMemberId: true, toMemberId: true, amount: true, transferDate: true, notes: true, createdAt: true },
        },
        expenseCategories: {
          take: BACKUP_LIMITS.expenseCategories + 1, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { name: true },
        },
      },
    });
    if (!trip) throw new HttpError(403, TRIP_ACCESS_DENIED);
    if (trip.members.length > BACKUP_LIMITS.members) {
      throw new HttpError(409, 'Bản sao lưu hỗ trợ tối đa hai thành viên trong lịch sử chuyến đi.');
    }
    const exporter = trip.members.find((member) => member.userId === userId && member.status === 'ACTIVE');
    if (!exporter) throw new HttpError(403, TRIP_ACCESS_DENIED);
    const packingCategories = await tx.packingCategory.findMany({
      where: { memberId: exporter.id }, take: BACKUP_LIMITS.packingCategories + 1,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, name: true },
    });
    const packingItems = await tx.packingItem.findMany({
      where: { tripId, assignedToMemberId: exporter.id, isShared: false }, take: BACKUP_LIMITS.packingItems + 1,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, title: true, categoryId: true, isPacked: true },
    });
    const { members, stops, expenses, transfers, expenseCategories, ...tripSettings } = trip;
    const collections = { members, stops, expenses, settlements: transfers, expenseCategories, packingCategories, packingItems };
    for (const field of Object.keys(BACKUP_LIMITS) as (keyof typeof BACKUP_LIMITS)[]) {
      if (collections[field].length > BACKUP_LIMITS[field]) {
        throw new HttpError(413, 'Chuyến đi có quá nhiều dữ liệu cho một bản sao lưu.');
      }
    }

    const stopIds = new Set(stops.map((item) => item.id));
    const backup = tripBackupSchema.safeParse({
      schemaVersion: 1, exportedAt: new Date().toISOString(), exporterMemberId: exporter.id,
      trip: { ...tripSettings, startDate: trip.startDate.toISOString().slice(0, 10), budget: trip.budget.toString() },
      members: members.map(({ userId: _userId, user, ...member }) => ({ ...member, displayName: user.displayName })),
      stops: stops.map(({ estimatedCost, ...stop }) => ({ ...stop, estimatedCost: estimatedCost.toString() })),
      expenses: expenses.map(({ amount, createdAt, stopId, ...expense }) => ({
        ...expense, amount: amount.toString(), createdAt: createdAt.toISOString(),
        stopId: stopId && stopIds.has(stopId) ? stopId : null,
      })),
      settlements: transfers.map(({ amount, createdAt, transferDate, ...transfer }) => ({
        ...transfer, amount: amount.toString(), createdAt: createdAt.toISOString(), transferDate: transferDate.toISOString(),
      })),
      expenseCategories, packingCategories, packingItems,
    });
    if (!backup.success) throw new HttpError(409, 'Dữ liệu chuyến đi không phù hợp với định dạng sao lưu.');
    if (Buffer.byteLength(JSON.stringify(backup.data)) > BACKUP_MAX_BYTES) {
      throw new HttpError(413, 'Bản sao lưu vượt giới hạn 4 MiB.');
    }
    return backup.data;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

function requiredMappedId(ids: ReadonlyMap<string, string>, sourceId: string) {
  const id = ids.get(sourceId);
  if (!id) throw new Error('Validated backup reference could not be mapped.');
  return id;
}

export function importTripBackup(backup: TripBackup, user: User, transaction?: Prisma.TransactionClient) {
  return inTransaction(async (tx) => {
    const { id: _sourceTripId, budget, startDate, ...tripFields } = backup.trip;
    const trip = await tx.trip.create({
      data: { ...tripFields, budget: BigInt(budget), startDate: new Date(`${startDate}T00:00:00.000Z`) },
      select: { id: true },
    });
    const tripId = trip.id;
    const owner = await tx.tripMember.create({
      data: { tripId, userId: user.id, nickname: user.displayName, role: 'OWNER', status: 'ACTIVE' }, select: { id: true },
    });
    const memberIds = new Map([[backup.exporterMemberId, owner.id]]);
    const otherMember = backup.members.find((member) => member.id !== backup.exporterMemberId);
    if (otherMember && (backup.expenses.length || backup.settlements.length)) {
      const historical = await tx.tripMember.create({
        data: {
          trip: { connect: { id: tripId } },
          user: { create: { id: `${BACKUP_MEMBER_USER_PREFIX}${randomUUID()}`, displayName: otherMember.displayName } },
          nickname: otherMember.nickname, role: 'MEMBER', status: 'REVOKED', revokedAt: new Date(),
        },
        select: { id: true },
      });
      memberIds.set(otherMember.id, historical.id);
    }

    const stopIds = new Map<string, string>();
    if (backup.stops.length) {
      const ordered = backup.stops.toSorted((left, right) => left.day - right.day || left.orderIndex - right.orderIndex);
      const orderByDay = new Map<number, number>();
      await tx.stop.createMany({ data: ordered.map(({ id: sourceId, estimatedCost, ...stop }) => {
        const id = randomUUID();
        const orderIndex = (orderByDay.get(stop.day) ?? 0) + 1;
        orderByDay.set(stop.day, orderIndex);
        stopIds.set(sourceId, id);
        return { ...stop, id, tripId, orderIndex, estimatedCost: BigInt(estimatedCost) };
      }) });
    }
    if (backup.expenseCategories.length) {
      await tx.expenseCategory.createMany({ data: backup.expenseCategories.map((category) => {
        const name = cleanExpenseCategory(category.name);
        return { tripId, name, nameKey: name.toLowerCase() };
      }) });
    }
    if (backup.expenses.length) {
      await tx.expense.createMany({ data: backup.expenses.map(({ id: _id, stopId, payerMemberId, amount, createdAt, ...expense }) => ({
        ...expense, tripId, amount: BigInt(amount), createdAt: new Date(createdAt), idempotencyKey: randomUUID(),
        payerMemberId: requiredMappedId(memberIds, payerMemberId), stopId: stopId === null ? null : requiredMappedId(stopIds, stopId),
      })) });
    }
    if (backup.settlements.length) {
      await tx.settlementTransfer.createMany({ data: backup.settlements.map(({ id: _id, fromMemberId, toMemberId, amount, createdAt, transferDate, ...settlement }) => ({
        ...settlement, tripId, amount: BigInt(amount), createdAt: new Date(createdAt), transferDate: new Date(transferDate), idempotencyKey: randomUUID(),
        fromMemberId: requiredMappedId(memberIds, fromMemberId), toMemberId: requiredMappedId(memberIds, toMemberId),
      })) });
    }

    const packingCategoryIds = new Map<string, string>();
    if (backup.packingCategories.length) {
      await tx.packingCategory.createMany({ data: backup.packingCategories.map(({ id: sourceId, name }) => {
        const id = randomUUID();
        packingCategoryIds.set(sourceId, id);
        return { id, memberId: owner.id, name, nameKey: packingTitleKey(name) };
      }) });
    }
    if (backup.packingItems.length) {
      await tx.packingItem.createMany({ data: backup.packingItems.map(({ id: _id, categoryId, ...item }) => ({
        ...item, tripId, assignedToMemberId: owner.id, isShared: false,
        categoryId: categoryId === null ? null : requiredMappedId(packingCategoryIds, categoryId),
      })) });
    }
    return trip;
  }, transaction);
}
