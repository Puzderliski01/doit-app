import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_ERROR_MAX_LENGTH,
  OFFLINE_QUEUE_MAX_ENTRIES,
  OFFLINE_QUEUE_VERSION,
  OFFLINE_RETRY_BASE_MS,
  OFFLINE_RETRY_MAX_MS,
  createOfflineOp,
  enqueueOfflineOp,
  isOfflineOpKind,
  isOfflineSaveKind,
  markOfflineOpFailed,
  offlineOpFamily,
  offlineOpKey,
  offlineQueueStorageKey,
  offlineRetryDelayMs,
  parseOfflineQueue,
  readyOfflineOps,
  removeOfflineOp,
  resetOfflineBackoff,
  serializeOfflineQueue,
  truncateOfflineError,
  type OfflineQueueEntry,
} from '../src/features/sync/offlineQueue.ts';

function taskSave(entityId: string, payload: object, now = 1000): OfflineQueueEntry {
  return createOfflineOp('task_save', entityId, payload, now);
}

function taskDelete(entityId: string, now = 1000): OfflineQueueEntry {
  return createOfflineOp('task_delete', entityId, undefined, now);
}

describe('offline queue — keys and kind guards', () => {
  test('storage key is scoped per uid and versioned', () => {
    assert.equal(offlineQueueStorageKey('uid-1'), 'doit_offline_queue_v1_uid-1');
    assert.equal(offlineQueueStorageKey('abc'), 'doit_offline_queue_v1_abc');
    assert.notEqual(offlineQueueStorageKey('a'), offlineQueueStorageKey('b'));
  });

  test('isOfflineOpKind accepts only known operation kinds', () => {
    assert.equal(isOfflineOpKind('task_save'), true);
    assert.equal(isOfflineOpKind('task_delete'), true);
    assert.equal(isOfflineOpKind('fitness_save'), true);
    assert.equal(isOfflineOpKind('fitness_delete'), true);
    assert.equal(isOfflineOpKind('profile_save'), true);

    assert.equal(isOfflineOpKind('task_update'), false);
    assert.equal(isOfflineOpKind(''), false);
    assert.equal(isOfflineOpKind(null), false);
    assert.equal(isOfflineOpKind(undefined), false);
    assert.equal(isOfflineOpKind(42), false);
    assert.equal(isOfflineOpKind({}), false);
  });

  test('families and canonical keys are shared by save/delete pairs', () => {
    assert.equal(offlineOpFamily('task_save'), 'task');
    assert.equal(offlineOpFamily('task_delete'), 'task');
    assert.equal(offlineOpFamily('fitness_save'), 'fitness');
    assert.equal(offlineOpFamily('fitness_delete'), 'fitness');
    assert.equal(offlineOpFamily('profile_save'), 'profile');

    assert.equal(offlineOpKey('task_save', 't1'), 'task:t1');
    assert.equal(offlineOpKey('task_delete', 't1'), 'task:t1');
    assert.equal(offlineOpKey('fitness_save', 'e1'), 'fitness:e1');
    assert.equal(offlineOpKey('fitness_delete', 'e1'), 'fitness:e1');
    assert.equal(offlineOpKey('profile_save', 'u1'), 'profile:u1');
  });

  test('isOfflineSaveKind distinguishes save from delete ops', () => {
    assert.equal(isOfflineSaveKind('task_save'), true);
    assert.equal(isOfflineSaveKind('fitness_save'), true);
    assert.equal(isOfflineSaveKind('profile_save'), true);
    assert.equal(isOfflineSaveKind('task_delete'), false);
    assert.equal(isOfflineSaveKind('fitness_delete'), false);
  });
});

describe('offline queue — createOfflineOp', () => {
  test('creates a save entry with payload and zeroed retry state', () => {
    const op = createOfflineOp('task_save', 't1', { id: 't1', title: 'A' }, 5000);
    assert.deepEqual(op, {
      id: 'task:t1',
      kind: 'task_save',
      entityId: 't1',
      payload: { id: 't1', title: 'A' },
      queuedAt: 5000,
      updatedAt: 5000,
      attempts: 0,
      nextAttemptAt: 0,
    });
    assert.equal('lastError' in op, false);
  });

  test('delete entry has no payload property', () => {
    const op = taskDelete('t1', 1234);
    assert.equal(op.id, 'task:t1');
    assert.equal('payload' in op, false);
    assert.equal(op.attempts, 0);
    assert.equal(op.nextAttemptAt, 0);
    assert.equal(op.queuedAt, 1234);
    assert.equal(op.updatedAt, 1234);
  });

  test('non-finite now falls back to a finite timestamp', () => {
    const before = Date.now();
    const op = createOfflineOp('profile_save', 'u1', { theme: 'dark' }, Number.NaN);
    const after = Date.now();
    assert.ok(Number.isFinite(op.queuedAt));
    assert.ok(op.queuedAt >= before && op.queuedAt <= after);
  });
});

