// ============================================================
// notes.jsx — Financial notes
// ============================================================

function NoteSaveStatus({ status, readOnly, onRetry }) {
  const t = useT();
  const labels = {
    draft: t("Chưa lưu", "Not saved"),
    saving: t("Đang lưu…", "Saving…"),
    saved: t("Đã lưu", "Saved"),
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

// App owns the current draft and schedules any remote sync. There is no
// component timer to lose on navigation or flush into another user's session.
function Notes({ notes = "", onSaveNotes, notesReadOnly, notesStatus, onRetryNotes }) {
  const t = useT();
  const readOnly = notesReadOnly || typeof onSaveNotes !== "function";
  const text = typeof notes === "string" ? notes : "";
  return (
    <div className="page fade-in notes-page">
      <PageHeader greet="Note" title={t("Ghi chú tài chính", "Financial notes")}>
        <NoteSaveStatus status={notesStatus} readOnly={readOnly} onRetry={onRetryNotes} />
      </PageHeader>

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