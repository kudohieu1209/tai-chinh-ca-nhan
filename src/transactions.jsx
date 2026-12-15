// ============================================================
// transactions.jsx
// ============================================================

// Transactions — 2-column: entry form (left sticky) + tabbed list (right)

const TX_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const TX_WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TX_AMOUNT_STEPS = [5000, 10000, 30000, 50000, 100000];

function txDayLabel(iso, t) {
  const tr = t || ((vi) => vi);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (iso === localDateKey(today)) return tr("Hôm nay", "Today");
  if (iso === localDateKey(yesterday)) return tr("Hôm qua", "Yesterday");
  const d = new Date(iso + "T00:00:00");
  const weekdays = tr.lang === "en" ? TX_WEEKDAYS_EN : TX_WEEKDAYS;
  return `${weekdays[d.getDay()]}, ${fmtDate(iso)}`;
}

// Keep the draft until the ledger acknowledges the write. A ref also locks
// repeated Enter/click events before React has rendered the disabled form.
function useLedgerForm() {
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const submit = async (write, ...args) => {
    if (busy.current || typeof write !== "function") return false;
    busy.current = true;
    setSaving(true);
    try {
      return (await write(...args)) === true;
    } catch {
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return { saving, submit };
}

// A listener update does not replace the user's draft. Show this in the
// editor as well as the page warning, since a modal can hide the latter.
function LedgerDraftWarning({ original, current }) {
  const t = useT();
  if (JSON.stringify(original) === JSON.stringify(current)) return null;
  return (
    <div role="alert" className="modal-error">
      {t("Dữ liệu đã thay đổi. Bản sửa vẫn ở đây. Hãy sao chép phần cần giữ, rồi hủy và mở lại để xem bản mới.",
         "Data changed. Your draft is still here. Copy what you need, then cancel and reopen to review the latest version.")}
    </div>
  );
}

// ====== CategoryManagerModal — add / rename / recolor / delete categories ======
function CategoryManagerModal({ categories, quickTemplates, usageCounts, onSave, onClose }) {
  const t = useT();
  const [original] = useState(categories);
  const [originalTemplates] = useState(quickTemplates);
  const [initialRows] = useState(() =>
    Object.values(CATEGORIES).map(c => ({ key: c.name, name: c.name, emoji: c.emoji, color: c.color }))
  );
  const [rows, setRows] = useState(initialRows);
  const [paletteIdx, setPaletteIdx] = useState(null);
  const [error, setError] = useState("");
  const { saving, submit } = useLedgerForm();
  const pendingFocusIdx = useRef(null);
  const lockedSet = new Set(SYSTEM_CATEGORIES);

  useEffect(() => {
    if (pendingFocusIdx.current == null) return;
    const idx = pendingFocusIdx.current;
    requestAnimationFrame(() => {
      const row = document.querySelector(`[data-cat-row="${idx}"]`);
      const input = row?.querySelector(".cat-editor-name");
      if (input) {
        input.focus();
        input.scrollIntoView({ block: "nearest" });
      }
      pendingFocusIdx.current = null;
    });
  }, [rows.length]);

  const updateRow = (idx, patch) => {
    setError("");
    setRows(rs => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };
  const addRow = () => {
    setError("");
    pendingFocusIdx.current = rows.length;
    setRows(rs => [...rs, { key: null, name: "", emoji: "📦", color: CAT_PALETTE[rs.length % CAT_PALETTE.length] }]);
  };
  const removeRow = (idx) => {
    setError("");
    setPaletteIdx(null);
    setRows(rs => rs.filter((_, i) => i !== idx));
  };

  const keptKeys = new Set(rows.filter(r => r.key).map(r => r.key));
  const removed = initialRows.map(r => r.key).filter(name => !keptKeys.has(name));
  const removedInUse = removed.filter(name => (usageCounts[name] || 0) > 0);
  const movedCount = removedInUse.reduce((s, name) => s + usageCounts[name], 0);

  const handleSave = async () => {
    const cleaned = rows.map(r => ({ ...r, name: r.name.trim() }));
    if (cleaned.some(r => !r.name)) { setError(t("Tên danh mục không được để trống", "Category name can't be empty")); return; }
    const names = cleaned.map(r => r.name);
    if (new Set(names).size !== names.length) { setError(t("Tên danh mục bị trùng nhau", "Category names must be unique")); return; }
    if (names.includes("Thu nhập")) { setError(t("“Thu nhập” là tên dành riêng, không dùng cho danh mục chi", "“Thu nhập” (Income) is reserved and can't be used for an expense category")); return; }
    const renames = Object.create(null);
    cleaned.forEach(r => { if (r.key && r.key !== r.name) renames[r.key] = r.name; });
    const list = cleaned.map(({ name, emoji, color }) => ({ name, emoji: emoji || "📦", color }));
    if (await submit(onSave, list, renames, removed, original, originalTemplates)) onClose();
    else setError(t("Chưa lưu được danh mục. Hãy thử lại.", "Couldn't save categories. Try again."));
  };

  return (
    <Modal
      title={t("Sửa danh mục", "Edit categories")}
      subtitle={t("Đổi tên, biểu tượng, màu hoặc thêm danh mục mới", "Rename, change icon/color, or add a new category")}
      onClose={() => !saving && onClose()}
      headerExtra={
        <button className="quick-template-tool" disabled={saving} onClick={addRow}>
          <Icons.plus size={13} /> {t("Thêm", "Add")}
        </button>
      }
      footer={
        <>
          {error && <div className="modal-error">{error}</div>}
          <button className="btn btn-secondary modal-btn" disabled={saving} onClick={onClose}>{t("Hủy", "Cancel")}</button>
          <button className="btn modal-btn" disabled={saving} onClick={handleSave}><Icons.check size={14} /> {t("Lưu", "Save")}</button>
        </>
      }
    >
      {!saving && <LedgerDraftWarning original={original} current={categories} />}
      <fieldset disabled={saving} className="cat-editor" style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
        {rows.map((r, idx) => {
          const locked = r.key && lockedSet.has(r.key);
          const usage = r.key ? usageCounts[r.key] || 0 : 0;
          return (
            <React.Fragment key={r.key || `new-${idx}`}>
              <div className="cat-editor-row" data-cat-row={idx}>
                <input
                  className="input cat-editor-emoji"
                  value={r.emoji}
                  maxLength={4}
                  aria-label={t("Biểu tượng", "Icon")}
                  onChange={e => updateRow(idx, { emoji: e.target.value })}
                />
                <input
                  className="input cat-editor-name"
                  value={r.name}
                  placeholder={t("Tên danh mục", "Category name")}
                  disabled={Boolean(locked)}
                  title={locked ? t("Danh mục hệ thống — không thể đổi tên", "System category — can't be renamed") : undefined}
                  onChange={e => updateRow(idx, { name: e.target.value })}
                />
                <button
                  className="cat-editor-color"
                  style={{ background: r.color }}
                  title={t("Đổi màu", "Change color")}
                  aria-label={t("Đổi màu", "Change color")}
                  onClick={() => setPaletteIdx(p => (p === idx ? null : idx))}
                />
                <span className="cat-editor-usage num" title={usage > 0 ? `${usage} ${t("giao dịch đang dùng", "transactions using this")}` : undefined}>
                  {usage > 0 ? usage : ""}
                </span>
                {locked ? (
                  <span className="cat-editor-lock" title={t("Danh mục hệ thống — không thể xóa", "System category — can't be deleted")} aria-label={t("Danh mục hệ thống", "System category")}>🔒</span>
                ) : (
                  <button className="cat-editor-delete" onClick={() => removeRow(idx)} title={t("Xóa danh mục", "Delete category")}>
                    <Icons.trash size={13} />
                  </button>
                )}
              </div>
              {paletteIdx === idx && (
                <div className="cat-editor-palette">
                  {CAT_PALETTE.map(c => (
                    <button
                      key={c}
                      className={"cat-swatch" + (r.color === c ? " active" : "")}
                      style={{ background: c }}
                      aria-label={t("Màu ", "Color ") + c}
                      onClick={() => { updateRow(idx, { color: c }); setPaletteIdx(null); }}
                    />
                  ))}
                </div>
              )}
            </React.Fragment>
          );
        })}
      </fieldset>
      {removedInUse.length > 0 && (
        <div className="cat-editor-warning">
          <Icons.alertTri size={13} />
          <span>
            {t(<><b className="num">{movedCount}</b> giao dịch thuộc {removedInUse.map(n => `"${n}"`).join(", ")} sẽ chuyển sang "Khác" khi lưu</>, <><b className="num">{movedCount}</b> transactions in {removedInUse.map(n => `"${n}"`).join(", ")} will move to "Khác" (Other) on save</>)}
          </span>
        </div>
      )}
    </Modal>
  );
}

// Older templates use desc only and omit type. Keep their IDs stable across edits.
function quickTemplateRows(templates) {
  if (!Array.isArray(templates)) return [];
  return templates.filter(tpl => tpl && typeof tpl === "object").map((tpl, index) => {
    const type = tpl.type === "income" ? "income" : "expense";
    const label = String(tpl.label || tpl.desc || "").trim();
    const amount = Number(tpl.amount);
    return {
      ...tpl,
      id: tpl.id ?? `legacy-${type}-${index}`,
      type,
      label,
      desc: String(tpl.desc || label).trim() || label,
      amount: Number.isSafeInteger(amount) && amount > 0 ? amount : 0,
      cat: type === "income" ? "Thu nhập" : (Object.prototype.hasOwnProperty.call(CATEGORIES, tpl.cat) ? tpl.cat : "Khác"),
    };
  });
}

// A filtered editor must not overwrite the other tab. In particular, an old
// untyped expense must be replaced, not appended again on every save.
function mergeTemplateRows(templates, rows, typeFilter) {
  const other = typeFilter && Array.isArray(templates)
    ? templates.filter(tpl => (tpl?.type === "income" ? "income" : "expense") !== typeFilter)
    : [];
  return [...other, ...quickTemplateRows(rows)];
}

function QuickTemplatePicker({ templates, type, onApply, onEdit }) {
  const t = useT();
  const rows = quickTemplateRows(templates).filter(tpl => tpl.type === type);
  return (
    <div className="quick-templates">
      <div className="quick-template-head">
        <div className="quick-template-label">{t("Mẫu nhanh", "Quick templates")}</div>
        {onEdit ? (
          <div className="quick-template-tools">
            <button className="quick-template-tool" onClick={onEdit}>
              <Icons.pencil size={13} /> {t("Sửa", "Edit")}
            </button>
          </div>
        ) : <span role="status">{t("Chỉ xem", "Read only")}</span>}
      </div>
      {rows.length ? (
        <div className="quick-template-list">
          {rows.map(tpl => (
            <button key={tpl.id} className={"quick-template-btn " + tpl.type} onClick={() => onApply(tpl)}>
              <span style={{ overflowWrap: "anywhere" }}>{tpl.label || t("Mẫu mới", "New template")}</span>
              <span className="num">{fmtShort(tpl.amount)}</span>
            </button>
          ))}
        </div>
      ) : onEdit && <span style={{ color: "var(--text-3)", fontSize: 13 }}>{t("Nhấn Sửa để thêm mẫu nhanh.", "Tap Edit to add quick templates.")}</span>}
    </div>
  );
}

function QuickTemplateModal({ templates, categories, onSave, onClose, typeFilter = null }) {
  const t = useT();
  const [original] = useState(templates);
  const [originalCategories] = useState(categories);
  const [rows, setRows] = useState(() => quickTemplateRows(original)
    .filter(tpl => !typeFilter || tpl.type === typeFilter)
  );
  const [error, setError] = useState("");
  const { saving, submit } = useLedgerForm();
  const pendingFocusId = useRef(null);

  useEffect(() => {
    if (!pendingFocusId.current) return;
    const id = pendingFocusId.current;
    requestAnimationFrame(() => {
      const row = document.querySelector(`[data-quick-template-id="${id}"]`);
      const input = row?.querySelector(".quick-template-name");
      if (input) {
        input.focus();
        input.select();
        input.scrollIntoView({ block: "nearest" });
      }
      pendingFocusId.current = null;
    });
  }, [rows.length]);

  const updateRow = (id, patch) => {
    setError("");
    setRows(rs => rs.map(r => {
      if (r.id !== id) return r;
      const next = { ...r, ...patch };
      if (patch.label != null && patch.desc == null) next.desc = patch.label;
      if (patch.type === "income") next.cat = "Thu nhập";
      if (patch.type === "expense" && r.type === "income") next.cat = Object.keys(CATEGORIES)[0] || "Khác";
      return next;
    }));
  };
  const addRow = () => {
    setError("");
    const id = `tpl-${newLedgerId()}`;
    pendingFocusId.current = id;
    const type = typeFilter || "expense";
    setRows(rs => [...rs, {
      id,
      label: "",
      type,
      desc: "",
      amount: 10000,
      cat: type === "income" ? "Thu nhập" : (Object.keys(CATEGORIES)[0] || "Khác"),
    }]);
  };
  const removeRow = (id) => {
    setError("");
    setRows(rs => rs.filter(r => r.id !== id));
  };

  const handleSave = async () => {
    if (saving || typeof onSave !== "function") return;
    if (rows.some(r => !r.label.trim() || !Number.isSafeInteger(r.amount) || r.amount <= 0)) {
      setError(t("Nhập tên và số tiền hợp lệ cho từng mẫu.", "Enter a name and a valid amount for each template."));
      return;
    }
    setError("");
    if (await submit(onSave, mergeTemplateRows(original, rows, typeFilter), original, originalCategories)) {
      onClose();
      return;
    }
    setError(t("Chưa lưu được mẫu. Hãy thử lại.", "Couldn't save templates. Try again."));
  };

  return (
    <Modal
      title={t("Sửa mẫu nhanh", "Edit quick templates")}
      subtitle={t("Mẫu giúp điền sẵn form chỉ với một chạm", "Templates prefill the form with a single tap")}
      onClose={() => !saving && onClose()}
      headerExtra={
        <button className="quick-template-tool" onClick={addRow} disabled={saving}>
          <Icons.plus size={13} /> {t("Thêm", "Add")}
        </button>
      }
      footer={
        <>
          <button className="btn btn-secondary modal-btn" disabled={saving} onClick={onClose}>{t("Hủy", "Cancel")}</button>
          <button className="btn modal-btn" disabled={saving || typeof onSave !== "function"} onClick={handleSave}>
            <Icons.check size={14} /> {saving ? t("Đang lưu…", "Saving…") : t("Lưu", "Save")}
          </button>
        </>
      }
    >
      {!saving && <LedgerDraftWarning original={[original, originalCategories]} current={[templates, categories]} />}
      {error && <div className="modal-error" role="alert">{error}</div>}
      {rows.length === 0 ? (
        <Empty icon="inbox" title={t("Chưa có mẫu nào", "No templates yet")} text={t("Bấm Thêm để tạo mẫu đầu tiên", "Tap Add to create your first one")} />
      ) : (
        <fieldset className="quick-template-editor" disabled={saving} style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
          {rows.map(tpl => (
            <div
              className={"quick-template-edit-row " + tpl.type}
              key={tpl.id}
              data-quick-template-id={tpl.id}
            >
              <input
                className="input quick-template-name"
                value={tpl.label}
                placeholder={t("Tên mẫu", "Template name")}
                onChange={e => updateRow(tpl.id, { label: e.target.value })}
              />
              <select
                className="select quick-template-type"
                value={tpl.type}
                disabled={Boolean(typeFilter)}
                onChange={e => updateRow(tpl.id, { type: e.target.value })}
              >
                <option value="expense">{t("Chi", "Expense")}</option>
                <option value="income">{t("Thu", "Income")}</option>
              </select>
              <MoneyInput
                value={tpl.amount}
                onChange={value => updateRow(tpl.id, { amount: value })}
              />
              {tpl.type === "expense" && (
                <select
                  className="select quick-template-cat"
                  value={tpl.cat}
                  onChange={e => updateRow(tpl.id, { cat: e.target.value })}
                >
                  {Object.values(CATEGORIES).map(c => (
                    <option key={c.name} value={c.name}>{c.emoji} {c.name}</option>
                  ))}
                </select>
              )}
              <button className="quick-template-delete" onClick={() => removeRow(tpl.id)} title={t("Xóa mẫu", "Delete template")}>
                <Icons.trash size={13} />
              </button>
            </div>
          ))}
        </fieldset>
      )}
    </Modal>
  );
}

const SORT_OPTIONS = [
  { value: "date-desc", vi: "Mới nhất", en: "Newest" },
  { value: "date-asc",  vi: "Cũ nhất", en: "Oldest" },
  { value: "amount-desc", vi: "Tiền cao", en: "Highest" },
  { value: "amount-asc",  vi: "Tiền thấp", en: "Lowest" },
];

function SortDropdown({ value, onChange }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);
  const selected = SORT_OPTIONS.find(o => o.value === value);
  const label = selected ? t(selected.vi, selected.en) : t("Sắp xếp", "Sort");

  const openMenu = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (btnRef.current && !btnRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    return registerFintrackBackLayer(() => setOpen(false));
  }, [open]);

  const menu = open && ReactDOM.createPortal(
    <div
      className="sort-dropdown-menu"
      style={{ top: menuPos.top, right: menuPos.right }}
      onMouseDown={e => e.stopPropagation()}
    >
      {SORT_OPTIONS.map(o => (
        <button
          key={o.value}
          className={"sort-dropdown-item" + (o.value === value ? " active" : "")}
          onClick={() => { onChange(o.value); setOpen(false); }}
        >
          {t(o.vi, o.en)}
        </button>
      ))}
    </div>,
    document.body
  );

  return (
    <>
      <button className="sort-dropdown-btn" ref={btnRef} onClick={openMenu}>
        {label} <Icons.chevDown size={11} />
      </button>
      {menu}
    </>
  );
}

function Transactions({ transactions, allTransactions = [], categories = [], quickTemplates = [], onSaveQuickTemplates, onAddTransaction, onUpdateTransaction, onDeleteTransaction, onSaveCategories, monthLabel, onMonthChange }) {
  const t = useT();
  const isPhoneViewport = typeof window !== "undefined" && window.matchMedia("(max-width: 520px)").matches;
  const [mode, setMode] = useState("expense");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(() => localDateKey());
  const [cat, setCat] = useState("Ăn uống");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortMode, setSortMode] = useState("date-desc");
  const [justAdded, setJustAdded] = useState(false);
  const { saving, submit } = useLedgerForm();
  const [btnSuccess, setBtnSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [shakeField, setShakeField] = useState(null);
  const [editingTx, setEditingTx] = useState(null);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const formRef = useRef(null);
  const firstExpenseCat = Object.keys(CATEGORIES)[0] || cat;
  const incomeCat = "Thu nhập";

  const sourceTxs = (fromDate || toDate) ? allTransactions : transactions;
  const filteredSourceTxs = useMemo(() => {
    if (!fromDate && !toDate) return sourceTxs;
    return sourceTxs.filter(t => {
      if (fromDate && t.date < fromDate) return false;
      if (toDate && t.date > toDate) return false;
      return true;
    });
  }, [sourceTxs, fromDate, toDate]);

  const incomeList = filteredSourceTxs.filter(t => t.type === "income");
  const expenseList = filteredSourceTxs.filter(t => t.type === "expense");
  const list = mode === "income" ? incomeList : expenseList;
  const categoryCounts = useMemo(() => {
    const counts = {};
    expenseList.forEach(t => {
      if (!t.cat) return;
      counts[t.cat] = (counts[t.cat] || 0) + 1;
    });
    return counts;
  }, [transactions]);
  const categoryOptions = useMemo(() =>
    Object.values(CATEGORIES).filter(c => categoryCounts[c.name]),
  [categoryCounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byDateDesc = (a, b) => (b.date || "").localeCompare(a.date || "") || String(b.id).localeCompare(String(a.id));
    const byDateAsc = (a, b) => (a.date || "").localeCompare(b.date || "") || String(a.id).localeCompare(String(b.id));
    const next = list.filter(t => {
      const matchesSearch = !q ||
        (t.desc || "").toLowerCase().includes(q) ||
        (t.cat && t.cat.toLowerCase().includes(q));
      const matchesCategory = mode !== "expense" ||
        categoryFilter === "all" ||
        t.cat === categoryFilter;
      return matchesSearch && matchesCategory;
    });

    return [...next].sort((a, b) => {
      if (sortMode === "date-asc") return byDateAsc(a, b);
      if (sortMode === "amount-desc") return (b.amount - a.amount) || byDateDesc(a, b);
      if (sortMode === "amount-asc") return (a.amount - b.amount) || byDateDesc(a, b);
      return byDateDesc(a, b);
    });
  }, [search, list, mode, categoryFilter, sortMode]);

  const grouped = useMemo(() => {
    const g = {};
    filtered.forEach(t => {
      const k = t.date;
      g[k] = g[k] || [];
      g[k].push(t);
    });
    return Object.entries(g).sort(([a], [b]) => {
      if (sortMode === "date-asc") {
        if (a > b) return 1;
        if (a < b) return -1;
        return 0;
      }
      if (b > a) return 1;
      if (b < a) return -1;
      return 0;
    });
  }, [filtered, sortMode]);

  const filteredTotal = filtered.reduce((s, t) => s + t.amount, 0);
  const maxDayTotal = useMemo(() =>
    grouped.reduce((max, [, items]) => Math.max(max, items.reduce((s, t) => s + t.amount, 0)), 0),
  [grouped]);
  const hasListFilters = Boolean(search.trim()) ||
    (mode === "expense" && categoryFilter !== "all") ||
    sortMode !== "date-desc";

  const catUsageCounts = useMemo(() => {
    const counts = {};
    allTransactions.forEach(t => {
      if (!t.cat || t.cat === incomeCat) return;
      counts[t.cat] = (counts[t.cat] || 0) + 1;
    });
    return counts;
  }, [allTransactions]);

  // Keep form/filter selections valid after categories are renamed or deleted
  useEffect(() => {
    if (!editingTx && !CATEGORIES[cat]) setCat(Object.keys(CATEGORIES)[0] || "Khác");
    if (categoryFilter !== "all" && !CATEGORIES[categoryFilter]) setCategoryFilter("all");
  });

  useEffect(() => {
    if (mode === "income" && categoryFilter !== "all") {
      setCategoryFilter("all");
    }
  }, [mode, categoryFilter]);

  const clearDraft = () => {
    setDesc("");
    setAmount(0);
    setDate(localDateKey());
    setEditingTx(null);
    setFieldErrors({});
    setShakeField(null);
  };

  const applyTemplate = (tpl) => {
    setFieldErrors({});
    setShakeField(null);
    setEditingTx(null);
    setMode(tpl.type);
    setDesc(tpl.desc || tpl.label || "");
    setAmount(Number(tpl.amount) || 0);
    if (tpl.type === "expense") setCat(tpl.cat || firstExpenseCat);
    setDate(localDateKey());
  };

  const startEdit = (tx) => {
    setFieldErrors({});
    setEditingTx(tx);
    setMode(tx.type || "expense");
    setDesc(tx.desc || "");
    setAmount(tx.amount || 0);
    setCat(tx.type === "expense" ? (tx.cat || firstExpenseCat) : firstExpenseCat);
    setDate(tx.date || localDateKey());
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const cancelEdit = () => clearDraft();

  const handleSubmit = async () => {
    if (saving) return;
    const errors = {};
    if (!desc.trim()) errors.desc = t("Hãy nhập mô tả.", "Please enter a description.");
    if (amount <= 0) errors.amount = t("Hãy nhập số tiền hợp lệ.", "Please enter a valid amount.");
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const first = Object.keys(errors)[0];
      setShakeField(first);
      setTimeout(() => setShakeField(null), 500);
      return;
    }
    setFieldErrors({});
    setShakeField(null);
    setBtnSuccess(false);
    const draft = {
      type: mode,
      desc: desc.trim(),
      amount,
      cat: mode === "expense" ? cat : incomeCat,
      date,
    };
    const accepted = editingTx
      ? await submit(onUpdateTransaction, editingTx.id, draft, editingTx)
      : await submit(onAddTransaction, draft);
    if (!accepted) {
      setFieldErrors({ save: t("Chưa lưu được giao dịch. Hãy thử lại.", "Couldn't save transaction. Try again.") });
      return;
    }
    if (editingTx) {
      clearDraft();
      return;
    }
    setDesc("");
    setAmount(0);
    setJustAdded(true);
    setBtnSuccess(true);
    setTimeout(() => setJustAdded(false), 700);
    setTimeout(() => setBtnSuccess(false), 650);
  };

  const clearListFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setSortMode("date-desc");
  };

  return (
    <div className="page tx-page fade-in">
      <div className="codex-timeline-header" style={{ marginTop: 12, marginBottom: 12 }}>
        {t("GIAO DỊCH", "TRANSACTIONS")}
      </div>

      <div className="tx-layout">
        {/* ===== LEFT: form + summary ===== */}
        <aside className="tx-aside">
          <div ref={formRef} className="card tx-form-card stagger stagger-1" style={{ scrollMarginTop: 80 }}>
            <div className="card-header" style={{ marginBottom: 14 }}>
              <div className="card-title">{editingTx ? t("Sửa giao dịch", "Edit transaction") : t("Thêm giao dịch", "Add transaction")}</div>
              {editingTx && (
                <button className="btn btn-secondary tx-cancel-edit" disabled={saving} onClick={cancelEdit}>
                  <Icons.x size={14} /> {t("Hủy", "Cancel")}
                </button>
              )}
            </div>

            <TabBar
              tabs={[
                { id: "income", label: t("Thu nhập", "Income"), icon: Icons.arrowDownLeft, cls: "income", btnStyle: { flex: 1, justifyContent: "center" } },
                { id: "expense", label: t("Chi tiêu", "Expense"), icon: Icons.arrowUpRight, cls: "expense", btnStyle: { flex: 1, justifyContent: "center" } }
              ]}
              active={mode}
              onChange={next => { if (!saving) setMode(next); }}
              style={{ marginBottom: 14, width: "100%" }}
            />

            <fieldset className="tx-form-vertical" disabled={saving} style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
              <QuickTemplatePicker
                templates={quickTemplates}
                type={mode}
                onApply={applyTemplate}
                onEdit={typeof onSaveQuickTemplates === "function" ? () => setShowTemplateModal(true) : null}
              />
              <div className={"field tx-amount-field" + (fieldErrors.amount ? " field-error" : "") + (shakeField === "amount" ? " field-shake" : "")}>
                <span className="field-label">{t("Số tiền", "Amount")}</span>
                <MoneyInput value={amount} onChange={v => { setAmount(v); if (fieldErrors.amount) setFieldErrors(f => ({ ...f, amount: undefined })); }} />
                {fieldErrors.amount && <span className="field-error-msg">{fieldErrors.amount}</span>}
              </div>
              {mode === "expense" && (
                <div className="field">
                  <div className="field-label-row">
                    <span className="field-label">{t("Danh mục", "Category")}</span>
                    <button className="quick-template-tool" style={{ flex: "0 0 auto" }} onClick={() => setShowCatModal(true)}>
                      <Icons.pencil size={12} /> {t("Sửa", "Edit")}
                    </button>
                  </div>
                  <div className="cat-grid">
                    {Object.values(CATEGORIES).map(c => (
                      <button
                        key={c.name}
                        className={"cat-grid-chip" + (cat === c.name ? " active" : "")}
                        style={{ "--cat-color": c.color, "--cat-tint": c.color + "26" }}
                        onClick={() => setCat(c.name)}
                      >
                        <span aria-hidden="true">{c.emoji}</span>
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="field">
                <span className="field-label">{t("Ngày", "Date")}</span>
                <input type="date" className="input" value={date} onChange={e => setDate(e.target.value)} />
              </div>
              <div className={"field" + (fieldErrors.desc ? " field-error" : "") + (shakeField === "desc" ? " field-shake" : "")}>
                <span className="field-label">{t("Mô tả", "Description")}</span>
                <input
                  className="input" type="text"
                  placeholder={mode === "income" ? t("VD: Lương, mẹ chuyển...", "e.g. Salary, transfer...") : t("VD: Cơm tấm, Grab, sách...", "e.g. Lunch, Grab, books...")}
                  value={desc}
                  onChange={e => { if (fieldErrors.desc) setFieldErrors(f => ({ ...f, desc: undefined })); setDesc(e.target.value); }}
                  onKeyDown={e => e.key === "Enter" && handleSubmit()}
                />
                {fieldErrors.desc && <span className="field-error-msg">{fieldErrors.desc}</span>}
              </div>
              {editingTx && !saving && (
                <LedgerDraftWarning original={editingTx} current={allTransactions.find(tx => tx.id === editingTx.id)} />
              )}
              {fieldErrors.save && <span className="field-error-msg" role="alert">{fieldErrors.save}</span>}
              <button
                disabled={saving}
                className={"btn tx-submit-btn" + (btnSuccess ? " btn-success" : "")}
                onClick={handleSubmit}
              >
                {btnSuccess || editingTx ? <Icons.check size={15} /> : <Icons.plus size={15} />}
                {saving ? t("Đang lưu…", "Saving…") : editingTx ? t("Lưu thay đổi", "Save changes") : (btnSuccess ? t("Đã thêm!", "Added!") : t("Thêm giao dịch", "Add transaction"))}
              </button>
            </fieldset>
          </div>

        </aside>

        {/* ===== RIGHT: list ===== */}
        <div className="tx-main">
          <div className="codex-timeline-header" style={{ marginTop: 18, marginBottom: 0 }}>
            {t("LỊCH SỬ GIAO DỊCH", "TRANSACTION HISTORY")}
          </div>
          <div className="search-bar stagger stagger-2" style={{ marginBottom: 14 }}>
            <Icons.search size={15} style={{ color: "var(--text-3)" }} />
            <input
              placeholder={t(`Tìm ${mode === "income" ? "thu nhập" : "chi tiêu"}, danh mục...`, `Search ${mode === "income" ? "income" : "expenses"}, category...`)}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            
            <div className="date-range-filter-inline">
              <span className="date-label">{t("Từ", "From")}</span>
              <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="date-input" />
              <span className="date-label">{t("đến", "To")}</span>
              <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="date-input" />
              {(fromDate || toDate) && (
                <button className="date-clear-btn" onClick={() => { setFromDate(""); setToDate(""); }}>
                  <Icons.x size={13} />
                </button>
              )}
            </div>

            <div className="tx-period-controls">
              <div className="hero-month-picker tx-month-picker">
                <button onClick={() => onMonthChange && onMonthChange(1)} aria-label={t("Tháng trước", "Previous month")}>
                  <Icons.chevLeft size={13} />
                </button>
                <span className="hero-month-label">{monthLabel}</span>
                <button onClick={() => onMonthChange && onMonthChange(-1)} aria-label={t("Tháng sau", "Next month")}>
                  <Icons.chevRight size={13} />
                </button>
              </div>

              <SortDropdown value={sortMode} onChange={setSortMode} />
              {hasListFilters && (
                <button className="tx-clear-filter" onClick={clearListFilters} title={t("Xóa lọc", "Clear filters")}>
                  <Icons.x size={13} />
                </button>
              )}
            </div>
            <span className="search-meta">{filtered.length} / {list.length}</span>
          </div>

          <div className="card tx-list-card stagger stagger-3">
            {list.length === 0 ? (
              <Empty icon="inbox" title={t("Chưa có giao dịch", "No transactions yet")}
                text={t(`Thêm ${mode === "income" ? "thu nhập" : "chi tiêu"} đầu tiên ở panel bên trái`, `Add your first ${mode === "income" ? "income" : "expense"} in the panel on the left`)} />
            ) : filtered.length === 0 ? (
              <Empty icon="search" title={t("Không tìm thấy", "No results")} text={t("Thử từ khóa khác hoặc xóa bộ lọc", "Try a different keyword or clear the filters")} />
            ) : (
              grouped.map(([day, items], groupIdx) => {
                const total = items.reduce((s, t) => s + t.amount, 0);
                const barPct = maxDayTotal > 0 ? (total / maxDayTotal) * 100 : 0;
                return (
                  <div key={day}>
                    <div className={"tx-day-head" + (mode === "income" ? " income" : "")}>
                      <div className="tx-day-label">
                        <span className="tx-day-name">{txDayLabel(day, t)}</span>
                        <span className={"num tx-day-total" + (mode === "income" ? " in" : "")}>
                          {mode === "income" ? "+" : ""}{fmt(total)}
                        </span>
                      </div>
                      <div className="tx-day-bar" aria-hidden="true">
                        <span style={{ width: barPct + "%" }} />
                      </div>
                    </div>
                    <div className="tx-list">
                      {items.map((tx, itemIdx) => {
                        const catInfo = tx.cat ? CATEGORIES[tx.cat] : null;
                        const bg = catInfo ? catInfo.color + "20" : "rgba(52,199,89,0.15)";
                        const fg = catInfo ? catInfo.color : "var(--c-green)";
                        const isNew = justAdded && groupIdx === 0 && itemIdx === 0;
                        const isEditing = editingTx && editingTx.id === tx.id;
                        return (
                          <div
                            className={"tx-row" + (isNew ? " tx-row-new" : "") + (isEditing ? " is-editing" : "")}
                            key={tx.id}
                            style={{ "--row-tint": catInfo ? catInfo.color + "14" : "rgba(52,199,89,0.10)" }}
                          >
                            <div className="tx-icon" style={{ background: bg, color: fg }}>
                              {catInfo ? catInfo.emoji : "💰"}
                            </div>
                            <div className="tx-info">
                              <span className="tx-desc">{tx.desc}</span>
                              <span className="tx-meta">{catInfo ? catInfo.name : t("Thu nhập", "Income")}</span>
                            </div>
                            <span className={"tx-amount " + (mode === "income" ? "in" : "out")}>
                              {mode === "income" ? "+" : "−"}{fmt(tx.amount)}
                            </span>
                            <div className="tx-actions">
                              <button className="tx-edit" disabled={saving} title={t("Sửa", "Edit")}
                                onClick={() => startEdit(tx)}>
                                <Icons.pencil size={14} />
                              </button>
                              <button className="tx-delete" disabled={saving} title={t("Xóa", "Delete")}
                                onClick={() => submit(onDeleteTransaction, tx.id, tx)}>
                                <Icons.trash size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {showCatModal && (
        <CategoryManagerModal
          categories={categories}
          quickTemplates={quickTemplates}
          usageCounts={catUsageCounts}
          onSave={onSaveCategories}
          onClose={() => setShowCatModal(false)}
        />
      )}
      {showTemplateModal && (
        <QuickTemplateModal
          categories={categories}
          templates={quickTemplates}
          onSave={onSaveQuickTemplates}
          onClose={() => setShowTemplateModal(false)}
          typeFilter={isPhoneViewport ? mode : null}
        />
      )}
    </div>
  );
}

window.Transactions = Transactions;
