// ============================================================
// Root app — Firebase connection + state management
// (useState, useEffect, useMemo, useRef, useCallback are globally declared in components.jsx)
// ============================================================

// Root app — Firebase connection + state management
// (useState, useEffect, useMemo, useRef, useCallback are globally declared in components.jsx)

const firebaseConfig = {
  apiKey:            "AIzaSyATjEaKR5cpIhWTLTzmdKIiMV0ZDPT07xI",
  authDomain:        "taichinhhiewu.firebaseapp.com",
  projectId:         "taichinhhiewu",
  storageBucket:     "taichinhhiewu.firebasestorage.app",
  messagingSenderId: "742826409088",
  appId:             "1:742826409088:web:b072bdc22a9acc0ec4fa65",
};

const LOCAL_DATA_KEY = "fintrack-local-data-v1";
const OWNER_EMAIL = "kudohieu1209@gmail.com";

function normalizedEmail(user) {
  return String(user?.email || "").trim().toLowerCase();
}

function isOwnerUser(user) {
  return normalizedEmail(user) === OWNER_EMAIL;
}

function localDataKey(user) {
  return user?.uid ? `${LOCAL_DATA_KEY}:${user.uid}` : LOCAL_DATA_KEY;
}

function getFirebaseApp() {
  try {
    return firebase.app();
  } catch (_) {
    return firebase.initializeApp(firebaseConfig);
  }
}

function authErrorMessage(err, tr = (vi) => vi) {
  const code = err?.code || "";
  if (code.includes("invalid-email")) return tr("Email chưa đúng định dạng.", "That email address looks invalid.");
  if (code.includes("user-not-found") || code.includes("wrong-password") || code.includes("invalid-credential")) {
    return tr("Email hoặc mật khẩu chưa đúng.", "Wrong email or password.");
  }
  if (code.includes("email-already-in-use")) return tr("Email này đã có tài khoản rồi.", "This email already has an account.");
  if (code.includes("weak-password")) return tr("Mật khẩu nên có ít nhất 6 ký tự.", "Password should be at least 6 characters.");
  if (code.includes("popup-closed")) return tr("Bạn đã đóng cửa sổ đăng nhập.", "You closed the sign-in window.");
  if (code.includes("operation-not-allowed")) return tr("Provider đăng nhập này chưa được bật trong Firebase.", "This sign-in provider isn't enabled in Firebase.");
  return err?.message || tr("Không đăng nhập được, thử lại giúp mình.", "Couldn't sign in, please try again.");
}

