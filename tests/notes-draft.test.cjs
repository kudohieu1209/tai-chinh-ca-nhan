const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require('node:path').resolve(__dirname,'../src/note-draft.jsx'),'utf8');

function harness() {
  const storage = new Map(), states = [], refs = [], timers = new Map();
  let stateIndex, refIndex, id = 0, effectUid, cleanup;
  const hook = vm.runInNewContext(source + '\nuseNoteDraft', {
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k,v) => storage.set(k,v),
      removeItem: k => storage.delete(k)
    },
    useRef(init) { const i=refIndex++; return refs[i] ?? (refs[i]={current:init}); },
    useState(init) { const i=stateIndex++; if(!(i in states)) states[i]=init; return [states[i], v=>{ states[i]=v; }]; },
    useEffect(fn,[uid]) { if(uid!==effectUid){ cleanup?.(); effectUid=uid; cleanup=fn(); } },
    setTimeout: fn => { timers.set(++id,fn);return id; },
    clearTimeout: id => timers.delete(id)
  });
  return {
    render(props) {stateIndex=0;refIndex=0;return hook(props);},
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
  assert.equal(h.render({...p,notes:'other device'}).notesStatus,'error');
  assert.equal(h.draft('a').value,'my note');
});

test('startup before Firebase auth resolves has no editable draft',()=>{
  const h=harness();
  const ui=h.render({uid:undefined,loaded:false,source:'local',notes:'',commit:async()=>false});
  assert.equal(ui.notes,'');
  assert.equal(ui.notesReadOnly,true);
  assert.equal(ui.onSaveNotes('unsaved'),false);
});
