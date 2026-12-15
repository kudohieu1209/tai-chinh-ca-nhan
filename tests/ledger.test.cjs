const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Compile the shipped pure helpers and action callbacks, not the JSX bootstrap.
// No SDK, network, secrets, or external dependencies are needed.
const source = readFileSync(join(__dirname, '..', 'src', 'app.jsx'), 'utf8');
function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'Missing helper section: ' + start);
  return source.slice(a, b);
}
const compile = new Function('localStorage', 'firebase', 'isOwnerUser', 'localDataKey', 'migrateCats', `
  "use strict";
  ${section('// Ledger helpers:', '// End ledger helpers.')}
  function actions({ transactions: allTransactions, debts }, commitLedger, setWriteError) {
    const useCallback = f => f;
    ${section('// ── Transaction CRUD', '// ── Budget CRUD')}
    return { settleDebt, reopenDebt, updateDebt, deleteDebt, deleteTransaction, updateTransaction };
  }
  return { actions, blankData, normalizeLedger, readLocalData, saveLocalData,
    ledgerPatch, writeLedger, initializeLedger, isDebtSettlementTransactionForDebt,
    debtSettlementTransaction };
`);
function makeLedger() {
  const store = new Map();
  const storage = { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) };
  const firebase = { firestore: { FieldValue: { serverTimestamp: () => 'generated' } } };
  const helpers = compile(storage, firebase, user => user.owner, user => 'cache:' + user.uid,
    rows => ({ result: rows }));
  return { ...helpers, store };
}

// Only synthetic values are passed to this in-memory transaction stub.
function session(remote, legacy = undefined) {
  const doc = { id: 'u1' }, writes = [], reads = [];
  const testSession = { doc, writes, reads, writable: true, active: () => true };
  testSession.db = {
    collection: name => ({ doc: id => ({ id, name }) }),
    runTransaction: run => run({
      get: async ref => {
        reads.push(ref.id);
        const data = ref === doc ? remote : legacy;
        return { exists: data !== undefined, data: () => data };
      },
      update: (ref, data) => { assert.equal(ref, doc); writes.push(data); },
      set: (ref, data) => { assert.equal(ref, doc); writes.push(data); },
    }),
  };
  return testSession;
}
const a = { id: 30, type: 'expense', amount: 100, desc: 'synthetic A' };
const b = { id: 31, type: 'income', amount: 200, desc: 'synthetic B' };

test('empty is valid: no older snapshot, global cache, owner goals or sample entries', () => {
  const ledger = makeLedger(), user = { uid: 'u1', owner: true, emailVerified: true };
  ledger.store.set('fintrack-local-backup-snapshot:u1', JSON.stringify({ transactions: [a] }));
  ledger.store.set('fintrack-local-data-v1', JSON.stringify({ transactions: [a] }));
  ledger.saveLocalData({ transactions: [a] }, user);
  ledger.saveLocalData({ transactions: [] }, user);
  assert.deepEqual(ledger.readLocalData(user), ledger.blankData());
  assert.equal(ledger.readLocalData({ uid: 'u2' }), null);
  assert.deepEqual(ledger.normalizeLedger({ transactions: [] }), ledger.blankData());
});

test('existing empty document wins over legacy and stale data, even during first-login retry', async () => {
  const ledger = makeLedger(), user = { uid: 'u1', owner: true, emailVerified: true };
  const s = session({ transactions: [] }, { transactions: [a] });
  await ledger.initializeLedger(s, user);
  assert.deepEqual(s.reads, ['u1']);
  assert.deepEqual(s.writes, []);
});

test('only a missing document can initialize, and only a verified owner reads legacy', async () => {
  const ledger = makeLedger();
  for (const [owner, emailVerified] of [[false, false], [false, true], [true, false], [true, true]]) {
    const migrate = owner && emailVerified;
    const s = session(undefined, { transactions: [a] });
    await ledger.initializeLedger(s, { uid: 'u1', owner, emailVerified });
    if (owner && !emailVerified) {
      assert.deepEqual(s.reads, []);
      assert.deepEqual(s.writes, []);
      continue;
    }
    assert.equal(s.writes.length, 1);
    assert.equal(s.reads.length, migrate ? 2 : 1);
    assert.deepEqual(s.writes[0].transactions, migrate ? [a] : []);
    assert.equal(s.writes[0].ownerUid, 'u1');
  }
});

test('stale tab adding a row preserves another edit, deletion, insertion and untouched fields', async () => {
  const ledger = makeLedger();
  const before = ledger.normalizeLedger({ transactions: [a, b] });
  const edited = { ...b, amount: 550 }, remoteOnly = { id: 32 }, added = { id: 33 };
  const s = session({ transactions: [remoteOnly, edited], notes: 'elsewhere', debts: [{ id: 88 }] });
  await ledger.writeLedger(s, before, { transactions: [added, a, b] });
  assert.deepEqual(s.writes, [{ transactions: [added, remoteOnly, edited] }]);
});

