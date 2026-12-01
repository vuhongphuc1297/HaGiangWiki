import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { app } from '../app.js';
import { prisma } from '../config/database.js';
import { importTripBackup } from '../modules/trip/backup.service.js';
import { tripBackupSchema } from '../modules/trip/backup.validation.js';
import { hashToken } from '../utils/crypto.js';
import { inTransaction } from '../utils/transaction.js';

type ApiOptions = { method?: string; cookie?: string; key?: string; body?: unknown; rawBody?: string };
type Backup = {
  schemaVersion: number;
  exportedAt: string;
  exporterMemberId: string;
  trip: { id: string; title: string; budget: string; startDate: string; durationDays: number };
  members: { id: string; displayName: string; role: string; status: string }[];
  stops: { id: string; name: string; day: number; orderIndex: number; latitude: number | null; estimatedCost: string }[];
  expenses: { id: string; title: string; amount: string; stopId: string | null; payerMemberId: string }[];
  settlements: { id: string; amount: string; toMemberId: string; fromMemberId: string; transferDate: string }[];
  expenseCategories: { name: string }[];
  packingCategories: { id: string; name: string }[];
  packingItems: { id: string; title: string; categoryId: string | null; isPacked: boolean }[];
};

test('Trip backup and restoration over HTTP and PostgreSQL', { timeout: 120_000 }, async (t) => {
  const prefix = `backup-${randomUUID()}`;
  const userIds: string[] = [];
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(async () => {
    const closed = new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    server.closeAllConnections();
    try {
      await closed;
      const where = { title: { startsWith: prefix } };
      const memberships = await prisma.tripMember.findMany({ where: { trip: where }, select: { userId: true } });
      await prisma.trip.deleteMany({ where });
      await prisma.user.deleteMany({ where: { id: { in: [...userIds, ...memberships.map(({ userId }) => userId)] } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  async function api<T = Record<string, unknown>>(path: string, options: ApiOptions = {}) {
    const headers = new Headers();
    if (options.cookie) headers.set('Cookie', options.cookie);
    if (options.key) headers.set('Idempotency-Key', options.key);
    if (options.body !== undefined || options.rawBody !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(base + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
      signal: AbortSignal.timeout(25_000),
    });
    const raw = await response.text();
    return { response, raw, body: JSON.parse(raw) as T };
  }

  async function register(suffix: string) {
    const result = await api<{ id: string }>('/api/auth/register-anonymous', {
      method: 'POST', body: { displayName: `${prefix}-${suffix}` },
    });
    assert.equal(result.response.status, 201, result.raw);
    const { id } = result.body;
    userIds.push(id);
    const cookie = result.response.headers.getSetCookie().find((value) => value.startsWith('session_token='))?.split(';')[0];
    assert.ok(cookie);
    return { id, cookie };
  }

  const [owner, companion, importer] = await Promise.all([register('A'), register('B'), register('C')]);
  const amount = 9_223_372_036_854_775_807n;
  const trip = await prisma.trip.create({
    data: {
      title: `${prefix}-Hà Giang`, startDate: new Date('2026-11-20'), budget: amount, vehicle: 'O_TO',
      members: { create: [
        { userId: owner.id, role: 'OWNER', nickname: 'Người xuất A' },
        { userId: companion.id, role: 'MEMBER', nickname: 'Bạn đồng hành B' },
      ] },
    },
    include: { members: true },
  });
  const ownerMember = trip.members.find((member) => member.userId === owner.id)!;
  const companionMember = trip.members.find((member) => member.userId === companion.id)!;
  const path = `/api/trips/${trip.id}`;
  const expenseKey = randomUUID();
  const transferKey = randomUUID();
  const [first, second, staging, deleted] = await Promise.all([
    prisma.stop.create({ data: { tripId: trip.id, name: 'Cổng trời', day: 1, orderIndex: 1, latitude: 23.05, longitude: 104.98, estimatedCost: amount } }),
    prisma.stop.create({ data: { tripId: trip.id, name: 'Đồng Văn', day: 1, orderIndex: 2 } }),
    prisma.stop.create({ data: { tripId: trip.id, name: 'Trong kho', day: 0, orderIndex: 1 } }),
    prisma.stop.create({ data: { tripId: trip.id, name: 'Địa điểm đã xóa', day: 2, deletedAt: new Date() } }),
  ]);
  const [categoryA, categoryB] = await Promise.all([
    prisma.packingCategory.create({ data: { memberId: ownerMember.id, name: 'Đồ riêng nhóm A', nameKey: 'đồ riêng nhóm a' } }),
    prisma.packingCategory.create({ data: { memberId: companionMember.id, name: 'Đồ riêng nhóm B', nameKey: 'đồ riêng nhóm b' } }),
  ]);
  const transferDate = new Date('2026-11-21T07:00:00.000Z');
  await prisma.$transaction([
    prisma.expenseCategory.create({ data: { tripId: trip.id, name: 'Phòng', nameKey: 'phòng' } }),
    prisma.expense.createMany({ data: [
      { tripId: trip.id, stopId: first.id, title: 'Homestay', amount, payerMemberId: ownerMember.id, category: 'Phòng', idempotencyKey: expenseKey },
      { tripId: trip.id, stopId: deleted.id, title: 'Chi riêng ở điểm đã xóa', amount: 50n, splitType: 'PERSONAL', payerMemberId: companionMember.id, idempotencyKey: randomUUID() },
      { tripId: trip.id, title: 'Khoản đã xóa', amount: 999n, payerMemberId: ownerMember.id, idempotencyKey: randomUUID(), deletedAt: new Date() },
    ] }),
    prisma.settlementTransfer.createMany({ data: [
      { tripId: trip.id, fromMemberId: companionMember.id, toMemberId: ownerMember.id, amount: 17n, transferDate, idempotencyKey: transferKey },
      { tripId: trip.id, fromMemberId: ownerMember.id, toMemberId: companionMember.id, amount: 900n, idempotencyKey: randomUUID(), deletedAt: new Date() },
    ] }),
    prisma.packingItem.createMany({ data: [
      { tripId: trip.id, assignedToMemberId: ownerMember.id, categoryId: categoryA.id, title: 'Balo tuyệt mật A', isPacked: true },
      { tripId: trip.id, assignedToMemberId: companionMember.id, categoryId: categoryB.id, title: 'Balo tuyệt mật B' },
      { tripId: trip.id, assignedToMemberId: ownerMember.id, title: 'Đồ chung cũ', isShared: true },
    ] }),
  ]);
  const mint = await api<{ inviteCode: string }>(path + '/invites', { method: 'POST', cookie: owner.cookie });
  assert.equal(mint.response.status, 409);
  const privateInviteToken = `unused-${randomUUID()}`;
  await prisma.tripInvite.create({ data: {
    tripId: trip.id, createdByUserId: owner.id, tokenHash: hashToken(privateInviteToken),
    expiresAt: new Date(Date.now() + 60_000),
  } });

  const exported = await api<Backup>(path + '/export', { cookie: owner.cookie });
  const backup = exported.body;

  await t.test('ACTIVE accounts download complete JSON with only their private packing data', async () => {
    assert.equal(exported.response.status, 200, exported.raw);
    assert.match(exported.response.headers.get('Content-Type') ?? '', /^application\/json\b/);
    assert.match(exported.response.headers.get('Content-Disposition') ?? '', /^attachment; filename="[^"]+\.json"/);
    assert.equal(exported.response.headers.get('Cache-Control'), 'no-store');
    assert.equal(backup.schemaVersion, 1);
    assert.ok(Number.isFinite(Date.parse(backup.exportedAt)));
    assert.equal(backup.exporterMemberId, ownerMember.id);
    assert.equal(backup.trip.id, trip.id);
    assert.equal(backup.trip.title, trip.title);
    assert.equal(backup.trip.budget, amount.toString());
    assert.deepEqual(backup.stops.map(({ id }) => id), [staging.id, first.id, second.id]);
    assert.equal(backup.stops[1]?.estimatedCost, amount.toString());
    assert.equal(backup.stops[1]?.latitude, 23.05);
    assert.deepEqual(new Map(backup.expenses.map((expense) => [expense.title, [expense.amount, expense.stopId]])), new Map([
      ['Homestay', [amount.toString(), first.id]], ['Chi riêng ở điểm đã xóa', ['50', null]],
    ]));
    assert.deepEqual(backup.settlements.map(({ amount, transferDate }) => [amount, transferDate]), [['17', transferDate.toISOString()]]);
    assert.deepEqual(backup.expenseCategories, [{ name: 'Phòng' }]);
    assert.deepEqual(backup.members.map(({ id }) => id).sort(), [ownerMember.id, companionMember.id].sort());
    assert.deepEqual(backup.packingItems.map(({ title, categoryId }) => [title, categoryId]), [['Balo tuyệt mật A', categoryA.id]]);
    assert.deepEqual(backup.packingCategories, [{ id: categoryA.id, name: categoryA.name }]);
    for (const secret of [
      ...userIds, owner.cookie.split('=')[1]!, companion.cookie.split('=')[1]!, privateInviteToken,
      hashToken(privateInviteToken), hashToken(owner.cookie.split('=')[1]!), expenseKey, transferKey,
      categoryB.id, categoryB.name, 'Balo tuyệt mật B', 'Đồ chung cũ',
    ]) assert.ok(!exported.raw.includes(secret), `Exposed fixture value: ${secret.length} characters`);
    assert.doesNotMatch(exported.raw, /"(?:tokenHash|session|inviteCode|idempotencyKey|userId)"\s*:/i);

    const fromB = await api<Backup>(path + '/export', { cookie: companion.cookie });
    assert.equal(fromB.response.status, 200, fromB.raw);
    assert.equal(fromB.body.exporterMemberId, companionMember.id);
    assert.deepEqual(fromB.body.packingItems.map(({ title }) => title), ['Balo tuyệt mật B']);
    assert.deepEqual(fromB.body.packingCategories.map(({ name }) => name), [categoryB.name]);
    assert.ok(!fromB.raw.includes('Balo tuyệt mật A'));
    assert.ok(!fromB.raw.includes(categoryA.id));
    assert.equal((await api(path + '/export')).response.status, 401);
    assert.equal((await api(path + '/export', { cookie: importer.cookie })).response.status, 403);
  });

  await t.test('concurrent import retries restore one independent trip and preserve the exact ledger', async () => {
    const options = { method: 'POST', cookie: importer.cookie, key: randomUUID(), body: backup };
    const imports = await Promise.all(Array.from({ length: 3 }, () => api<{ id: string }>('/api/trips/import', options)));
    for (const imported of imports) assert.equal(imported.response.status, 201, imported.raw);
    assert.deepEqual(imports.map(({ response }) => response.headers.get('X-Cache')).sort(), ['HIT', 'HIT', 'MISS']);
    const restoredId = imports[0]!.body.id;
    assert.ok(restoredId);
    assert.notEqual(restoredId, trip.id);
    assert.ok(imports.every(({ body }) => body.id === restoredId));
    assert.equal(await prisma.trip.count({ where: { title: trip.title } }), 2);
    await prisma.idempotencyRecord.updateMany({ where: { tripId: restoredId }, data: { expiresAt: new Date(0) } });
    const replay = await api<{ id: string }>('/api/trips/import', options);
    assert.equal(replay.response.status, 201, replay.raw);
    assert.equal(replay.response.headers.get('X-Cache'), 'HIT');
    assert.equal(replay.body.id, restoredId);
    assert.equal((await api('/api/trips/import', { ...options, body: { ...backup, trip: { ...backup.trip, title: `${prefix}-other` } } })).response.status, 409);
    assert.equal((await api('/api/trips/import', { method: 'POST', body: backup })).response.status, 401);

    const restored = await prisma.trip.findUniqueOrThrow({ where: { id: restoredId }, include: {
      members: { include: { user: { include: { sessions: true } } } },
      stops: { orderBy: [{ day: 'asc' }, { orderIndex: 'asc' }, { id: 'asc' }] },
      packingItems: { include: { category: true } },
      expenseCategories: true, expenses: true, transfers: true,
    } });
    assert.equal(restored.budget, amount);
    assert.equal(restored.vehicle, 'O_TO');
    assert.equal(restored.startDate.toISOString(), trip.startDate.toISOString());
    assert.deepEqual(restored.stops.map(({ name, day, orderIndex }) => [name, day, orderIndex]), [
      ['Trong kho', 0, 1], ['Cổng trời', 1, 1], ['Đồng Văn', 1, 2],
    ]);
    assert.ok(restored.stops.every(({ id }) => !backup.stops.some((stop) => stop.id === id)));
    assert.equal(restored.stops[1]?.estimatedCost, amount);
    const [activeOwner] = restored.members.filter(({ status }) => status === 'ACTIVE');
    assert.ok(activeOwner);
    assert.equal(restored.members.filter(({ status }) => status === 'ACTIVE').length, 1);
    assert.equal(activeOwner.userId, importer.id);
    assert.equal(activeOwner.role, 'OWNER');
    const historical = restored.members.find(({ status }) => status === 'REVOKED');
    assert.ok(historical);
    assert.ok(!userIds.includes(historical.userId));
    assert.equal(historical.user.sessions.length, 0);
    assert.ok(!trip.members.some(({ id }) => historical.id === id || activeOwner.id === id));
    assert.deepEqual(restored.expenseCategories.map(({ name }) => name), ['Phòng']);
    const homestay = restored.expenses.find(({ title }) => title === 'Homestay');
    const detached = restored.expenses.find(({ title }) => title === 'Chi riêng ở điểm đã xóa');
    assert.equal(restored.expenses.length, 2);
    assert.equal(homestay?.amount, amount);
    assert.equal(homestay.stopId, restored.stops[1]?.id);
    assert.equal(homestay.payerMemberId, activeOwner.id);
    assert.notEqual(homestay.idempotencyKey, expenseKey);
    assert.equal(detached?.stopId, null);
    assert.equal(detached.payerMemberId, historical.id);
    assert.deepEqual(restored.transfers.map((transfer) => [transfer.amount, transfer.fromMemberId, transfer.toMemberId, transfer.transferDate]), [
      [17n, historical.id, activeOwner.id, transferDate],
    ]);
    assert.deepEqual(restored.packingItems.map((item) => [item.title, item.isPacked, item.assignedToMemberId, item.category?.name]), [
      ['Balo tuyệt mật A', true, activeOwner.id, categoryA.name],
    ]);
    assert.notEqual(restored.packingItems[0]?.categoryId, categoryA.id);
    assert.equal((await api(`/api/trips/${restoredId}`, { cookie: companion.cookie })).response.status, 403);
    assert.equal((await api(`/api/trips/${restoredId}`, { cookie: owner.cookie })).response.status, 403);

    const ledger = await api<{ summary: { totalSpent: string; settlement: { debtorMemberId: string; creditorMemberId: string; netAmount: string } } }>(
      `/api/trips/${restoredId}/expenses`, { cookie: importer.cookie },
    );
    assert.equal(ledger.response.status, 200, ledger.raw);
    assert.equal(ledger.body.summary.totalSpent, (amount + 50n).toString());
    assert.deepEqual(ledger.body.summary.settlement, {
      debtorMemberId: historical.id, creditorMemberId: activeOwner.id, netAmount: (amount / 2n - 17n).toString(), isSettled: false,
    });
    assert.equal((await api(`/api/trips/${restoredId}/invites`, { method: 'POST', cookie: importer.cookie })).response.status, 409);
    const reexported = await api<Backup>(`/api/trips/${restoredId}/export`, { cookie: importer.cookie });
    assert.equal(reexported.response.status, 200, reexported.raw);
    assert.equal(reexported.body.exporterMemberId, activeOwner.id);
    assert.equal(reexported.body.trip.budget, backup.trip.budget);
  });

  await t.test('malformed and inconsistent files return 400 without leaving a partial trip or receipt', async () => {
    const importPath = '/api/trips/import';
    const key = randomUUID();
    const options = { method: 'POST', cookie: importer.cookie, key };
    const attempt = { ...backup, trip: { ...backup.trip, title: `${prefix}-invalid` } };
    const invalid = [
      { rawBody: '{"schemaVersion":' },
      { body: { ...attempt, schemaVersion: 2 } },
      { body: { ...attempt, trip: { ...attempt.trip, startDate: '2026-02-30' } } },
      { body: { ...attempt, trip: { ...attempt.trip, title: undefined } } },
      { body: { ...attempt, expenses: [{ ...backup.expenses[0], amount: '-1' }] } },
      { body: { ...attempt, expenses: [{ ...backup.expenses[0], amount: '9223372036854775808' }] } },
      { body: { ...attempt, expenses: [{ ...backup.expenses[0], amount: Number.MAX_SAFE_INTEGER + 1 }] } },
      { body: { ...attempt, expenses: [{ ...backup.expenses[0], stopId: deleted.id }] } },
      { body: { ...attempt, settlements: [{ ...backup.settlements[0], fromMemberId: importer.id }] } },
      { body: { ...attempt, packingItems: [{ ...backup.packingItems[0], categoryId: categoryB.id }] } },
      { body: { ...attempt, stops: [{ ...backup.stops[0], latitude: 91, longitude: 105 }] } },
      { body: { ...attempt, stops: [{ ...backup.stops[0], latitude: 23, longitude: null }] } },
      { body: { ...attempt, stops: Array.from({ length: 5001 }, (_, index) => ({ ...backup.stops[0], id: `over-${index}` })) } },
    ];
    for (const [index, payload] of invalid.entries()) {
      const result = await api(importPath, { ...options, ...payload });
      assert.equal(result.response.status, 400, `Case ${index + 1}: ${result.raw.slice(0, 500)}`);
    }
    assert.equal(await prisma.trip.count({ where: { title: attempt.trip.title } }), 0);
    assert.equal(await prisma.tripMember.count({ where: { userId: importer.id, status: 'ACTIVE' } }), 1);
    assert.equal(await prisma.idempotencyRecord.count({ where: { userId: importer.id } }), 1);
    const corrected = await api(importPath, { ...options, body: attempt });
    assert.equal(corrected.response.status, 201, corrected.raw);
    assert.equal(corrected.response.headers.get('X-Cache'), 'MISS');
  });

  await t.test('rollback removes a fully restored trip; a file without a ledger leaves room for a companion', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: importer.id } });
    const title = `${prefix}-transaction`;
    const rolledBack = tripBackupSchema.parse({ ...backup, trip: { ...backup.trip, title } });
    let writtenId: string | undefined;
    let placeholderId: string | undefined;
    await assert.rejects(inTransaction(async (tx) => {
      const imported = await importTripBackup(rolledBack, user, tx);
      writtenId = imported.id;
      const placeholder = await tx.tripMember.findFirstOrThrow({ where: { tripId: writtenId, status: 'REVOKED' } });
      placeholderId = placeholder.userId;
      assert.equal(await tx.expense.count({ where: { tripId: writtenId } }), 2);
      assert.equal(await tx.packingItem.count({ where: { tripId: writtenId } }), 1);
      throw new Error('test rollback after restore');
    }), /test rollback after restore/);
    assert.ok(writtenId && placeholderId);
    assert.equal(await prisma.trip.count({ where: { id: writtenId } }), 0);
    assert.equal(await prisma.user.count({ where: { id: placeholderId } }), 0);
    assert.equal(await prisma.expense.count({ where: { tripId: writtenId } }), 0);
    assert.equal(await prisma.packingItem.count({ where: { tripId: writtenId } }), 0);

    const imported = await api<{ id: string }>('/api/trips/import', {
      method: 'POST', cookie: importer.cookie,
      body: {
        schemaVersion: backup.schemaVersion, exportedAt: backup.exportedAt, exporterMemberId: backup.exporterMemberId,
        trip: { ...backup.trip, title }, stops: backup.stops, members: backup.members,
      },
    });
    assert.equal(imported.response.status, 201, imported.raw);
    assert.equal(await prisma.tripMember.count({ where: { tripId: imported.body.id } }), 1);
    assert.equal((await api(`/api/trips/${imported.body.id}/invites`, { method: 'POST', cookie: importer.cookie })).response.status, 201);
  });

  await t.test('OWNER revocation stops companion writes, cached replay and backup while retaining history', async () => {
    const memberPath = `${path}/members/${companionMember.id}`;
    const edit = { method: 'PATCH', cookie: companion.cookie, key: randomUUID(), body: { name: 'Đồng Văn cũ', version: second.version } };
    assert.equal((await api(`${path}/stops/${second.id}`, edit)).response.status, 200);
    assert.equal((await api(memberPath, { method: 'DELETE', cookie: companion.cookie })).response.status, 403);
    assert.equal((await api(`${path}/members/${ownerMember.id}`, { method: 'DELETE', cookie: owner.cookie })).response.status, 403);
    assert.equal((await api(`${path}/members/${randomUUID()}`, { method: 'DELETE', cookie: owner.cookie })).response.status, 404);
    const removed = await api(memberPath, { method: 'DELETE', cookie: owner.cookie });
    assert.equal(removed.response.status, 200, removed.raw);
    assert.deepEqual(removed.body, { success: true });
    const membership = () => prisma.tripMember.findUniqueOrThrow({ where: { id: companionMember.id } });
    const revoked = await membership();
    assert.equal(revoked.status, 'REVOKED');
    assert.ok(revoked.revokedAt);
    assert.equal((await api(memberPath, { method: 'DELETE', cookie: owner.cookie })).response.status, 200);
    assert.equal((await membership()).revokedAt?.getTime(), revoked.revokedAt.getTime());
    assert.ok((await prisma.tripInvite.findUniqueOrThrow({ where: { tokenHash: hashToken(privateInviteToken) } })).revokedAt);
    assert.equal((await api(path + '/export', { cookie: companion.cookie })).response.status, 403);
    assert.equal((await api(`${path}/stops/${second.id}`, edit)).response.status, 403);
    assert.equal((await api(path + '/stops', { method: 'POST', cookie: companion.cookie, body: { name: 'Bị từ chối', day: 1 } })).response.status, 403);
    assert.equal((await api(path + '/expenses', {
      method: 'POST', cookie: companion.cookie, key: randomUUID(),
      body: { title: 'Bị từ chối', payerMemberId: companionMember.id, amount: 10 },
    })).response.status, 403);
    const after = await api<Backup>(path + '/export', { cookie: owner.cookie });
    assert.equal(after.response.status, 200, after.raw);
    assert.equal(after.body.members.find(({ id }) => id === companionMember.id)?.status, 'REVOKED');
    assert.deepEqual(after.body.expenses, backup.expenses);
    assert.deepEqual(after.body.settlements, backup.settlements);
  });
});
