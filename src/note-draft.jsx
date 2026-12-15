// Keep draft state above the route so leaving Notes never cancels an edit.
function noteDraftStorageKey(uid) {
  return "fintrack-note-draft:" + uid;
}

function readNoteDraft(uid) {
  try {
    const row = JSON.parse(localStorage.getItem(noteDraftStorageKey(uid)) || "null");
    return row && typeof row.value === "string" && typeof row.base === "string"
      ? { uid, value: row.value, base: row.base } : null;
  } catch (_) {
    return null;
  }
}

function writeNoteDraft(uid, draft) {
  try {
    if (draft) localStorage.setItem(noteDraftStorageKey(uid), JSON.stringify({ value: draft.value, base: draft.base }));
    else localStorage.removeItem(noteDraftStorageKey(uid));
    return true;
  } catch (_) {
    return false;
  }
}

function useNoteDraft({ uid, loaded, source, notes, commit }) {
  const [draft, renderDraft] = useState(null);
  const [status, setStatus] = useState("saved");
  const live = useRef(null);
  const pending = useRef(null);
  const timer = useRef(null);
  const saving = useRef(null);
  live.current = { uid, loaded, source, notes, commit };

  useEffect(() => {
    clearTimeout(timer.current);
    pending.current = uid ? readNoteDraft(uid) : null;
    renderDraft(pending.current);
    setStatus(pending.current ? "local" : "saved");
    return () => clearTimeout(timer.current);
  }, [uid]);

  function setDraft(value) {
    pending.current = value;
    renderDraft(value);
    return writeNoteDraft(uid, value);
  }

  function schedule() {
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 650);
  }

  async function flush() {
    clearTimeout(timer.current);
    const current = live.current;
    const row = pending.current;
    if (!row || !current.uid || row.uid !== current.uid || !current.loaded || current.source !== "remote") return;
    if (saving.current?.uid === row.uid) return;
    if (row.value === current.notes) {
      setDraft(null);
      setStatus("saved");
      return;
    }
    if (row.base !== current.notes) {
      setStatus("error");
      return;
    }
    saving.current = row;
    setStatus("saving");
    let ok = false;
    try {
      ok = await current.commit({ notes: row.value }, { expected: { notes: row.base } }) === true;
    } catch (_) {
      ok = false;
    } finally {
      if (saving.current === row) saving.current = null;
    }
    if (live.current.uid !== row.uid) return;
    if (!ok) {
      setStatus("error");
      return;
    }
    const newest = pending.current;
    if (newest?.uid === row.uid && newest.value !== row.value) {
      setDraft({ ...newest, base: row.value });
      setStatus("local");
      schedule();
    } else {
      setDraft(null);
      setStatus("saved");
    }
  }

  function edit(value) {
    if (!uid || !loaded || live.current.uid !== uid) return false;
    const previous = pending.current?.uid === uid ? pending.current : null;
    const ok = setDraft({ uid, value, base: previous?.base ?? notes });
    setStatus(ok ? "local" : "error");
    if (source === "remote") schedule();
    return true;
  }

  return {
    notes: draft && draft.uid === uid ? draft.value : notes,
    onSaveNotes: edit,
    onRetryNotes: flush,
    notesStatus: status,
    notesReadOnly: !uid || !loaded,
  };
}
