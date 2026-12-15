// ============================================================
// notes.jsx — Financial notes
// ============================================================

function NoteSaveStatus({ status, readOnly, onRetry }) {
  const t = useT();
  const labels = {
    draft: t("Chưa lưu", "Not saved"),
    saving: t("Đang lưu…", "Saving…"),
    saved: t("Đã lưu", "Saved"),
    conflict: t("Có hai phiên bản", "Two versions"),
    local: t("Đã lưu trên máy, chưa đồng bộ", "Saved on this device, not synced"),
    error: t("Chưa lưu được ghi chú", "Couldn't save notes"),
  };
  const retry = !readOnly && (status === "error" || status === "local") && typeof onRetry === "function";
  return (
    <>
      <span className="note-save-status" role="status">
        {readOnly ? t("Chỉ xem", "Read only") : labels[status] || t("Tự lưu khi bạn nhập", "Auto-saves as you type")}
      </span>
      {retry && <button type="button" className="btn btn-secondary" onClick={() => onRetry()}>{t("Thử lại", "Retry")}</button>}
    </>
  );
}

// The editable textarea remains the draft, so both versions stay visible.
function NoteConflict({ server, busy, onChoose }) {
  const t = useT();
  return (
    <div style={{ display: "grid", gap: 10, padding: "12px 0" }}>
      <strong role="alert">{t("Ghi chú đã thay đổi trên thiết bị khác.", "This note changed on another device.")}</strong>
      <span>{t("Bản máy chủ", "Server version")}</span>
      <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 150, overflowY: "auto", padding: 12, background: "var(--surface-2)", borderRadius: "var(--r-md)" }}>
        {server || <em>{t("Ghi chú trống", "Empty note")}</em>}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onChoose("server")}>{t("Dùng bản máy chủ", "Use server version")}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => onChoose("mine")}>{t("Giữ bản của tôi", "Keep my version")}</button>
      </div>
      <strong>{t("Bản nháp của tôi", "My draft")}</strong>
    </div>
  );
}

function NoteDialog({ notes, noteSync, notesStatus, notesReadOnly, onSaveNotes, onClose }) {
  const t = useT();
  // A mounted editor never borrows a newer snapshot as its starting version.
  const [opening] = useState(() => ({ base: noteSync.base, text: notes }));
  const [text, setText] = useState(opening.text);
  const [busy, setBusy] = useState(false);
  const conflict = noteSync.online && opening.base !== noteSync.canonical && text !== noteSync.canonical;
  const blocked = notesReadOnly || busy || notesStatus === "saving";

  // Keep an actual edit across navigation/reload while the user compares versions.
  useEffect(() => {
    if (conflict && !blocked && text !== opening.text && text !== notes) {
      onSaveNotes(text, { base: opening.base, hold: true });
    }
  }, [conflict, blocked, text, opening, notes, onSaveNotes]);

  async function submit(choice) {
    if (blocked) return;
    setBusy(true);
    const ok = await (choice
      ? noteSync.choose(choice, text)
      : onSaveNotes(text, { base: opening.base, immediate: true }));
    if (ok) onClose();
    else setBusy(false);
  }

  return (
    <Modal
      title={t("Ghi chú tài chính", "Financial notes")}
      onClose={() => { if (!busy) onClose(); }}
      width={460}
      footer={
        <>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            {conflict ? t("Đóng", "Close") : t("Hủy", "Cancel")}
          </button>
          {!conflict && <button type="button" className="btn" disabled={blocked} onClick={() => submit()}>{t("Lưu", "Save")}</button>}
        </>
      }
    >
      {conflict && <NoteConflict server={noteSync.canonical} busy={blocked} onChoose={submit} />}
      <textarea
        aria-label={t("Ghi chú tài chính", "Financial notes")}
        style={{
          width: "100%", minHeight: 140, resize: "vertical",
          background: "var(--surface-2)", border: "0.5px solid var(--border)",
          borderRadius: "var(--r-md)", padding: "10px 12px",
          fontSize: 14, color: "var(--text)", outline: "none",
          fontFamily: "inherit", lineHeight: 1.6, boxSizing: "border-box",
        }}
        placeholder={t("Ghi chú nhanh…", "Quick note…")}
        readOnly={blocked}
        value={text}
        onChange={e => setText(e.target.value)}
      />
      <NoteSaveStatus status={conflict ? "conflict" : text === notes ? notesStatus : "draft"} readOnly={notesReadOnly} />
    </Modal>
  );
}

// App owns the current draft and schedules any remote sync. There is no
// component timer to lose on navigation or flush into another user's session.
function Notes({ notes = "", noteSync, onSaveNotes, notesReadOnly, notesStatus, onRetryNotes }) {
  const t = useT();
  const readOnly = notesReadOnly || typeof onSaveNotes !== "function";
  const text = typeof notes === "string" ? notes : "";
  return (
    <div className="page fade-in notes-page">
      <PageHeader greet="Note" title={t("Ghi chú tài chính", "Financial notes")}>
        <NoteSaveStatus status={notesStatus} readOnly={readOnly} onRetry={onRetryNotes} />
      </PageHeader>

      {noteSync.conflict && (
        <NoteConflict
          server={noteSync.canonical}
          busy={readOnly || notesStatus === "saving"}
          onChoose={choice => noteSync.choose(choice, text)}
        />
      )}
      <section className="note-editor card">
        <textarea
          className="note-textarea"
          aria-label={t("Ghi chú tài chính", "Financial notes")}
          value={text}
          readOnly={readOnly}
          onChange={e => onSaveNotes(e.target.value)}
          placeholder={t("Ghi lại những việc cần nhớ: tiền trọ, khoản sắp phải trả, quyết định chi tiêu, mục tiêu tiết kiệm...", "Jot down what to remember: rent, upcoming payments, spending decisions, savings goals...")}
          spellCheck={false}
        />
        <div className="note-footer">
          <span>{text.trim().length} {t("ký tự", "characters")}</span>
          <span>{t("Được lưu cùng dữ liệu tài chính của bạn", "Saved alongside your financial data")}</span>
        </div>
      </section>
    </div>
  );
}