function AuthGate({ theme, onTheme, lang, onLang }) {
  const t = useT();
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const isSignup = mode === "signup";

  const submitEmail = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const auth = firebase.auth();
      if (isSignup) {
        const cred = await auth.createUserWithEmailAndPassword(email.trim(), password);
        if (displayName.trim()) await cred.user.updateProfile({ displayName: displayName.trim() });
      } else {
        await auth.signInWithEmailAndPassword(email.trim(), password);
      }
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    setBusy(true);
    setError("");
    try {
      const nativeAuth = getNativeAuth();
      if (nativeAuth) {
        try {
          await nativeAuth.signOut();
        } catch (_) {}
        const res = await nativeAuth.signInWithGoogle();
        const idToken = res?.credential?.idToken;
        if (!idToken) {
          throw new Error("Không nhận được token xác thực từ Google.");
        }
        const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
        await firebase.auth().signInWithCredential(credential);
      } else {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await firebase.auth().signInWithPopup(provider);
      }
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      const code = String(err?.code || "");
      if (code === "12501" || msg.includes("cancel") || msg.includes("popup-closed")) {
        return;
      }
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) {
      setError(t("Nhập email trước rồi mình gửi link đặt lại mật khẩu.", "Enter your email first, then we'll send a reset link."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await firebase.auth().sendPasswordResetEmail(email.trim());
      setError(t("Đã gửi email đặt lại mật khẩu nếu tài khoản tồn tại.", "A password reset email has been sent if the account exists."));
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-card">
        <div className="auth-head">
          <div>
            <p className="auth-kicker">Hiewu</p>
            <h1>{isSignup ? t("Tạo tài khoản", "Create account") : t("Đăng nhập", "Sign in")}</h1>
            <p>{isSignup ? t("Dữ liệu sẽ được lưu theo tài khoản riêng của bạn.", "Your data is saved to your own private account.") : t("Quản lý chi tiêu, ngân sách và dữ liệu tài chính của bạn.", "Manage your spending, budgets and financial data.")}</p>
          </div>
          {onLang && (
            <div className="settings-row" style={{ display: "flex", gap: 6 }}>
              <button type="button" className={"settings-opt-btn" + (lang === "vi" ? " active" : "")} onClick={() => onLang("vi")}>VN</button>
              <button type="button" className={"settings-opt-btn" + (lang === "en" ? " active" : "")} onClick={() => onLang("en")}>EN</button>
            </div>
          )}
        </div>

        <form className="auth-form" onSubmit={submitEmail}>
          {isSignup && (
            <label className="field">
              <span className="field-label">{t("Tên hiển thị", "Display name")}</span>
              <input className="input" value={displayName} onChange={e => setDisplayName(e.target.value)} autoComplete="name" placeholder={t("Hiếu", "Your name")} />
            </label>
          )}
          <label className="field">
            <span className="field-label">Email</span>
            <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required />
          </label>
          <label className="field">
            <span className="field-label">{t("Mật khẩu", "Password")}</span>
            <div className="input-password">
              <input className="input" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} autoComplete={isSignup ? "new-password" : "current-password"} placeholder={t("Tối thiểu 6 ký tự", "At least 6 characters")} required />
              <button
                type="button"
                className="input-password-toggle"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? t("Ẩn mật khẩu", "Hide password") : t("Hiện mật khẩu", "Show password")}
                title={showPassword ? t("Ẩn mật khẩu", "Hide password") : t("Hiện mật khẩu", "Show password")}
                tabIndex={-1}
              >
                {showPassword ? <Icons.eyeOff size={18} /> : <Icons.eye size={18} />}
              </button>
            </div>
          </label>
          {error && <div className="auth-error" role="status">{error}</div>}
          <button className="btn auth-submit" type="submit" disabled={busy}>
            {busy ? t("Đang xử lý...", "Working...") : isSignup ? t("Tạo tài khoản", "Create account") : t("Đăng nhập", "Sign in")}
          </button>
        </form>

        <button className="auth-google" type="button" onClick={signInWithGoogle} disabled={busy}>
          <span>G</span>
          {t("Đăng nhập bằng Google", "Sign in with Google")}
        </button>

        <div className="auth-foot">
          <button type="button" onClick={() => { setMode(isSignup ? "signin" : "signup"); setError(""); }}>
            {isSignup ? t("Đã có tài khoản? Đăng nhập", "Already have an account? Sign in") : t("Tạo mới", "Create one")}
          </button>
          {!isSignup && <button type="button" onClick={resetPassword}>{t("Quên mật khẩu", "Forgot password")}</button>}
        </div>
      </section>
    </div>
  );
}

// Ledger helpers: no React state, so the same rules can be tested offline.
function blankData() {
  return { transactions: [], debts: [], budgets: [], goals: [], categories: [], quickTemplates: [], notes: "" };
}

function normalizeLedger(raw = {}) {
  const result = blankData();
  for (const field of Object.keys(result)) {
    const value = raw[field];
    if (value == null) continue;
    if (field === "notes" ? typeof value !== "string" : !Array.isArray(value)) {
      throw new Error("Invalid ledger field: " + field);
    }
    result[field] = value;
  }
  // Translate only legacy records, never auto-write migrations from a listener.
  if (!result.categories.length) result.transactions = migrateCats(result.transactions).result;
  return result;
}

