const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require('node:path').resolve(__dirname,'../src/note-draft.jsx'),'utf8');

function harness() {
  const storage = new Map(), states = [], refs = [], timers = new Map();
  const effects = [];
  let stateIndex, refIndex, effectIndex, id = 0;
  const hook = vm.runInNewContext(source + '\nuseNoteDraft', {
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k,v) => storage.set(k,v),
      removeItem: k => storage.delete(k)
    },
    useRef(init) { const i=refIndex++; return refs[i] ?? (refs[i]={current:init}); },
    useState(init) { const i=stateIndex++; if(!(i in states)) states[i]=init; return [states[i], v=>{ states[i]=v; }]; },
    useEffect(fn, deps) {
      const i = effectIndex++, prev = effects[i];
      if (!prev || deps.some((v, n) => !Object.is(prev.deps[n], v))) {
        prev?.cleanup?.();
        effects[i] = { deps, cleanup: fn() };
      }
    },
    setTimeout: fn => { timers.set(++id,fn);return id; },
    clearTimeout: id => timers.delete(id)
  });
  return {
    render(props) {stateIndex=0;refIndex=0;effectIndex=0;return hook(props);},
    async run() {const jobs=[...timers.values()];timers.clear();for(const job of jobs)await job();},
    draft(uid) {return JSON.parse(storage.get('fintrack-note-draft:'+uid) ?? 'null');}
  };
}
test('notes are in an account-scoped draft before the timer, even when changing routes',async ()=>{
  const h=harness();const updates=[];
  const a={uid:'a',loaded:true,source:'remote',notes:'old',commit:async(fields, options)=>{updates.push([fields.notes,options.expected.notes]);return true;}};
  h.render(a).onSaveNotes('new');
  assert.deepEqual(h.draft('a'),{value:'new',base:'old'});
  assert.equal(h.render(a).notes,'new');
  await h.run();
  assert.deepEqual(updates,[['new','old']]);
  assert.equal(h.draft('a'),null);
});
test('changing accounts cancels old note timer without discarding its local draft',async ()=>{
  const h=harness();const updates=[];
  const a={uid:'a',loaded:true,source:'remote',notes:'base',commit:async fields=>{updates.push(fields.notes);return true;}};
  h.render(a).onSaveNotes('local A');
  h.render({...a,uid:'b',notes:'B'});
  await h.run();
  assert.equal(h.draft('b'),null);
  assert.equal(h.draft('a').value,'local A');
  assert.deepEqual(updates,[]);
});
test('a draft does not replace newer server notes and remains recoverable',async ()=>{
  const h=harness();let writes=0;
  const p={uid:'a',loaded:true,source:'remote',notes:'base',commit:async()=>{writes++;return true;}};
  h.render(p).onSaveNotes('my note');
  h.render({...p,notes:'other device'});
  await h.run();
  assert.equal(writes,0);
  assert.equal(h.render({...p,notes:'other device'}).notesStatus,'conflict');
  assert.equal(h.draft('a').value,'my note');
});

test('startup before Firebase auth resolves has no editable draft',()=>{
  const h=harness();
  const ui=h.render({uid:undefined,loaded:false,source:'local',notes:'',commit:async()=>false});
  assert.equal(ui.notes,'');
  assert.equal(ui.notesReadOnly,true);
  assert.equal(ui.onSaveNotes('unsaved'),false);
});

test('Overview editor uses its opening baseline, not the server value at Save', async () => {
  const h = harness(), writes = [];
  const original = { uid: 'a', loaded: true, source: 'remote', notes: 'start',
    commit: async fields => { writes.push(fields); return true; } };
  const opening = h.render(original).noteSync.base;
  const newer = { ...original, notes: 'phone' };
  assert.equal(await h.render(newer).onSaveNotes('laptop', { base: opening, immediate: true }), false);
  await h.run();
  const ui = h.render(newer);
  assert.equal(ui.notes, 'laptop');
  assert.equal(ui.noteSync.canonical, 'phone');
  assert.equal(ui.noteSync.conflict, true);
  assert.deepEqual(h.draft('a'), { value: 'laptop', base: 'start' });
  assert.equal(await ui.onRetryNotes(), false);
  assert.deepEqual(writes, []);
});

test('use-server clears only this account draft and never writes the server', async () => {
  const h = harness();
  const a = { uid: 'a', loaded: true, source: 'remote', notes: 'start', commit: assert.fail };
  h.render({ ...a, uid: 'b' }).onSaveNotes('user b');
  h.render(a).onSaveNotes('local');
  const remote = { ...a, notes: 'server' };
  assert.equal(h.render(remote).noteSync.choose('server'), true);
  await h.run();
  assert.equal(h.render(remote).notes, 'server');
  assert.equal(h.draft('a'), null);
  assert.deepEqual(h.draft('b'), { value: 'user b', base: 'start' });
});

