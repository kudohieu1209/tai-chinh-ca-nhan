const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = name => readFileSync(join(__dirname, '..', 'src', name + '.jsx'), 'utf8');
const source = [read('transactions'), read('app')].join('\n');

// The build combines classic scripts rather than modules. Exercise their actual
// helpers without loading the browser, Firebase or any production data.
function helpers(...names) {
  const functions = names.map(name => {
    const start = source.indexOf('function ' + name + '(');
    assert.notEqual(start, -1, 'missing ' + name);
    return source.slice(start, source.indexOf('\n}', start) + 2);
  });
  class LocalDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : ['2026-12-31T17:35:00Z']));
    }
  }
  return vm.runInNewContext(functions.join('\n') + '\n({' + names.join(',') + '})', {
    Date: LocalDate,
    CATEGORIES: { 'Ăn uống': {}, 'Khác': {} },
    useRef: current => ({ current }),
    useState: initial => [initial, () => {}],
  });
}

test('00:35 in Vietnam already belongs to Jan 1, including Today/Yesterday labels', () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Ho_Chi_Minh';
    const { localDateKey, txDayLabel } = helpers('localDateKey', 'txDayLabel');
    assert.equal(localDateKey(), '2027-01-01');
    assert.equal(txDayLabel('2027-01-01'), 'Hôm nay');
    assert.equal(txDayLabel('2026-12-31'), 'Hôm qua');
    for (const file of ['transactions', 'overview']) {
      assert.doesNotMatch(read(file), /toISOString\(\)\.(?:slice|split|substring)\(/);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('filtered template edits replace legacy expenses and preserve income in both directions', () => {
  const { quickTemplateRows, mergeTemplateRows } = helpers('quickTemplateRows', 'mergeTemplateRows');
  const expense = Object.freeze({ desc: '  Phở  ', amount: '35000', cat: 'Ăn uống' });
  const income = Object.freeze({ type: 'income', label: 'Lương', amount: 1500000 });
  const list = Object.freeze([expense, income]);
  const [row] = quickTemplateRows(list);
  assert.equal(row.type, 'expense');
  assert.equal(row.label, 'Phở');
  assert.equal(row.amount, 35000);
  assert.equal(row.cat, 'Ăn uống');
  const updated = mergeTemplateRows(list, [{ ...row, amount: 45000 }], 'expense');
  assert.equal(updated.length, 2);
  assert.equal(updated[0], income);
  assert.equal(updated[1].amount, 45000);
  const [pay, food] = quickTemplateRows(updated);
  assert.notEqual(pay.id, food.id);
  assert.equal(pay.desc, 'Lương');
  assert.equal(pay.cat, 'Thu nhập');
  const repeated = mergeTemplateRows(updated, [pay], 'income');
  assert.equal(repeated.length, 2);
  assert.equal(repeated[0], updated[1]);
  const cleared = mergeTemplateRows(repeated, [], 'expense');
  assert.equal(cleared.length, 1);
  assert.equal(cleared[0].type, 'income');
  assert.equal(mergeTemplateRows(cleared, [], null).length, 0);
});

test('missing or malformed template data cannot invent an amount or a category', () => {
  const { quickTemplateRows } = helpers('quickTemplateRows');
  assert.equal(quickTemplateRows(null).length, 0);
  const rows = quickTemplateRows([null, 'bad', { label: 'X', amount: -2, cat: 'toString' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 0);
  assert.equal(rows[0].cat, 'Khác');
});

test('submissions lock synchronously, require confirmation, and unlock on failure', async () => {
  const { useLedgerForm } = helpers('useLedgerForm');
  const { submit } = useLedgerForm();
  let finish;
  let calls = 0;
  const first = submit(() => {
    calls++;
    return new Promise(resolve => { finish = resolve; });
  });
  assert.equal(await submit(() => ++calls), false);
  assert.equal(calls, 1);
  finish(false);
  assert.equal(await first, false);
  assert.equal(await submit(null), false);
  assert.equal(await submit(() => undefined), false);
  assert.equal(await submit(() => false), false);
  assert.equal(await submit(async () => { throw new Error('offline'); }), false);
  assert.equal(await submit(async (id, draft) => id === 'a' && draft.amount === 10, 'a', { amount: 10 }), true);
});
