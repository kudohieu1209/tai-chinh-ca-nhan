# FinTrack

Ứng dụng quản lý tài chính cá nhân theo tháng: theo dõi thu, chi, ngân sách, nợ/cho vay và các insight tổng quan. Giao diện đi theo hướng gọn, hiện đại, Apple-like.

## Chạy local

Sau khi build, mở trực tiếp `index.html` trong trình duyệt. App dùng React + Babel + Firebase CDN nên không cần server.

```bash
npm run build    # Ghép src/ → index.html, copy ra www/
```

Các file cần ở root để app chạy:

- `index.html`: build output từ `index.template.html` + `src/`, JSX inline
- `style.css`: toàn bộ giao diện
- `data.js`: categories, formatters, helpers

## Đồng bộ và kiểm thử

- Giao dịch, nợ, ngân sách và mục tiêu chỉ ghi khi có kết nối được xác nhận. Thiết bị mất mạng có thể xem bản sao đã xác nhận và viết bản nháp ghi chú riêng theo tài khoản, nhưng bản sao không tự ghi đè dữ liệu máy chủ.
- Nếu hai thiết bị sửa cùng bản ghi, FinTrack từ chối lưu từ biểu mẫu cũ. So lại dữ liệu trên máy chủ trước khi làm lại thay đổi. Với ghi chú, ứng dụng giữ bản nháp và cho bạn chọn bản nào sẽ giữ khi cả hai thiết bị đã sửa. Không tự ghép giao dịch đã xóa hoặc bút toán cũ không xác định rõ thuộc khoản nợ nào.
- `npm test` chạy các kiểm thử nghiệp vụ bằng dữ liệu giả, không gọi Firebase. `npm run build` tạo các bản HTML cho web và Capacitor.

## Phát triển

Sửa code trong `src/` (JSX module hóa theo từng page/component), sau đó chạy `npm run build` để ghép lại thành `index.html`.

```text
src/
├── zh.js              # Chinese dictionary (zhDict)
├── icons.jsx          # SVG icons
├── charts.jsx         # FlowChart, SixMonthBars, CategoryDonut, DebtDonut...
├── components.jsx     # useT, useCountup, Toolbar, Modal, TabBar, Sidebar...
├── overview.jsx       # Overview page + GoalForm
├── transactions.jsx   # Transactions page + CategoryManager, QuickTemplates
├── debts.jsx          # Debts page
├── budget.jsx         # Budget page
├── notes.jsx          # Notes page
├── settings.jsx       # Settings, AdminPanel, data/auth helpers
└── app.jsx            # App shell, AuthGate, BottomNav, ReactDOM.render
```

## Cấu trúc thư mục

```text
FinTrack/
├── index.template.html     # HTML shell với placeholder {{JSX}}
├── index.html              # BUILD OUTPUT (tracked for GitHub Pages)
├── style.css               # Toàn bộ CSS
├── data.js                 # Categories, formatters, helpers
├── build.js                # Ghép src/ → index.html + copy ra www/
├── capacitor.config.json   # Cấu hình Capacitor (webDir: "www")
│
├── src/                    # Source JSX (git tracked)
│
├── android/                # Android Capacitor platform
│   └── app/
│       ├── google-services.json
│       └── src/main/       # Java source, manifest, resources
│
├── assets/                 # Icon/splash nguồn cho @capacitor/assets
│
├── admin/                  # CLI quản lý tài khoản người dùng Firebase Auth
│
├── docs/                   # Tài liệu
│
└── scripts/                # Script một lần (gitignored)
```

## Build cho Android

```bash
npm run build           # Ghép src/ → index.html, copy ra www/
npx cap sync            # Đồng bộ web assets vào android/
npx cap open android    # Mở Android Studio để build
```

## Ghi chú

- Build lại các bản HTML đang được theo dõi trước khi mở PR. Bản web hiện tải các thư viện từ CDN; không bảo đảm mở ứng dụng mới khi mất mạng.
- Firestore Rules nằm trong `firestore.rules`; xem [hướng dẫn kiểm tra và áp dụng](docs/FIRESTORE_RULES.md). Deploy web không tự áp dụng rules.
- `google-services.json` chỉ cần ở `android/app/`.
- `index.html` được tạo từ `index.template.html` + `src/*.jsx` + `src/zh.js`.