test('same row edited, deleted or ID-colliding: conflict instead of overwrite', async () => {
  const ledger = makeLedger();
  const before = ledger.normalizeLedger({ transactions: [a] });
  for (const transactions of [[], [{ ...a, amount: 42 }], [a, { ...a, id: '30' }]]) {
    const s = session({ transactions });
    await assert.rejects(ledger.writeLedger(s, before, { transactions: [{ ...a, amount: 501 }] }), /ledger-conflict/);
    assert.deepEqual(s.writes, []);
  }
});

test('same-field drafts reject remote changes even when React has received a later snapshot', async () => {
  const ledger = makeLedger(), remote = ledger.normalizeLedger({ notes: 'changed remotely' });
  const s = session(remote);
  await assert.rejects(ledger.writeLedger(s, remote, { notes: 'draft' }, { notes: 'original' }), /ledger-conflict/);
  assert.deepEqual(s.writes, []);
  await ledger.writeLedger(s, remote, { notes: 'new draft' }, { notes: remote.notes });
  assert.deepEqual(s.writes, [{ notes: 'new draft' }]);
});

test('stale category edits do not detach newly arrived transactions or write stale budgets', () => {
  const ledger = makeLedger(), initial = ledger.blankData();
  const remote = { ...initial, transactions: [a] };
  assert.throws(() => ledger.ledgerPatch(initial, { categories: [{ name: 'new' }] }, remote), /ledger-conflict/);
  const otherBudget = { cat: 'other', cap: 20 }, budget = { cat: 'food', cap: 10 };
  assert.deepEqual(ledger.ledgerPatch(initial, { budgets: [budget] }, { ...initial, budgets: [otherBudget] }),
    { budgets: [budget, otherBudget] });
});

test('sign-out during async reads invalidates initialization and transaction writes', async () => {
  const ledger = makeLedger(), user = { uid: 'u1', owner: true, emailVerified: true };
  const swap = session(undefined, { transactions: [a] });
  let uid = user.uid;
  swap.active = () => uid === user.uid;
  const pending = ledger.initializeLedger(swap, user);
  uid = 'u2';
  await pending;
  assert.deepEqual(swap.writes, []);
  const existing = session({});
  uid = user.uid;
  existing.active = () => uid === user.uid;
  const update = ledger.writeLedger(existing, ledger.blankData(), { transactions: [a] });
  uid = null;
  await assert.rejects(update, /ledger-conflict/);
  assert.deepEqual(existing.writes, []);
});

test('offline or missing remote document never accepts a replacement edit', async () => {
  const ledger = makeLedger(), offline = session({}), missing = session(undefined);
  offline.writable = false;
  for (const s of [offline, missing]) {
    await assert.rejects(ledger.writeLedger(s, ledger.blankData(), { transactions: [a] }), /ledger-conflict/);
    assert.deepEqual(s.writes, []);
  }
  assert.equal(offline.reads.length, 0);
});

test('explicit debt ID takes precedence over legacy ID; unlinked lookalikes are preserved', () => {
  const ledger = makeLedger(), debt = { id: 30, name: 'Demo', amount: 100, type: 'owe' };
  const receipt = ledger.debtSettlementTransaction(debt);
  const match = t => ledger.isDebtSettlementTransactionForDebt(t, debt);
  assert.equal(match({ ...receipt, debtId: '30' }), true);
  assert.equal(match({ ...receipt, debtId: '31' }), false);
  assert.equal(match({ ...receipt, id: 'settle-backfill-30', debtId: null }), true);
  assert.equal(match({ ...receipt, id: 'free-standing', debtId: null }), false);
});

test('same-name same-amount debts settle independently; reopening or deleting one preserves the other', async () => {
  const ledger = makeLedger();
  const first = { id: 1, type: 'owe', name: 'Demo', amount: 100, settled: true };
  const second = { ...first, id: 2, settled: false };
  const receipt = ledger.debtSettlementTransaction(first);
  const plain = { ...receipt, id: 123, debtId: null };
  let current = ledger.normalizeLedger({ transactions: [receipt, plain], debts: [first, second] });
  const commit = async changes => {
    const s = session(current);
    await ledger.writeLedger(s, current, changes);
    assert.equal(s.writes.length, 1);
    assert.deepEqual(Object.keys(s.writes[0]).sort(), ['debts','transactions']);
    current = { ...current, ...s.writes[0] };
  };
  const actions = () => ledger.actions(current, commit, assert.fail);
  await actions().settleDebt(2);
  assert.equal(current.transactions.length, 3);
  assert.equal(actions().settleDebt(2), false);
  await actions().reopenDebt(2);
  assert.deepEqual(current.transactions, [receipt, plain]);
  await actions().settleDebt(2);
  await actions().deleteDebt(2);
  assert.deepEqual(current.transactions, [receipt, plain]);
  assert.deepEqual(current.debts, [first]);
});

test('linked posting cannot be edited or removed independently of the debt', () => {
  const ledger = makeLedger(), debt = { id: 4, type: 'lend', settled: true, amount: 10 };
  const posting = ledger.debtSettlementTransaction(debt), errors = [];
  const actions = ledger.actions({ debts: [debt], transactions: [posting] }, assert.fail, e => errors.push(e));
  assert.equal(actions.deleteTransaction(posting.id), false);
  assert.equal(actions.updateTransaction(posting.id, { amount: 999 }), false);
  assert.deepEqual(errors, ['debt', 'debt']);
});
