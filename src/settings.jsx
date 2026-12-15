function Settings({ theme, onTheme, lang, onLang, authUser, userLabel, userInitial, isOwner, isAdmin, onNavigate }) {
  const t = useT();
  return (
    <div className="page settings-page slide-up">
      <div className="codex-timeline-header" style={{ marginTop: 12, marginBottom: 16 }}>
        {t("CÀI ĐẶT", "SETTINGS")}
      </div>
      <div className="settings-content">
        <div className="card">
          <div className="card-header"><div className="card-title">{t("Tài khoản", "Account")}</div></div>
          <div className="account-settings-user" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6, marginBottom: 16 }}>
            <div className="toolbar-avatar" style={{ width: 48, height: 48 }}>
              {authUser?.photoURL ? <img src={authUser.photoURL} alt="" /> : <span style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', background: 'var(--surface-2)', borderRadius: '50%' }}>{userInitial}</span>}
            </div>
            <div>
              <strong style={{ display: 'block', fontSize: 16 }}>{userLabel}</strong>
              <span style={{ color: 'var(--text-3)' }}>{authUser?.email || ""}</span>
            </div>
          </div>
          {(isAdmin || isOwner) && (
            <button type="button" className="btn btn-secondary" style={{ width: '100%', marginBottom: 12 }} onClick={() => onNavigate("admin")}>
              <Icons.users size={15} style={{ marginRight: 8 }} />
              {t("Quản trị (Admin)", "Admin")}
            </button>
          )}
          <button type="button" className="btn btn-danger" style={{ width: '100%' }} onClick={() => appSignOut()}>
            {t("Đăng xuất", "Log out")}
          </button>
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-header"><div className="card-title">{t("Giao diện", "Appearance")}</div></div>
          
          <div className="settings-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button className={"settings-opt-btn" + (theme !== "codex" ? " active" : "")} onClick={() => onTheme(theme === "codex" ? "dark" : theme)}>
              Apple
            </button>
            <button className={"settings-opt-btn" + (theme === "codex" ? " active" : "")} onClick={() => onTheme("codex")}>
              <Icons.squareGrid size={13} style={{ marginRight: 6 }} /> Codex
            </button>
          </div>
          
          {theme !== "codex" && (
            <div className="settings-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 10 }}>
              <button className={"settings-opt-btn" + (theme === "light" ? " active" : "")} onClick={() => onTheme("light")}>
                <Icons.sun size={13} style={{ marginRight: 6 }} /> {t("Sáng", "Light")}
              </button>
              <button className={"settings-opt-btn" + (theme === "dark" ? " active" : "")} onClick={() => onTheme("dark")}>
                <Icons.moon size={13} style={{ marginRight: 6 }} /> {t("Tối", "Dark")}
              </button>
              <button className={"settings-opt-btn" + (theme === "glass" ? " active" : "")} onClick={() => onTheme("glass")}>
                <Icons.sparkle size={13} style={{ marginRight: 6 }} /> Liquid
              </button>
            </div>
          )}
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-header"><div className="card-title">{t("Ngôn ngữ", "Language")}</div></div>
          <div className="settings-row settings-language-grid" style={{ display: 'grid', gap: 10 }}>
            <button className={"settings-opt-btn" + (lang === "vi" ? " active" : "")} onClick={() => onLang("vi")}>
              {t("Tiếng Việt", "Vietnamese")}
            </button>
            <button className={"settings-opt-btn" + (lang === "en" ? " active" : "")} onClick={() => onLang("en")}>
              {t("Tiếng Anh", "English")}
            </button>
            <button className={"settings-opt-btn" + (lang === "zh" ? " active" : "")} onClick={() => onLang("zh")}>
              {t("Tiếng Trung", "Chinese")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Account administration deliberately does not read financial documents.
// Manage Auth accounts in the Firebase Console or with the local admin CLI.
function AdminPanel({ onNavigate }) {
  const t = useT();
  return (
    <div className="page settings-page slide-up">
      <PageHeader title={t("Quản lý tài khoản", "Account administration")} greet="Admin" />
      <section className="card admin-table-card">
        <div className="card-header">
          <div className="card-title">{t("Quản lý tài khoản, không đọc dữ liệu tài chính", "Manage accounts without reading financial data")}</div>
        </div>
        <div className="route-form" style={{ padding: "0 18px 18px" }}>
          <p>{t("Dùng mục Authentication trong Firebase Console hoặc CLI trên máy của bạn để quản lý tài khoản. Trang này không tải giao dịch, khoản nợ hay ghi chú của người khác.", "Use Firebase Console Authentication or the local CLI to manage accounts. This page does not load other users’ transactions, debts or notes.")}</p>
          <p><code>cd admin</code><br /><code>node users.mjs list</code></p>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate?.("settings")}>{t("Về Cài đặt", "Back to Settings")}</button>
        </div>
      </section>
    </div>
  );
}