test('reviewed server version is the CAS precondition; another change retains the local draft', async () => {
  const h = harness(), writes = [];
  let actual = 'newer than reviewed';
  const a = { uid: 'a', loaded: true, source: 'remote', notes: 'base',
    commit: async (data, { expected }) => {
      writes.push([data.notes, expected.notes]);
      if (actual !== expected.notes) return false;
      actual = data.notes;
      return true;
    } };
  h.render(a).onSaveNotes('mine');
  const reviewed = h.render({ ...a, notes: 'reviewed' });
  assert.equal(await reviewed.noteSync.choose('mine', reviewed.notes), false);
  assert.deepEqual(h.draft('a'), { value: 'mine', base: 'reviewed' });
  assert.equal(actual, 'newer than reviewed');
  const fresh = h.render({ ...a, notes: actual });
  assert.equal(fresh.noteSync.conflict, true);
  assert.equal(await reviewed.noteSync.choose('mine', reviewed.notes), false);
  assert.equal(await reviewed.noteSync.choose('server'), false);
  assert.equal(await fresh.noteSync.choose('mine', fresh.notes), true);
  assert.deepEqual(writes, [['mine', 'reviewed'], ['mine', 'newer than reviewed']]);
  assert.equal(h.draft('a'), null);
  assert.equal(actual, 'mine');
});

test('offline drafts remain account-bound without claiming a server save', async () => {
  const h = harness();
  const p = { uid: 'a', loaded: true, source: 'local', notes: '', commit: assert.fail };
  h.render(p).onSaveNotes('offline');
  const ui = h.render(p);
  assert.equal(ui.notesStatus, 'local');
  assert.equal(ui.onRetryNotes, null);
  assert.equal(ui.noteSync.choose('server'), false);
  assert.equal(ui.noteSync.choose('mine', ui.notes), false);
  await h.run();
  assert.deepEqual(h.draft('a'), { value: 'offline', base: '' });
  const online = h.render({ ...p, source: 'remote', notes: 'another device' });
  assert.equal(online.noteSync.conflict, true);
  assert.equal(online.notes, 'offline');
});

test('a late save result cannot discard a newer draft after sign-out and sign-in', async () => {
  const h = harness();
  let finish;
  const p = { uid: 'a', loaded: true, source: 'remote', notes: 'old',
    commit: () => new Promise(resolve => { finish = resolve; }) };
  const pending = h.render(p).onSaveNotes('first', { immediate: true });
  h.render({ ...p, uid: undefined, loaded: false });
  h.render(p).onSaveNotes('second', { hold: true });
  finish(true);
  assert.equal(await pending, false);
  assert.deepEqual(h.draft('a'), { value: 'second', base: 'old' });
});

for (const second of ['second', 'original']) {
  test('delayed snapshot resumes a queued edit without dropping ' + second, async () => {
    const h = harness(), writes = [];
    let finishFirst;
    const p = { uid: 'a', loaded: true, source: 'remote', notes: 'original',
      commit(data, { expected }) {
        writes.push([data.notes, expected.notes]);
        return writes.length === 1 ? new Promise(resolve => { finishFirst = resolve; }) : true;
      } };
    const pending = h.render(p).onSaveNotes('first', { immediate: true });
    h.render(p).onSaveNotes(second);
    finishFirst(true);
    await pending;
    // Let all debounce work expire while the listener still has "original".
    await h.run();
    const waiting = h.render(p);
    assert.equal(waiting.noteSync.conflict, false);
    assert.equal(waiting.notes, second);
    assert.deepEqual(h.draft('a'), { value: second, base: 'first' });
    assert.deepEqual(writes, [['first', 'original']]);
    h.render({ ...p, notes: 'first' });
    await h.run();
    assert.deepEqual(writes, [['first', 'original'], [second, 'first']]);
    assert.equal(h.draft('a'), null);
  });
}

test('a different snapshot while waiting requires review instead of automatic overwrite', async () => {
  const h = harness(), writes = [];
  const p = { uid: 'a', loaded: true, source: 'remote', notes: 'base',
    commit: async data => { writes.push(data.notes); return true; } };
  const pending = h.render(p).onSaveNotes('first', { immediate: true });
  h.render(p).onSaveNotes('second');
  await pending;
  const ui = h.render({ ...p, notes: 'third-party change' });
  await h.run();
  assert.equal(ui.noteSync.conflict, true);
  assert.deepEqual(writes, ['first']);
  assert.deepEqual(h.draft('a'), { value: 'second', base: 'first' });
});