function readLocalData(user) {
  if (!user?.uid) return null;
  try {
    const raw = localStorage.getItem(localDataKey(user));
    return raw ? normalizeLedger(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

// The per-UID cache is a read-only fallback, not a pending-write queue.
// In particular an empty transactions array is authoritative, not corruption.
function saveLocalData(data, user) {
  if (!user?.uid) return;
  try {
    localStorage.setItem(localDataKey(user), JSON.stringify(data));
  } catch {
    console.warn("Could not cache the confirmed ledger on this device.");
  }
}

function ledgerConflict() {
  return new Error("ledger-conflict");
}

// Only apply rows changed by this action. Firestore retries with a fresh
// document, so an unrelated edit or deletion on another device survives.
function mergeLedgerRows(previous, desired, remote, key) {
  const id = row => String(row[key]);
  const index = rows => {
    const byId = new Map();
    for (const row of rows) {
      if (row?.[key] == null || byId.has(id(row))) throw ledgerConflict();
      byId.set(id(row), row);
    }
    return byId;
  };
  const before = index(previous), next = index(desired), latest = index(remote);
  const changed = new Set();
  for (const k of new Set([...before.keys(), ...next.keys()])) {
    if (JSON.stringify(before.get(k)) === JSON.stringify(next.get(k))) continue;
    if (JSON.stringify(before.get(k)) !== JSON.stringify(latest.get(k))) throw ledgerConflict();
    changed.add(k);
  }
  const retained = remote.filter(row => !changed.has(id(row)) || next.has(id(row)))
    .map(row => changed.has(id(row)) ? next.get(id(row)) : row);
  const added = desired.filter(row => !before.has(id(row)));
  return [...added, ...retained];
}

function ledgerPatch(before, changes, remote) {
  const patch = {};
  const keys = { transactions: "id", debts: "id", goals: "id", budgets: "cat" };
  // Category renames/removals cover all transactions and budgets. Reject a
  // concurrent structural change rather than leaving dangling category names.
  const guarded = changes.categories ? ["categories", "transactions", "budgets"]
    : (changes.transactions || changes.budgets) ? ["categories"] : [];
  for (const field of guarded) {
    if (JSON.stringify(before[field]) !== JSON.stringify(remote[field])) throw ledgerConflict();
  }
  for (const [field, desired] of Object.entries(changes)) {
    if (JSON.stringify(before[field]) === JSON.stringify(desired)) continue;
    if (keys[field]) {
      patch[field] = mergeLedgerRows(before[field], desired, remote[field], keys[field]);
    } else {
      // Notes and user-defined ordered lists are single editable values.
      if (JSON.stringify(before[field]) !== JSON.stringify(remote[field])) throw ledgerConflict();
      patch[field] = desired;
    }
  }
  return patch;
}

async function writeLedger(session, before, changes, expected = {}) {
  const { db, doc, active } = session;
  return db.runTransaction(async tx => {
    if (!active() || !session.writable) throw ledgerConflict();
    const current = await tx.get(doc);
    if (!active() || !session.writable || !current.exists) throw ledgerConflict();
    const remote = normalizeLedger(current.data());
    // A debounced editor can supply the value at the start of its draft,
    // even if the listener has subsequently delivered a different value.
    for (const [field, original] of Object.entries(expected)) {
      if (JSON.stringify(remote[field]) !== JSON.stringify(original)) throw ledgerConflict();
    }
    const patch = ledgerPatch({ ...before, ...expected }, changes, remote);
    if (Object.keys(patch).length) tx.update(doc, patch);
  });
}

// Only initialize a confirmed missing document. A concurrent first login may
// already have created it by the time this transaction is retried.
async function initializeLedger(session, user) {
  const { db, doc, active } = session;
  return db.runTransaction(async tx => {
    if (!active()) return;
    const current = await tx.get(doc);
    if (!active() || current.exists) return;
    const legacy = isOwnerUser(user) && user.emailVerified === true
      ? await tx.get(db.collection("fintrack").doc("hiewu")) : null;
    if (!active()) return;
    const initial = legacy?.exists ? normalizeLedger(legacy.data()) : blankData();
    tx.set(doc, {
      ...initial, ownerUid: user.uid, ownerEmail: user.email || "",
      migratedFrom: legacy?.exists ? "fintrack/hiewu" : "blank",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

function newLedgerId() {
  return globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
}

function localDateKey(dateLike = new Date()) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  if (Number.isNaN(d.getTime())) return localDateKey(new Date());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function debtSettlementTransaction(debt, paidDate = new Date()) {
  return {
    id: `settle-${debt.id}`,
    debtId: debt.id,
    type: debt.type === "owe" ? "expense" : "income",
    desc: debt.type === "owe" ? `Trả nợ ${debt.name}` : `Thu nợ ${debt.name}`,
    amount: debt.amount,
    cat: debt.type === "owe" ? "Trả nợ" : "Thu nhập",
    date: localDateKey(paidDate),
  };
}

function isDebtSettlementTransactionForDebt(t, debt) {
  if (!t || debt?.id == null) return false;
  if (t.debtId != null) return String(t.debtId) === String(debt.id);
  // Only deterministic legacy settlement IDs are evidence of a link.
  // An unrelated receipt can have exactly the same name, amount and date.
  return t.id === `settle-${debt.id}` || t.id === `settle-backfill-${debt.id}`;
}

// End ledger helpers.
function getMonthlyBalance(transactions, viewYear, viewMonth) {
  const monthStart = new Date(viewYear, viewMonth, 1);
  const nextMonthStart = new Date(viewYear, viewMonth + 1, 1);
  let openingBalance = 0;
  let income = 0;
  let expense = 0;

  transactions.forEach(t => {
    const d = new Date((t.date || "") + "T00:00:00");
    if (Number.isNaN(d.getTime())) return;

    const amount = Number(t.amount) || 0;
    const signedAmount = t.type === "income" ? amount : t.type === "expense" ? -amount : 0;

    if (d < monthStart) {
      openingBalance += signedAmount;
      return;
    }

    if (d >= monthStart && d < nextMonthStart) {
      if (t.type === "income") income += amount;
      if (t.type === "expense") expense += amount;
    }
  });

  const periodBalance = income - expense;
  return {
    openingBalance,
    periodBalance,
    closingBalance: openingBalance + periodBalance,
  };
}

function App() {
  const [ledger, setLedger] = useState(blankData);
  const { transactions: allTransactions, debts, budgets, goals, notes, quickTemplates } = ledger;
  const [loadedUid, setLoadedUid] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const ledgerSession = useRef(null);
  const [dataSource, setDataSource] = useState("local");
  const [writeError, setWriteError] = useState("");
  const [page, setPage]         = useState("overview");
  const [theme, setTheme]       = useState(() => localStorage.getItem("hieu-theme") || "light");
  const [lang, setLang]         = useState(() => localStorage.getItem("hieu-lang") || "vi");
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month
  // account menu state removed
  // Bumped whenever the shared CATEGORIES map is rebuilt so all pages re-render
  const [catsVersion, setCatsVersion] = useState(0);

  // Compute viewed month
  const now = new Date();
  const viewDate  = new Date(now.getFullYear(), now.getMonth() - monthOffset, 1);
  const viewMonth = viewDate.getMonth();
  const viewYear  = viewDate.getFullYear();
  const monthLabel = lang === "en"
    ? `${MONTHS_EN[viewMonth]} ${viewYear}`
    : `Tháng ${viewMonth + 1}, ${viewYear}`;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("hieu-theme", theme);
    if (CATEGORIES["Ăn uống"]) {
      const newColor = theme === "codex" ? "#41ff8b" : "#FF9500";
      if (CATEGORIES["Ăn uống"].color !== newColor) {
        CATEGORIES["Ăn uống"].color = newColor;
        setCatsVersion(v => v + 1);
      }
    }
  }, [theme, catsVersion]);

  useEffect(() => {
    localStorage.setItem("hieu-lang", lang);
  }, [lang]);



  useEffect(() => {
    getFirebaseApp();
    const auth = firebase.auth();
    auth.languageCode = lang === "vi" ? "vi" : "en";
    return auth.onAuthStateChanged(user => {
      if (ledgerSession.current?.uid !== user?.uid) {
        ledgerSession.current = null;
        setLoadedUid(null);
        setLedger(blankData());
        setPage("overview");
        setWriteError("");
      }
      setAuthUser(user);
      setAuthReady(true);
    });
  }, [lang]);

  useEffect(() => {
    if (!authReady || !authUser) return undefined;
    const user = authUser;
    const db = firebase.firestore();
    const doc = db.collection("fintrackUsers").doc(user.uid);
    const active = () => ledgerSession.current === session && firebase.auth().currentUser?.uid === user.uid;
    const session = { db, doc, uid: user.uid, active, writable: false };
    ledgerSession.current = session;
    let initializing = false;
    let seenDocument = false;

    const display = (data, live) => {
      if (!active()) return;
      session.writable = live;
      setCategories(data.categories);
      setCatsVersion(v => v + 1);
      setLedger(data);
      setDataSource(live ? "remote" : "local");
      setLoadedUid(user.uid);
      if (live) {
        saveLocalData(data, user);
        setWriteError(error => error === "offline" ? "" : error);
      }
    };

    const fallback = () => display(readLocalData(user) || blankData(), false);
    const unsub = doc.onSnapshot({ includeMetadataChanges: true }, async snap => {
      if (!active() || snap.metadata?.hasPendingWrites) return;
      if (snap.metadata?.fromCache) {
        fallback();
        return;
      }
      if (snap.exists) {
        seenDocument = true;
        try {
          display(normalizeLedger(snap.data()), true);
        } catch {
          fallback();
        }
        return;
      }
      session.writable = false;
      // Do not recreate a removed document from an old cache or legacy copy.
      if (seenDocument || readLocalData(user)) {
        fallback();
        return;
      }
      if (initializing) return;
      initializing = true;
      try {
        await initializeLedger(session, user);
      } catch {
        if (active() && !seenDocument) fallback();
      } finally {
        initializing = false;
      }
    }, fallback);
    return () => {
      if (ledgerSession.current === session) ledgerSession.current = null;
      unsub();
    };
  }, [authReady, authUser?.uid, authUser?.email]);

  // Never label unacknowledged edits as synced or turn a stale cache into
  // a replacement document. The listener alone updates the visible ledger.
  const session = ledgerSession.current;
  const commitLedger = useCallback(async (changes, { expected } = {}) => {
    if (!session?.active() || session.uid !== authUser?.uid) return false;
    if (!session.writable || dataSource !== "remote") {
      setWriteError("offline");
      return false;
    }
    setWriteError("");
    try {
      await writeLedger(session, ledger, changes, expected);
      return session.active();
    } catch (error) {
      if (session.active()) setWriteError(error.message === "ledger-conflict" ? "conflict" : "failed");
      return false;
    }
  }, [ledger, session, authUser?.uid, dataSource]);

  // ── Transaction CRUD ──
  const addTransaction = useCallback(tx => {
    return commitLedger({ transactions: [{ ...tx, id: newLedgerId() }, ...allTransactions] });
  }, [allTransactions, commitLedger]);

  const canEditTransaction = useCallback(id => {
    const tx = allTransactions.find(t => t.id === id);
    if (debts.some(d => isDebtSettlementTransactionForDebt(tx, d))) {
      setWriteError("debt");
      return false;
    }
    return !!tx;
  }, [allTransactions, debts]);

  const updateTransaction = useCallback((id, patch) => {
    if (!canEditTransaction(id)) return false;
    const transactions = allTransactions.map(t => (
      t.id === id ? { ...t, ...patch, amount: Number(patch.amount) || t.amount } : t
    ));
    return commitLedger({ transactions });
  }, [allTransactions, canEditTransaction, commitLedger]);

  const deleteTransaction = useCallback(id => {
    if (!canEditTransaction(id)) return false;
    return commitLedger({ transactions: allTransactions.filter(t => t.id !== id) });
  }, [allTransactions, canEditTransaction, commitLedger]);

  // ── Debt CRUD: the debt and its posting always commit together. ──
  const addDebt = useCallback(debt => {
    return commitLedger({ debts: [...debts, { ...debt, id: newLedgerId() }] });
  }, [debts, commitLedger]);

  const deleteDebt = useCallback(id => {
    const debt = debts.find(d => d.id === id);
    if (!debt) return false;
    return commitLedger({
      debts: debts.filter(d => d.id !== id),
      transactions: allTransactions.filter(t => !isDebtSettlementTransactionForDebt(t, debt)),
    });
  }, [allTransactions, debts, commitLedger]);

  const updateDebt = useCallback((id, patch) => {
    const current = debts.find(d => d.id === id);
    if (!current) return false;
    const updated = { ...current, ...patch, amount: Number(patch.amount) || current.amount };
    const transactions = allTransactions.map(t => isDebtSettlementTransactionForDebt(t, current)
      ? { ...t, ...debtSettlementTransaction(updated), id: t.id, date: t.date || localDateKey(updated.paidDate) }
      : t);
    return commitLedger({ debts: debts.map(d => d.id === id ? updated : d), transactions });
  }, [allTransactions, debts, commitLedger]);

  const reopenDebt = useCallback(id => {
    const debt = debts.find(d => d.id === id);
    if (!debt?.settled) return false;
    return commitLedger({
      debts: debts.map(d => d.id === id ? { ...d, settled: false, paidDate: null } : d),
      transactions: allTransactions.filter(t => !isDebtSettlementTransactionForDebt(t, debt)),
    });
  }, [allTransactions, debts, commitLedger]);

  const settleDebt = useCallback(id => {
    const debt = debts.find(d => d.id === id);
    if (!debt || debt.settled) return false;
    const now = new Date();
    const posted = allTransactions.some(t => isDebtSettlementTransactionForDebt(t, debt));
    return commitLedger({
      debts: debts.map(d => d.id === id ? { ...d, settled: true, paidDate: now.toISOString() } : d),
      transactions: posted ? allTransactions : [debtSettlementTransaction(debt, now), ...allTransactions],
    });
  }, [allTransactions, debts, commitLedger]);

  // ── Budget CRUD ──
  const saveBudget = useCallback((cat, cap) => {
    const next = budgets.some(b => b.cat === cat)
      ? budgets.map(b => b.cat === cat ? { ...b, cap } : b)
      : [...budgets, { cat, cap }];
    return commitLedger({ budgets: next });
  }, [budgets, commitLedger]);

  const deleteBudget = useCallback(cat => {
    return commitLedger({ budgets: budgets.filter(b => b.cat !== cat) });
  }, [budgets, commitLedger]);

  // ── Goal CRUD ──
  const saveGoal = useCallback(goal => {
    const next = goals.some(g => g.id === goal.id)
      ? goals.map(g => g.id === goal.id ? goal : g)
      : [...goals, goal];
    return commitLedger({ goals: next });
  }, [goals, commitLedger]);

  const deleteGoal = useCallback(id => {
    return commitLedger({ goals: goals.filter(g => g.id !== id) });
  }, [goals, commitLedger]);

  // ── Category management ──
  // Applies the new list, renames categories on existing transactions/budgets,
  // and reassigns transactions of deleted categories to "Khác".
  const saveCategories = useCallback((nextList, renames = {}, removed = []) => {
    const removedSet = new Set(removed);
    const mapCat = (catName) => {
      if (renames[catName]) return renames[catName];
      if (removedSet.has(catName)) return "Khác";
      return catName;
    };

    const needsMigration = Object.keys(renames).length > 0 || removedSet.size > 0;
    const nextTransactions = needsMigration
      ? allTransactions.map(t => {
          if (!t.cat || t.cat === "Thu nhập") return t;
          const mapped = mapCat(t.cat);
          return mapped === t.cat ? t : { ...t, cat: mapped };
        })
      : allTransactions;

    const nextBudgets = [];
    budgets.forEach(b => {
      if (removedSet.has(b.cat)) return;
      const cat = renames[b.cat] || b.cat;
      if (!nextBudgets.some(x => x.cat === cat)) nextBudgets.push({ ...b, cat });
    });

    return commitLedger({ categories: nextList, transactions: nextTransactions, budgets: nextBudgets });
  }, [allTransactions, budgets, commitLedger]);

  const noteProps = useNoteDraft({
    uid: authUser?.uid,
    loaded: !!authUser?.uid && loadedUid === authUser.uid,
    source: dataSource,
    notes,
    commit: commitLedger,
  });
  const saveQuickTemplates = useCallback(
    next => commitLedger({ quickTemplates: next }), [commitLedger]
  );

  // Filter transactions for viewed month
  const monthTransactions = useMemo(() => {
    return allTransactions.filter(t => {
      const d = new Date(t.date + "T00:00:00");
      return d.getMonth() === viewMonth && d.getFullYear() === viewYear;
    });
  }, [allTransactions, viewMonth, viewYear]);

  const monthlyBalance = useMemo(() => (
    getMonthlyBalance(allTransactions, viewYear, viewMonth)
  ), [allTransactions, viewYear, viewMonth]);

  if (!authReady) return <AppSkeleton />;
  if (!authUser) return (
    <LangContext.Provider value={lang}>
      <AuthGate theme={theme} onTheme={setTheme} lang={lang} onLang={setLang} />
    </LangContext.Provider>
  );
  if (loadedUid !== authUser.uid) return <AppSkeleton />;

  const t = (vi, en) => {
    if (lang === "en") return en;
    if (lang === "zh") return zhDict[en] || en;
    return vi;
  };
  const userLabel = authUser.displayName || authUser.email || t("Tài khoản", "Account");
  const userInitial = (userLabel.trim()[0] || "U").toUpperCase();

  const isOwner = isOwnerUser(authUser);
  const PageComponents = { overview: Overview, transactions: Transactions, debts: Debts, budget: Budget, notes: Notes, settings: Settings };
  if (isOwner) PageComponents.admin = AdminPanel;
  const PageEl = PageComponents[page] || Overview;
  const pageProps = {
    transactions:     monthTransactions,
    allTransactions,
    debts,
    budgets,
    goals,
    ...noteProps,
    quickTemplates,
    onSaveQuickTemplates: saveQuickTemplates,
    viewMonth,
    viewYear,
    monthLabel,
    onMonthChange:       (d) => setMonthOffset(m => Math.max(0, m + d)),
    openingBalance:      monthlyBalance.openingBalance,
    periodBalance:       monthlyBalance.periodBalance,
    closingBalance:      monthlyBalance.closingBalance,
    onAddTransaction:    addTransaction,
    onUpdateTransaction: updateTransaction,
    onDeleteTransaction: deleteTransaction,
    onAddDebt:           addDebt,
    onUpdateDebt:        updateDebt,
    onDeleteDebt:        deleteDebt,
    onSettleDebt:        settleDebt,
    onReopenDebt:        reopenDebt,
    onSaveBudget:        saveBudget,
    onDeleteBudget:      deleteBudget,
    onSaveGoal:          saveGoal,
    onDeleteGoal:        deleteGoal,
    onSaveCategories:    saveCategories,
    onNavigate:          setPage,
    theme,
    onTheme:             setTheme,
    lang,
    onLang:              setLang,
    catsVersion,
    authUser,
    userLabel,
    userInitial,
    isOwner,
    isAdmin:             isOwner,
  };

  return (
    <LangContext.Provider value={lang}>
    <div className="app">
      <Sidebar
        activePage={page}
        onChange={setPage}
        debts={debts}
        lang={lang}
        authUser={authUser}
        userLabel={userLabel}
        userInitial={userInitial}
        theme={theme}
        onTheme={setTheme}
        isAdmin={isOwner}
      />
      <main className="main">
        {(dataSource !== "remote" || writeError) && (
          <div className="data-warning" role="alert">
            <Icons.bell size={15} />
            <span>
              {dataSource !== "remote" || writeError === "offline"
                ? t("Chưa xác nhận được dữ liệu máy chủ. Bạn có thể xem bản cục bộ và viết bản nháp ghi chú. Không thể đồng bộ giao dịch khi mất kết nối.",
                    "Cannot confirm server data. You can view the local copy and draft notes. Transactions cannot sync while offline.")
                : writeError === "conflict"
                ? t("Dữ liệu đã thay đổi. Chưa lưu thao tác này, hãy kiểm tra rồi thử lại.",
                    "The ledger changed. This edit was not saved. Review and try again.")
                : writeError === "debt"
                ? t("Hãy sửa hoặc mở lại khoản này trong Sổ ghi nợ.", "Edit or reopen this payment in the debt ledger.")
                : t("Không lưu được thay đổi. Hãy kiểm tra kết nối và thử lại.", "Could not save the change. Check your connection and retry.")}
            </span>
          </div>
        )}
        {(page === "overview" || page === "transactions") && (
          <Toolbar
            activePage={page}
            month={monthLabel}
            onMonthChange={(d) => setMonthOffset(m => Math.max(0, m + d))}
            closingBalance={monthlyBalance.closingBalance}
            viewMonth={viewMonth}
            viewYear={viewYear}
            theme={theme}
            onTheme={setTheme}
            lang={lang}
            onLang={setLang}
          />
        )}
        <div style={{ display: "contents" }} inert={dataSource !== "remote" && page !== "settings" && page !== "notes" ? "" : undefined}>
          <PageEl key={authUser.uid + ":" + page} {...pageProps} />
        </div>
      </main>
      <BottomNav activePage={page} onChange={setPage} debts={debts} lang={lang} />
    </div>
    </LangContext.Provider>
  );
}

function BottomNav({ activePage, onChange, debts = [], lang = "vi" }) {
  const openDebtCount = debts.filter(d => !d.settled).length;
  const items = [
    { id: "overview",     label: lang === "en" ? "Overview"     : "Tổng quan", icon: "squareGrid" },
    { id: "transactions", label: lang === "en" ? "Transactions" : "Giao dịch", icon: "arrowLeftRight" },
    { id: "debts",        label: lang === "en" ? "Debts"        : "Nợ vay",    icon: "creditCard" },
    { id: "budget",       label: lang === "en" ? "Budget"       : "Ngân sách", icon: "wallet" },
    { id: "settings",     label: lang === "en" ? "Settings"     : "Cài đặt",   icon: "gear" },
  ];
  return (
    <nav className="bottom-nav" aria-label="Page navigation">
      {items.map(item => {
        const Icon = Icons[item.icon];
        const active = activePage === item.id;
        return (
          <button
            key={item.id}
            className={"bottom-nav-item" + (active ? " active" : "")}
            onClick={() => onChange(item.id)}
            aria-current={active ? "page" : undefined}
          >
            <span className="bottom-nav-icon-wrap">
              <Icon size={20} />
              {item.badge != null && <span className="bottom-nav-badge">{item.badge}</span>}
            </span>
            <span className="bottom-nav-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);