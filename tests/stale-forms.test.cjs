const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Exercise the same action -> commitLedger -> runTransaction path as the UI.
// All records and snapshots below are synthetic, and no SDK is loaded.
const src = readFileSync(join(__dirname, '..', 'src', 'app.jsx'), 'utf8');
function section(first, last) {
  const start = src.indexOf(first), end = src.indexOf(last, start);
  assert.ok(start >= 0 && end > start, 'Missing ' + first);
  return src.slice(start, end);
}
const open = new Function('ledger', 'session', 'setWriteError', `
  "use strict";
  const {transactions: allTransactions, debts, budgets, goals} = ledger;
  const DEFAULT_CATEGORIES = {Cafe: {name: 'Cafe'}};
  const migrateCats = result => ({result});
  const useCallback = fn => fn;
  const authUser = {uid: session.uid}, dataSource = 'remote';
  ${section('// Ledger helpers:', '// End ledger helpers.')}
  ${section('  const commitLedger = useCallback', '  const noteProps =')}
  ${section('  const saveQuickTemplates = useCallback', '  // Filter transactions')}
  return {updateTransaction, deleteTransaction, updateDebt, deleteDebt, settleDebt, reopenDebt,
          saveBudget, deleteBudget, saveGoal, deleteGoal, saveCategories, saveQuickTemplates};
`);

const tx = {id: 1, type: 'expense', cat: 'Cafe', amount: 15000, desc: 'Tea'};
const debt = {id: 2, type: 'owe', name: 'Friend', amount: 25000, settled: false};
const budget = {cat: 'Cafe', cap: 90000, currency: 'VND'};
const goal = {id: 3, name: 'Trip', target: 2000000};
const categories = [{name: 'Cafe'}, {name: 'Khác'}];
const quickTemplates = [
  {id: 11, cat: 'Cafe', label: 'Coffee'},
  {id: 12, type: 'expense', cat: 'Cafe', label: 'Tea'},
  {id: 13, type: 'income', cat: 'Thu nhập', label: 'Salary'},
];
const base = {transactions: [tx], debts: [debt], budgets: [budget], goals: [goal],
  categories, quickTemplates, notes: ''};

function scenario(snapshot = base, attempts = [snapshot]) {
  const commits = [], errors = [];
  const session = {uid: 'fixture', active: () => true, writable: true, doc: {}, db: {
    async runTransaction(run) {
      let patch;
      // Earlier attempts are discarded, just as they are on a Firestore retry.
      for (const remote of attempts) {
        patch = undefined;
        await run({
          get: async () => ({exists: true, data: () => structuredClone(remote)}),
          update: (_, values) => { patch = values; },
        });
      }
      if (patch) commits.push(patch);
    },
  }};
  return {commits, errors, ...open(snapshot, session, e => errors.push(e))};
}

async function conflict(context, result) {
  assert.equal(await result, false);
  assert.equal(context.errors.at(-1), 'conflict');
  assert.deepEqual(context.commits, []);
}

test('a newer listener snapshot cannot become the baseline for an old edit or delete', async () => {
  const newer = {...base, transactions: [{...tx, amount: 32000}], debts: [{...debt, amount: 51000}],
    budgets: [{...budget, cap: 180000}], goals: [{...goal, target: 3100000}]};
  const c = scenario(newer);
  await conflict(c, c.updateTransaction(tx.id, {desc: 'change'}, tx));
  // Even a no-op against the latest snapshot must report a conflict.
  await conflict(c, c.updateTransaction(tx.id, {amount: 32000}, tx));
  await conflict(c, c.deleteTransaction(tx.id, tx));
  await conflict(c, c.updateDebt(debt.id, {name: 'Colleague'}, debt));
  await conflict(c, c.deleteDebt(debt.id, debt));
  await conflict(c, c.settleDebt(debt.id, debt));
  await conflict(c, c.saveBudget(budget.cat, 300000, budget));
  await conflict(c, c.saveBudget(budget.cat, 300000, null));
  await conflict(c, c.deleteBudget(budget.cat, budget));
  await conflict(c, c.saveGoal({...goal, name: 'Trip B'}, goal));
  await conflict(c, c.deleteGoal(goal.id, goal));
  const settled = {...debt, settled: true};
  const s = scenario({...base, debts: [{...settled, amount: 30000}]});
  await conflict(s, s.reopenDebt(debt.id, settled));
});

test('deleted rows cannot be recreated by a still-open form', async () => {
  const c = scenario({...base, transactions: [], debts: [], budgets: [], goals: []});
  await conflict(c, c.updateTransaction(tx.id, {desc: 'Edit'}, tx));
  await conflict(c, c.updateDebt(debt.id, {name: 'Edit'}, debt));
  await conflict(c, c.saveBudget(budget.cat, 32000, budget));
  await conflict(c, c.saveGoal({...goal, target: 1}, goal));
});

test('retry rechecks the original row; edits on other rows survive', async () => {
  const changed = {...base, transactions: [{...tx, amount: 80000}]};
  const c = scenario(base, [base, changed]);
  await conflict(c, c.updateTransaction(tx.id, {desc: 'Edit'}, tx));
  const extra = {...tx, id: 4, amount: 20000};
  const other = scenario(base, [base, {...base, transactions: [extra, tx], notes: 'new'}]);
  assert.equal(await other.updateTransaction(tx.id, {desc: 'Edit'}, tx), true);
  assert.deepEqual(other.commits, [{transactions: [extra, {...tx, desc: 'Edit'}]}]);
});

test('an arriving category with a payment and cap survives a stale category or template save', async () => {
  const newer = {...base, categories: [...categories, {name: 'Books'}],
    transactions: [tx, {...tx, id: 5, cat: 'Books'}],
    budgets: [budget, {cat: 'Books', cap: 100000}]};
  const c = scenario(newer);
  await conflict(c, c.saveCategories(categories, {}, [], categories, quickTemplates));
  await conflict(c, c.saveQuickTemplates([], quickTemplates, categories));
  const templatesChanged = scenario({...base, quickTemplates: [...quickTemplates, {id: 16, cat: 'Cafe'}]});
  await conflict(templatesChanged, templatesChanged.saveQuickTemplates([], quickTemplates, categories));
  await conflict(templatesChanged, templatesChanged.saveCategories([{name: 'Khác'}], {}, ['Cafe'], categories, quickTemplates));
});

test('only explicit rename/removal targets migrate, including legacy expense templates', async () => {
  for (const remove of [false, true]) {
    const c = scenario();
    const cat = remove ? 'Khác' : 'Dining';
    const next = remove ? [{name: 'Khác'}] : [{name: cat}, {name: 'Khác'}];
    assert.equal(await c.saveCategories(next, remove ? {} : {Cafe: cat},
      remove ? ['Cafe'] : [], categories, quickTemplates), true);
    assert.deepEqual(c.commits, [{categories: next, transactions: [{...tx, cat}],
      budgets: remove ? [] : [{...budget, cat}],
      quickTemplates: [{...quickTemplates[0], cat}, {...quickTemplates[1], cat}, quickTemplates[2]]}]);
  }
});

test('an ambiguous rename must not silently drop an existing budget', async () => {
  const c = scenario({...base, budgets: [budget, {cat: 'Dining', cap: 120000}]});
  await conflict(c, c.saveCategories([{name: 'Dining'}, {name: 'Khác'}],
    {Cafe: 'Dining'}, [], categories, quickTemplates));
});
