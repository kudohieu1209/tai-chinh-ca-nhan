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
  const awaitingSnapshot = useRef(null);
  const generation = useRef(0);
  live.current = { uid, loaded, source, notes, commit };

  useEffect(() => {
    saving.current = null;
    awaitingSnapshot.current = null;
    pending.current = uid ? readNoteDraft(uid) : null;
    renderDraft(pending.current);
    setStatus(pending.current ? "local" : "saved");
    return () => {
      generation.current++;
      clearTimeout(timer.current);
    };
  }, [uid]);

  // A transaction can resolve before the canonical listener catches up.
  // Keep a second edit (even an undo) until that specific snapshot arrives.
  useEffect(() => {
    const ack = awaitingSnapshot.current;
    if (!ack || ack.uid !== uid || !loaded || source !== "remote" || notes === ack.base) return;
    awaitingSnapshot.current = null;
    if (notes === ack.value && pending.current?.base === notes) schedule();
  }, [uid, loaded, source, notes]);

  function setDraft(row) {
    pending.current = row;
    renderDraft(row);
    return writeNoteDraft(uid, row);
  }

  function schedule() {
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 650);
  }

  async function flush() {
    const current = live.current;
    const row = pending.current;
    if (!uid || uid !== current.uid || !current.loaded || current.source !== "remote") return false;
    if (!row || row.uid !== uid || saving.current || awaitingSnapshot.current) return false;
    clearTimeout(timer.current);
    if (row.value === current.notes) {
      setDraft(null);
      setStatus("saved");
      return true;
    }
    if (row.base !== current.notes) return false; // Resolve explicitly, never silently rebase.
    const session = generation.current;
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
    if (live.current.uid !== uid || generation.current !== session) return false;
    if (!ok) {
      setStatus("error");
      return false;
    }
    const newest = pending.current;
    if (newest?.uid === uid && newest.value !== row.value) {
      // Only advance over our own confirmed write, never over another device's edit.
      const cached = setDraft({ ...newest, base: row.value });
      setStatus(cached ? "local" : "error");
      if (live.current.notes === row.base) awaitingSnapshot.current = row;
      else schedule();
    } else {
      setDraft(null);
      setStatus("saved");
    }
    return true;
  }

  function edit(value, { base, immediate = false, hold = false } = {}) {
    if (!uid || !loaded || live.current.uid !== uid || !live.current.loaded) return false;
    const previous = pending.current?.uid === uid ? pending.current : null;
    // Dialog callers supply a snapshot from when the editor opened, not when Save was clicked.
    const row = { uid, value, base: base ?? previous?.base ?? notes };
    clearTimeout(timer.current);
    const cached = setDraft(row);
    setStatus(cached ? "local" : "error");
    if (hold || live.current.source !== "remote") return cached;
    if (immediate) return flush();
    schedule();
    return true;
  }

  // Both choices apply only to the server copy the user actually reviewed.
  // A later server revision must be reviewed again, including during the CAS.
  function choose(choice, value) {
    const current = live.current;
    if (!uid || current.uid !== uid || !current.loaded || current.source !== "remote"
        || current.notes !== notes || saving.current || awaitingSnapshot.current) return false;
    if (choice === "mine") return edit(value, { base: notes, immediate: true });
    if (choice !== "server") return false;
    clearTimeout(timer.current);
    if (!writeNoteDraft(uid, null)) {
      setStatus("error");
      return false;
    }
    pending.current = null;
    renderDraft(null);
    setStatus("saved");
    return true;
  }

  const row = draft?.uid === uid ? draft : null;
  const online = !!uid && loaded && source === "remote";
  const waiting = online && awaitingSnapshot.current?.uid === uid && awaitingSnapshot.current.base === notes;
  const conflict = !!row && online && !waiting && row.base !== notes && row.value !== notes
    && saving.current?.value !== notes;
  return {
    notes: row?.value ?? notes,
    noteSync: { canonical: waiting ? awaitingSnapshot.current.value : notes, base: row?.base ?? notes, online, conflict, choose },
    onSaveNotes: edit,
    onRetryNotes: online && !waiting ? flush : null,
    notesStatus: conflict ? "conflict" : waiting ? "saving" : status,
    notesReadOnly: !uid || !loaded,
  };
}
