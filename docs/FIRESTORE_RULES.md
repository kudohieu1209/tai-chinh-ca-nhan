# Firestore Rules — FinTrack

Nguồn quy tắc nằm ở [firestore.rules](../firestore.rules). Mỗi tài khoản chỉ đọc và ghi sổ tài chính của chính mình. Role `admin` không cấp quyền đọc giao dịch, khoản nợ hoặc ghi chú cá nhân. Chủ tài khoản cũ đã xác minh email chỉ có thể đọc đúng tài liệu cũ để nhập dữ liệu lần đầu.

Trang quản trị web không truy vấn hồ sơ tài chính. Sử dụng Firebase Console → Authentication hoặc CLI cục bộ để quản lý tài khoản. Lệnh `list` và `get` chỉ đọc thông tin Firebase Auth; lệnh xóa dữ liệu vẫn cần chỉ định `--with-data` một cách tường minh.

## Triển khai riêng với giao diện

Gộp PR, chạy build hoặc cập nhật Vercel **không** đổi rules trên Firebase. Trước khi áp dụng, lưu bản quy tắc đang chạy và kiểm tra cấu hình trên Firebase Emulator bằng dữ liệu giả: tài khoản A đọc/ghi sổ của A, không đọc/ghi sổ của B; tài khoản có role admin cũng không đọc được sổ của B; người chưa đăng nhập không đọc được; quy tắc nhập dữ liệu cũ chỉ áp dụng cho đúng một tài liệu.

Sau khi kiểm tra và xác nhận đúng project Firebase, chủ dự án có thể công bố nội dung `firestore.rules` trong Firebase Console. Không dùng rules rộng hơn chỉ để khôi phục bảng thống kê quản trị cũ. Khi cần thống kê quản trị, thiết kế dữ liệu tổng hợp riêng không chứa giao dịch chi tiết.
