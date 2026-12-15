const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const read = p => readFileSync(require('node:path').resolve(__dirname, '..', p), 'utf8');

test('admin UI has no collection query or instructions to grant broad financial reads', () => {
  const ui=read('src/settings.jsx');
  assert.doesNotMatch(ui,/fintrackUsers|\.firestore\(|\.collection\(/);
  assert.match(ui,/node users\.mjs list/);
});

test('rules source protects the ledger by UID and scopes legacy import to one verified account', () => {
  assert.equal(JSON.parse(read('firebase.json')).firestore.rules,'firestore.rules');
  const rules=read('firestore.rules');
  const ledger=rules.match(/match \/fintrackUsers\/\{uid\} \{([^}]+)\}/)?.[1];
  assert.ok(ledger);
  assert.match(ledger,/allow read, write: if request.auth != null && request.auth.uid == uid;/);
  assert.doesNotMatch(ledger,/role|email/);
  assert.match(rules,/match \/fintrack\/hiewu \{[\s\S]+allow get:[\s\S]+email_verified == true/);
});

test('account-listing CLI does not load finance documents', () => {
  const s=read('admin/users.mjs');
  for (const name of ['cmdList','cmdGet']) {
    const body=s.split('async function '+name+'(')[1].split('\n}')[0];
    assert.doesNotMatch(body,/getFirestore|collection|summarize/);
  }
});
