const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const src = readFileSync(join(__dirname, '..', 'src', 'app.jsx'), 'utf8');
const owner = { uid: 'alpha', email: 'owner@example.test', emailVerified: true };
const helpers = new Function('OWNER_EMAIL', 'firebase', 'migrateCats', [
  src.slice(src.indexOf('function normalizedEmail('), src.indexOf('function getFirebaseApp(')),
  src.slice(src.indexOf('// Ledger helpers:'), src.indexOf('// End ledger helpers.')),
  'return { blankData, initializeLedger, isLegacyBlank, importLegacyBlank };'
].join('\n'))(owner.email, { firestore: { FieldValue: { serverTimestamp: () => 42 } } },
  rows => ({ result: rows }));
const { blankData, initializeLedger, isLegacyBlank, importLegacyBlank } = helpers;

const oldBlank = () => ({ ...blankData(), migratedFrom: 'blank', createdAt: 1,
  ownerEmail: owner.email, ownerUid: owner.uid });
const original = { transactions: [{ id: 1, amount: 500 }], notes: 'synthetic note' };

// No Firebase connection: return independent snapshots and record all reads/writes.
function ledger(current, legacy = original) {
  const doc = 'fintrackUsers/' + owner.uid;
  const s = { doc, current, uid: owner.uid, writable: true, active: () => true, reads: [], writes: [] };
  s.db = {
    collection: name => ({ doc: id => name + '/' + id }),
    runTransaction: fn => fn({
      async get(ref) {
        s.reads.push(ref);
        const value = ref === doc ? s.current : legacy;
        return { exists: value != null, data: () => structuredClone(value) };
      },
      set(ref, row) {
        assert.equal(ref, doc);
        s.writes.push(row);
        s.current = row;
      },
      update(ref, patch) {
        assert.equal(ref, doc);
        s.writes.push(patch);
        s.current = { ...s.current, ...patch };
      }
    })
  };
  return s;
}

test('same UID verifies later: no placeholder, then exactly one legacy import', async () => {
  const s = ledger(), user = { ...owner, email: owner.email.toUpperCase(), emailVerified: false };
  await initializeLedger(s, user);
  assert.deepEqual(s.reads, []);
  assert.deepEqual(s.writes, []);
  user.emailVerified = true;
  await initializeLedger(s, user);
  await initializeLedger(s, user);
  assert.deepEqual(s.reads, [s.doc, 'fintrack/hiewu', s.doc]);
  assert.equal(s.writes.length, 1);
  assert.equal(s.current.migratedFrom, 'fintrack/hiewu');
  assert.deepEqual(s.current.transactions, original.transactions);
});

test('a verified lookup distinguishes missing legacy from unreadable data', async () => {
  const none = ledger(undefined, null);
  await initializeLedger(none, owner);
  assert.equal(none.current.migratedFrom, 'blank');
  assert.equal(isLegacyBlank(none.current, owner), false);
  const bad = ledger(undefined, { notes: [] });
  await assert.rejects(initializeLedger(bad, owner), /Invalid ledger/);
  assert.deepEqual(bad.writes, []);
});

test('existing blank bootstrap is never restored automatically; opt-in updates it exactly once', async () => {
  const s = ledger(oldBlank());
  await initializeLedger(s, owner);
  assert.deepEqual(s.reads, [s.doc]);
  assert.deepEqual(s.writes, []);
  assert.equal(await importLegacyBlank(s, owner), true);
  assert.equal(s.current.notes, original.notes);
  assert.equal(s.current.createdAt, 1);
  assert.equal(s.current.ownerUid, owner.uid);
  assert.equal(s.current.migratedFrom, 'fintrack/hiewu');
  await assert.rejects(importLegacyBlank(s, owner), /ledger-conflict/);
  assert.equal(s.writes.length, 1);
  assert.deepEqual(s.reads, [s.doc, s.doc, 'fintrack/hiewu', s.doc]);
});

test('manual import rejects another user, unverified owner or stale session before any read', async () => {
  for (const patch of [{ emailVerified: false }, { email: 'else@example.test' }, { uid: 'bravo' }]) {
    const s = ledger(oldBlank());
    await assert.rejects(importLegacyBlank(s, { ...owner, ...patch }), /ledger-conflict/);
    assert.deepEqual(s.reads, []);
  }
  const offline = ledger(oldBlank());
  offline.writable = false;
  await assert.rejects(importLegacyBlank(offline, owner), /ledger-conflict/);
  assert.deepEqual(offline.reads, []);
  const stale = ledger(oldBlank());
  stale.active = () => stale.reads.length < 2;
  await assert.rejects(importLegacyBlank(stale, owner), /ledger-conflict/);
  assert.deepEqual(stale.writes, []);
});

test('manual import rechecks every field, owner and marker, including on transaction retry', async () => {
  const changed = Object.keys(blankData()).map(key => ({ [key]: key === 'notes' ? 'draft' : [{ id: 1 }] }));
  for (const patch of [...changed, { ownerUid: 'bravo' }, { ownerEmail: 'else@example.test' },
    { migratedFrom: 'fintrack/hiewu' }, { extraField: 1 }, { notes: null }, { createdAt: null }]) {
    const s = ledger(oldBlank());
    assert.ok(isLegacyBlank(s.current, owner));
    const run = s.db.runTransaction;
    s.db.runTransaction = fn => {
      s.current = { ...s.current, ...patch }; // Someone else changed the live ledger.
      return run(fn);
    };
    await assert.rejects(importLegacyBlank(s, owner), /ledger-conflict/);
    assert.deepEqual(s.reads, [s.doc]);
    assert.deepEqual(s.writes, []);
  }
  for (const raw of [undefined, {}, blankData(), { transactions: [] }]) {
    const s = ledger(raw);
    await assert.rejects(importLegacyBlank(s, owner), /ledger-conflict/);
    assert.deepEqual(s.writes, []);
  }
});

test('an absent, empty or malformed legacy source leaves an existing UID ledger intact', async () => {
  for (const source of [null, {}, blankData()]) {
    const s = ledger(oldBlank(), source);
    assert.equal(await importLegacyBlank(s, owner), false);
    assert.deepEqual(s.writes, []);
  }
  const bad = ledger(oldBlank(), { transactions: 3 });
  await assert.rejects(importLegacyBlank(bad, owner), /Invalid ledger/);
  assert.deepEqual(bad.writes, []);
});