describe('offline queue — enqueue and coalescing', () => {
  test('appends new ops in FIFO order without mutating inputs', () => {
    const first = taskSave('t1', { id: 't1', v: 1 }, 100);
    const second = taskSave('t2', { id: 't2', v: 1 }, 110);
    const base = [first];
    const baseSnapshot = JSON.parse(JSON.stringify(base));

    const { queue, dropped } = enqueueOfflineOp(base, second);
    assert.equal(dropped.length, 0);
    assert.equal(queue.length, 2);
    assert.equal(queue[0].entityId, 't1');
    assert.equal(queue[1].entityId, 't2');
    assert.deepEqual(base, baseSnapshot);
    assert.notEqual(queue[0], first);
    assert.notEqual(queue[1], second);
  });

  test('save + save coalesces to latest payload, keeps position/queuedAt, resets retry', () => {
    const q1 = [taskSave('t1', { v: 1 }, 100), taskSave('t2', { v: 1 }, 110)];
    const failed = markOfflineOpFailed(q1, 'task:t1', new Error('network down'), 150);
    assert.equal(failed[0].attempts, 1);
    assert.equal(failed[0].lastError, 'network down');

    const { queue, dropped } = enqueueOfflineOp(failed, taskSave('t1', { v: 2 }, 200));
    assert.equal(dropped.length, 0);
    assert.equal(queue.length, 2);
    assert.equal(queue[0].id, 'task:t1');
    assert.equal(queue[0].entityId, 't1');
    assert.equal(queue[0].kind, 'task_save');
    assert.deepEqual(queue[0].payload, { v: 2 });
    assert.equal(queue[0].queuedAt, 100);
    assert.equal(queue[0].updatedAt, 200);
    assert.equal(queue[0].attempts, 0);
    assert.equal(queue[0].nextAttemptAt, 0);
    assert.equal('lastError' in queue[0], false);
    assert.equal(queue[1].entityId, 't2');
    assert.equal(queue[1].updatedAt, 110);
    // input entries untouched
    assert.equal(failed[0].attempts, 1);
    assert.equal(failed[0].lastError, 'network down');
  });

  test('save + delete coalesces to delete and drops payload', () => {
    const base = [taskSave('t1', { id: 't1' }, 100), taskSave('t2', { id: 't2' }, 110)];
    const { queue } = enqueueOfflineOp(base, taskDelete('t1', 250));
    assert.equal(queue.length, 2);
    assert.equal(queue[0].id, 'task:t1');
    assert.equal(queue[0].kind, 'task_delete');
    assert.equal('payload' in queue[0], false);
    assert.equal(queue[0].queuedAt, 100);
    assert.equal(queue[0].updatedAt, 250);
    assert.equal(queue[1].id, 'task:t2');
  });

  test('delete + save coalesces to save with new payload', () => {
    const base = [taskDelete('t1', 100)];
    const { queue } = enqueueOfflineOp(base, taskSave('t1', { id: 't1', completed: true }, 300));
    assert.equal(queue.length, 1);
    assert.equal(queue[0].kind, 'task_save');
    assert.deepEqual(queue[0].payload, { id: 't1', completed: true });
    assert.equal(queue[0].queuedAt, 100);
    assert.equal(queue[0].updatedAt, 300);
    assert.equal(queue[0].attempts, 0);
    assert.equal(queue[0].nextAttemptAt, 0);
  });

  test('delete + delete stays a single delete without payload', () => {
    const base = [taskDelete('t1', 100)];
    const { queue } = enqueueOfflineOp(base, taskDelete('t1', 400));
    assert.equal(queue.length, 1);
    assert.equal(queue[0].kind, 'task_delete');
    assert.equal('payload' in queue[0], false);
    assert.equal(queue[0].queuedAt, 100);
    assert.equal(queue[0].updatedAt, 400);
  });

  test('fitness ops coalesce by entity across save/delete', () => {
    const save = createOfflineOp('fitness_save', 'e1', { id: 'e1', vol: 10 }, 100);
    let q = [save];
    q = enqueueOfflineOp(q, createOfflineOp('fitness_save', 'e1', { id: 'e1', vol: 20 }, 150)).queue;
    assert.equal(q.length, 1);
    assert.deepEqual(q[0].payload, { id: 'e1', vol: 20 });
    assert.equal(q[0].queuedAt, 100);

    q = enqueueOfflineOp(q, createOfflineOp('fitness_delete', 'e1', undefined, 200)).queue;
    assert.equal(q.length, 1);
    assert.equal(q[0].kind, 'fitness_delete');
    assert.equal('payload' in q[0], false);
    assert.equal(q[0].id, 'fitness:e1');

    q = enqueueOfflineOp(q, createOfflineOp('fitness_save', 'e1', { id: 'e1', vol: 30 }, 250)).queue;
    assert.equal(q.length, 1);
    assert.equal(q[0].kind, 'fitness_save');
    assert.deepEqual(q[0].payload, { id: 'e1', vol: 30 });
    assert.equal(q[0].queuedAt, 100);
  });

  test('profile saves coalesce and keep original position', () => {
    let q: OfflineQueueEntry[] = [];
    q = enqueueOfflineOp(q, createOfflineOp('profile_save', 'u1', { name: 'A' }, 100)).queue;
    q = enqueueOfflineOp(q, taskSave('t1', { id: 't1' }, 110)).queue;
    q = enqueueOfflineOp(q, createOfflineOp('profile_save', 'u1', { name: 'B' }, 200)).queue;
    assert.equal(q.length, 2);
    assert.equal(q[0].id, 'profile:u1');
    assert.deepEqual(q[0].payload, { name: 'B' });
    assert.equal(q[0].queuedAt, 100);
    assert.equal(q[0].updatedAt, 200);
    assert.equal(q[1].id, 'task:t1');
  });

  test('cap drops oldest entries and reports them', () => {
    const base: OfflineQueueEntry[] = [];
    for (let i = 0; i < OFFLINE_QUEUE_MAX_ENTRIES; i += 1) {
      base.push(taskSave(`t${i}`, { i }, 1000 + i));
    }
    const { queue, dropped } = enqueueOfflineOp(base, taskSave('t-new', { i: 999 }, 9999));
    assert.equal(queue.length, OFFLINE_QUEUE_MAX_ENTRIES);
    assert.equal(dropped.length, 1);
    assert.equal(dropped[0].entityId, 't0');
    assert.equal(queue[0].entityId, 't1');
    assert.equal(queue[queue.length - 1].entityId, 't-new');
    assert.equal(base.length, OFFLINE_QUEUE_MAX_ENTRIES);
    assert.equal(base[0].entityId, 't0');
  });

  test('cap reports multiple dropped entries oldest-first', () => {
    const base: OfflineQueueEntry[] = [];
    for (let i = 0; i < OFFLINE_QUEUE_MAX_ENTRIES; i += 1) {
      base.push(taskSave(`t${i}`, { i }, 1000 + i));
    }
    let q = base;
    const allDropped: string[] = [];
    for (const id of ['n1', 'n2', 'n3']) {
      const res = enqueueOfflineOp(q, taskSave(id, { id }, 5000));
      q = res.queue;
      allDropped.push(...res.dropped.map((entry) => entry.entityId));
    }
    assert.deepEqual(allDropped, ['t0', 't1', 't2']);
    assert.equal(q.length, OFFLINE_QUEUE_MAX_ENTRIES);
    assert.equal(q[0].entityId, 't3');
    assert.equal(q[q.length - 1].entityId, 'n3');
  });

  test('coalescing an existing id never triggers cap drop', () => {
    const base: OfflineQueueEntry[] = [];
    for (let i = 0; i < OFFLINE_QUEUE_MAX_ENTRIES; i += 1) {
      base.push(taskSave(`t${i}`, { i }, 1000 + i));
    }
    const { queue, dropped } = enqueueOfflineOp(base, taskSave('t0', { i: 42 }, 9000));
    assert.equal(dropped.length, 0);
    assert.equal(queue.length, OFFLINE_QUEUE_MAX_ENTRIES);
    assert.deepEqual(queue[0].payload, { i: 42 });
    assert.equal(queue[0].updatedAt, 9000);
  });
});

