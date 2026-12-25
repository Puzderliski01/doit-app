import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  createBackupFilename,
  exportBackupPayload,
  restoreBackupPayload,
  validateBackupPayload,
} from '../src/core/backup.ts';
import {
  KEY_PREFIX,
  STORAGE_KEYS,
  migrateSchema,
  getSchemaVersion,
  listKeys,
  readJSON,
  userKey,
  writeJSON,
} from '../src/core/storage.ts';
import { useMemoryLocalStorage } from './helpers/memory-storage.ts';

function payload(over: Record<string, unknown> = {}) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: '3.0.0',
    exportedAt: new Date().toISOString(),
    entries: {
      [STORAGE_KEYS.TASKS]: JSON.stringify([{ id: 't1', title: 'Zadatak' }]),
      [STORAGE_KEYS.CATEGORIES]: JSON.stringify([{ id: 'c1', name: 'Work' }]),
    },
    ...over,
  };
}

describe('core/backup — validacija', () => {
  test('prihvata validan payload', () => {
    const result = validateBackupPayload(payload());
    assert.equal(result.valid, true);
    assert.deepEqual(result.errors, []);
    assert.equal(result.summary.totalKeys, 2);
    assert.ok(result.summary.bytes > 0);
  });

  test('odbija ne-object i pogrešan format', () => {
    assert.equal(validateBackupPayload(null).valid, false);
    assert.equal(validateBackupPayload('string').valid, false);
    assert.equal(validateBackupPayload([]).valid, false);

    const bad = validateBackupPayload(payload({ format: 'nesto' }));
    assert.equal(bad.valid, false);
    assert.match(bad.errors.join(' '), /Nepodržan format/);
  });

  test('odbija payload bez entries mape ili sa ne-string vrednostima', () => {
    assert.equal(validateBackupPayload(payload({ entries: null })).valid, false);
    assert.equal(validateBackupPayload(payload({ entries: { [STORAGE_KEYS.TASKS]: 42 } })).valid, false);
  });

  test('odbija ključeve koji nisu DoIT i zaštićene ključeve', () => {
    const foreign = validateBackupPayload(
      payload({ entries: { 'other-app-data': '{}', [STORAGE_KEYS.TASKS]: '[]' } })
    );
    assert.equal(foreign.valid, false);
    assert.match(foreign.errors.join(' '), /nije DoIT ključ/);

    const protectedKey = validateBackupPayload(
      payload({ entries: { 'firebase:authUser': '{}', [STORAGE_KEYS.TASKS]: '[]' } })
    );
    assert.equal(protectedKey.valid, false);
    assert.match(protectedKey.errors.join(' '), /zaštićen/);
  });
});

describe('core/backup — export/import', () => {
  test('export uzima samo doit* ključeve i preskače zaštićene', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      storage.seed({
        [STORAGE_KEYS.TASKS]: '[{"id":"t1"}]',
        [STORAGE_KEYS.STUDY]: '{"version":1}',
        'firebase:authUser': '{"uid":"1"}',
        'nepovezano': '{"x":1}',
      });

      const backup = exportBackupPayload('3.0.0');
      assert.equal(backup.format, BACKUP_FORMAT);
      assert.equal(backup.appVersion, '3.0.0');
      assert.deepEqual(Object.keys(backup.entries).sort(), [STORAGE_KEYS.STUDY, STORAGE_KEYS.TASKS]);
      assert.equal(backup.entries['firebase:authUser'], undefined);
    } finally {
      restore();
    }
  });

  test('restore u replace modu briše stare ključeve i upisuje nove', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      storage.seed({
        [STORAGE_KEYS.TASKS]: '[{"id":"stari"}]',
        [STORAGE_KEYS.CATEGORIES]: '[{"id":"staro"}]',
        [STORAGE_KEYS.THEME]: 'light',
        'firebase:authUser': '{"uid":"1"}',
      });

      const result = restoreBackupPayload(payload(), { mode: 'replace' });
      assert.equal(result.restored, 2);

      assert.deepEqual(readJSON(STORAGE_KEYS.TASKS), [{ id: 't1', title: 'Zadatak' }]);
      // theme nije u backupu → obrisan u replace modu
      assert.equal(storage.getItem(STORAGE_KEYS.THEME), null);
      // zaštićen ključ ostaje nedirnuto
      assert.equal(storage.getItem('firebase:authUser'), '{"uid":"1"}');
    } finally {
      restore();
    }
  });

  test('restore u merge modu čuva ono što nije u fajlu', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      storage.seed({ [STORAGE_KEYS.THEME]: 'light', [STORAGE_KEYS.TASKS]: '[]' });
      const result = restoreBackupPayload(payload(), { mode: 'merge' });
      assert.equal(result.restored, 2);
      assert.equal(storage.getItem(STORAGE_KEYS.THEME), 'light');
    } finally {
      restore();
    }
  });

  test('restore baca iznimku na nevalidan payload (ništa se ne menja)', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      storage.seed({ [STORAGE_KEYS.TASKS]: '[{"id":"original"}]' });
      assert.throws(() => restoreBackupPayload(payload({ format: 'krivi' })), /Nepodržan format/);
      assert.deepEqual(readJSON(STORAGE_KEYS.TASKS), [{ id: 'original' }]);
    } finally {
      restore();
    }
  });

  test('createBackupFilename formatiše ime fajla', () => {
    const date = new Date(2026, 11, 22, 14, 5, 9);
    assert.equal(createBackupFilename(date), 'doit-backup-2026-12-22.json');
    assert.equal(createBackupFilename(date, { includeTime: true }), 'doit-backup-2026-12-22-140509.json');
  });
});

describe('core/storage — ključevi i migracije', () => {
  test('writeJSON/readJSON radi roundtrip i trpi pokvaren JSON', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      assert.equal(writeJSON('doit_test', { a: 1 }), true);
      assert.deepEqual(readJSON('doit_test'), { a: 1 });
      storage.setItem('doit_test', '{polovina');
      assert.equal(readJSON('doit_test'), null);
    } finally {
      restore();
    }
  });

  test('listKeys hvata samo doit prefiks', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      storage.seed({ doit_a: '1', doit_b: '2', other: '3' });
      assert.deepEqual(listKeys(KEY_PREFIX).sort(), ['doit_a', 'doit_b']);
    } finally {
      restore();
    }
  });

  test('migrateSchema postavlja trenutnu verziju i ne radi duplo', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      assert.equal(getSchemaVersion(), 0);
      assert.equal(migrateSchema(), 1);
      assert.equal(getSchemaVersion(), 1);
      assert.equal(migrateSchema(), 1); // idempotentno
    } finally {
      restore();
    }
  });

  test('userKey dodaje sufiks samo za prijavljenog', () => {
    assert.equal(userKey('doit_study_v1', 'u1'), 'doit_study_v1_u1');
    assert.equal(userKey('doit_study_v1', null), 'doit_study_v1');
    assert.equal(userKey('doit_study_v1', undefined), 'doit_study_v1');
  });
});