describe('offline queue — remove, backoff, retry', () => {
  test('removeOfflineOp removes by id and keeps order without mutating input', () => {
    const base = [
      taskSave('t1', { id: 't1' }, 1),
      taskSave('t2', { id: 't2' }, 2),
      taskSave('t3', { id: 't3' }, 3),
    ];
    const next = removeOfflineOp(base, 'task:t2');
    assert.deepEqual(next.map((entry) => entry.entityId), ['t1', 't3']);
    assert.equal(base.length, 3);
    assert.equal(next[0], base[0]);
  });

  test('retry delay doubles from base and caps at max', () => {
    assert.equal(offlineRetryDelayMs(0), OFFLINE_RETRY_BASE_MS);
    assert.equal(offlineRetryDelayMs(1), OFFLINE_RETRY_BASE_MS);
    assert.equal(offlineRetryDelayMs(2), OFFLINE_RETRY_BASE_MS * 2);
    assert.equal(offlineRetryDelayMs(3), OFFLINE_RETRY_BASE_MS * 4);
    assert.equal(offlineRetryDelayMs(4), OFFLINE_RETRY_BASE_MS * 8);
    assert.equal(offlineRetryDelayMs(5), OFFLINE_RETRY_BASE_MS * 16);
    assert.equal(offlineRetryDelayMs(6), OFFLINE_RETRY_MAX_MS);
    assert.equal(offlineRetryDelayMs(50), OFFLINE_RETRY_MAX_MS);
    assert.equal(offlineRetryDelayMs(-4), OFFLINE_RETRY_BASE_MS);
    assert.equal(offlineRetryDelayMs(Number.NaN), OFFLINE_RETRY_BASE_MS);
  });

  test('markOfflineOpFailed increments attempts, schedules retry, stores error', () => {
    const base = [taskSave('t1', { id: 't1' }, 100), taskSave('t2', { id: 't2' }, 120)];
    const failed = markOfflineOpFailed(base, 'task:t1', new Error('network down'), 10_000);
    assert.equal(failed[0].attempts, 1);
    assert.equal(failed[0].nextAttemptAt, 13_000);
    assert.equal(failed[0].lastError, 'network down');
    assert.equal(failed[0].queuedAt, 100);
    assert.equal(failed[0].updatedAt, 100);
    assert.deepEqual(failed[0].payload, { id: 't1' });
    assert.equal(failed[1].attempts, 0);
    assert.equal(failed[1].nextAttemptAt, 0);
    assert.equal('lastError' in failed[1], false);
    // input untouched
    assert.equal(base[0].attempts, 0);
    assert.equal('lastError' in base[0], false);

    const again = markOfflineOpFailed(failed, 'task:t1', 'still offline', 13_000);
    assert.equal(again[0].attempts, 2);
    assert.equal(again[0].nextAttemptAt, 19_000);
    assert.equal(again[0].lastError, 'still offline');
  });

  test('markOfflineOpFailed caps backoff at max delay', () => {
    let q = [taskSave('t1', { id: 't1' }, 100)];
    let now = 50_000;
    let lastDelay = 0;
    for (let i = 1; i <= 9; i += 1) {
      const before = now;
      q = markOfflineOpFailed(q, 'task:t1', 'boom', before);
      const expectedDelay = offlineRetryDelayMs(i);
      assert.equal(q[0].attempts, i);
      assert.equal(q[0].nextAttemptAt, before + expectedDelay);
      assert.ok(expectedDelay <= OFFLINE_RETRY_MAX_MS);
      lastDelay = q[0].nextAttemptAt - before;
      now = q[0].nextAttemptAt;
    }
    assert.equal(q[0].attempts, 9);
    assert.equal(lastDelay, OFFLINE_RETRY_MAX_MS);
  });

  test('markOfflineOpFailed ignores unknown ids and keeps entries immutable', () => {
    const base = [taskSave('t1', { id: 't1' }, 100)];
    const failed = markOfflineOpFailed(base, 'task:missing', 'nope', 5000);
    assert.equal(failed.length, 1);
    assert.equal(failed[0].attempts, 0);
    assert.equal('lastError' in failed[0], false);
    assert.notEqual(failed[0], base[0]);
  });

  test('truncateOfflineError normalizes and bounds error text', () => {
    assert.equal(truncateOfflineError(new Error('  boom \n  now ')), 'boom now');
    assert.equal(truncateOfflineError('plain'), 'plain');
    assert.equal(truncateOfflineError({ message: 'obj message' }), 'obj message');
    assert.equal(truncateOfflineError({}), 'Unknown error');
    assert.equal(truncateOfflineError(null), 'Unknown error');
    assert.equal(truncateOfflineError(''), 'Unknown error');

    const long = 'x'.repeat(500);
    const truncated = truncateOfflineError(long);
    assert.equal(truncated.length, OFFLINE_ERROR_MAX_LENGTH);
    assert.ok(truncated.endsWith('…'));
  });

  test('resetOfflineBackoff clears attempts, nextAttemptAt and lastError', () => {
    const base = markOfflineOpFailed(
      [taskSave('t1', { id: 't1', v: 1 }, 100), taskDelete('t2', 120)],
      'task:t1',
      'boom',
      10_000,
    );
    const reset = resetOfflineBackoff(base);
    assert.equal(reset[0].attempts, 0);
    assert.equal(reset[0].nextAttemptAt, 0);
    assert.equal('lastError' in reset[0], false);
    assert.deepEqual(reset[0].payload, { id: 't1', v: 1 });
    assert.equal(reset[0].queuedAt, 100);
    assert.equal(reset[0].updatedAt, 100);
    assert.equal(reset[1].attempts, 0);
    assert.equal(base[0].attempts, 1);
    assert.equal(base[0].lastError, 'boom');
  });

  test('readyOfflineOps returns due entries in order including exact boundary', () => {
    const a = taskSave('t1', { id: 't1' }, 1);
    const b = { ...taskSave('t2', { id: 't2' }, 2), nextAttemptAt: 500 };
    const c = { ...taskSave('t3', { id: 't3' }, 3), nextAttemptAt: 1000 };
    const d = { ...taskSave('t4', { id: 't4' }, 4), nextAttemptAt: 1500 };
    const queue = [a, b, c, d];
    assert.deepEqual(readyOfflineOps(queue, 999).map((e) => e.entityId), ['t1', 't2']);
    assert.deepEqual(readyOfflineOps(queue, 1000).map((e) => e.entityId), ['t1', 't2', 't3']);
    assert.deepEqual(readyOfflineOps(queue, 1499).map((e) => e.entityId), ['t1', 't2', 't3']);
    assert.deepEqual(readyOfflineOps(queue, 1500).map((e) => e.entityId), ['t1', 't2', 't3', 't4']);
    assert.deepEqual(readyOfflineOps([], 1000), []);
  });
});

describe('offline queue — serialize and parse', () => {
  test('round-trips queue through versioned envelope', () => {
    const queue = [
      taskSave('t1', { id: 't1', title: 'A' }, 100),
      taskDelete('t2', 200),
      { ...createOfflineOp('fitness_save', 'e1', { id: 'e1', vol: 12 }, 300), attempts: 2, nextAttemptAt: 4000, lastError: 'net' },
      createOfflineOp('profile_save', 'u1', { theme: 'dark' }, 500),
    ];
    const raw = serializeOfflineQueue(queue);
    const envelope = JSON.parse(raw) as { version: number; entries: unknown[] };
    assert.equal(envelope.version, OFFLINE_QUEUE_VERSION);
    assert.equal(envelope.entries.length, 4);
    assert.deepEqual(parseOfflineQueue(raw), queue);
  });

  test('empty queue serializes and parses as empty array', () => {
    const raw = serializeOfflineQueue([]);
    assert.deepEqual(JSON.parse(raw), { version: OFFLINE_QUEUE_VERSION, entries: [] });
    assert.deepEqual(parseOfflineQueue(raw), []);
  });

  test('parseOfflineQueue rejects garbage, wrong version and empty input', () => {
    assert.deepEqual(parseOfflineQueue(null), []);
    assert.deepEqual(parseOfflineQueue(undefined), []);
    assert.deepEqual(parseOfflineQueue(''), []);
    assert.deepEqual(parseOfflineQueue('not json'), []);
    assert.deepEqual(parseOfflineQueue('42'), []);
    assert.deepEqual(parseOfflineQueue('null'), []);
    assert.deepEqual(parseOfflineQueue('{}'), []);
    assert.deepEqual(parseOfflineQueue('{"version":2,"entries":[]}'), []);
    assert.deepEqual(parseOfflineQueue('{"version":1,"entries":"bad"}'), []);
    assert.deepEqual(parseOfflineQueue('{"version":1}'), []);
  });

  test('accepts legacy raw array form', () => {
    const entry = taskSave('t1', { id: 't1' }, 100);
    assert.deepEqual(parseOfflineQueue(JSON.stringify([entry])), [entry]);
  });

  test('drops invalid entries and keeps valid ones', () => {
    const valid = taskSave('t1', { id: 't1' }, 100);
    const raw = JSON.stringify({
      version: OFFLINE_QUEUE_VERSION,
      entries: [
        valid,
        null,
        'string',
        [],
        {},
        { kind: 'bogus', entityId: 'x', payload: {} },
        { kind: 'task_save', entityId: '', payload: {} },
        { kind: 'task_save', entityId: '   ', payload: {} },
        { kind: 'task_save', entityId: 'no-payload' },
        { kind: 'task_save', entityId: 'null-payload', payload: null },
        { kind: 'task_save', entityId: 'array-payload', payload: [] },
        { kind: 'profile_save', entityId: 'string-payload', payload: 'nope' },
        { kind: 'task_delete', entityId: 't2', queuedAt: 200, updatedAt: 200, attempts: 0, nextAttemptAt: 0 },
      ],
    });
    const parsed = parseOfflineQueue(raw);
    assert.deepEqual(parsed.map((entry) => entry.id), ['task:t1', 'task:t2']);
  });

  test('canonicalizes ids, strips delete payloads, truncates lastError and normalizes numerics', () => {
    const raw = JSON.stringify({
      version: OFFLINE_QUEUE_VERSION,
      entries: [
        {
          id: 'wrong-id',
          kind: 'task_save',
          entityId: 't1',
          payload: { id: 't1' },
          queuedAt: 100,
          updatedAt: 150,
          attempts: 2.9,
          nextAttemptAt: -5,
          lastError: 'y'.repeat(400),
        },
        {
          kind: 'task_delete',
          entityId: 't2',
          payload: { shouldBeDropped: true },
          queuedAt: 200,
          updatedAt: 200,
          attempts: -3,
          nextAttemptAt: 0,
        },
        {
          kind: 'fitness_save',
          entityId: 'e1',
          payload: { id: 'e1' },
          queuedAt: 'not-a-number',
          updatedAt: null,
          attempts: 'bad',
          nextAttemptAt: 'bad',
        },
      ],
    });
    const parsed = parseOfflineQueue(raw);
    assert.equal(parsed.length, 3);

    assert.equal(parsed[0].id, 'task:t1');
    assert.equal(parsed[0].attempts, 2);
    assert.equal(parsed[0].nextAttemptAt, 0);
    assert.equal(parsed[0].lastError?.length, OFFLINE_ERROR_MAX_LENGTH);

    assert.equal(parsed[1].id, 'task:t2');
    assert.equal('payload' in parsed[1], false);
    assert.equal(parsed[1].attempts, 0);

    assert.equal(parsed[2].id, 'fitness:e1');
    assert.equal(parsed[2].queuedAt, 0);
    assert.equal(parsed[2].updatedAt, 0);
    assert.equal(parsed[2].attempts, 0);
    assert.equal(parsed[2].nextAttemptAt, 0);
  });

  test('deduplicates by canonical id keeping later value at first position', () => {
    const raw = JSON.stringify({
      version: OFFLINE_QUEUE_VERSION,
      entries: [
        taskSave('t1', { v: 1 }, 100),
        taskSave('t2', { v: 2 }, 110),
        taskSave('t1', { v: 3 }, 200),
      ],
    });
    const parsed = parseOfflineQueue(raw);
    assert.deepEqual(parsed.map((entry) => entry.id), ['task:t1', 'task:t2']);
    assert.deepEqual(parsed[0].payload, { v: 3 });
    assert.equal(parsed[0].queuedAt, 200);
  });

  test('caps parsed queue to last max entries', () => {
    const entries: OfflineQueueEntry[] = [];
    for (let i = 0; i < OFFLINE_QUEUE_MAX_ENTRIES + 10; i += 1) {
      entries.push(taskSave(`t${i}`, { i }, 1000 + i));
    }
    const parsed = parseOfflineQueue(JSON.stringify({ version: OFFLINE_QUEUE_VERSION, entries }));
    assert.equal(parsed.length, OFFLINE_QUEUE_MAX_ENTRIES);
    assert.equal(parsed[0].entityId, 't10');
    assert.equal(parsed[parsed.length - 1].entityId, `t${OFFLINE_QUEUE_MAX_ENTRIES + 9}`);
  });
});
