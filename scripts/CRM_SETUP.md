# Dreamese CRM — kích hoạt một lần

1. Đăng nhập tài khoản Google bạn muốn dùng để sở hữu CRM và nhận email thông báo. Mở https://script.google.com/home/projects/create
2. Đặt tên dự án Dreamese CRM. Mở [mã Apps Script](./Dreamese_CRM.gs), bấm Raw hoặc Copy raw file, chọn toàn bộ nội dung Code.gs (Ctrl+A), thay thế hoàn toàn (không để mã nằm trong hàm myFunction), rồi lưu.
3. Trong danh sách hàm chọn `setupCRM`, bấm Run và cấp quyền Google Sheets, MailApp. Bảng Dreamese – CRM sẽ tự tạo trong Drive riêng; mở Execution log để sao chép CRM URL. Chạy lại không tạo bảng mới. Thông báo tự động gửi tới tài khoản chạy setupCRM; email liên hệ công khai vẫn là dreamese.studio@gmail.com.
4. Deploy → New deployment → Web app. Execute as: Me; Who has access: Anyone (khách không cần đăng nhập). Deploy, xác nhận quyền và sao chép URL kết thúc bằng /exec.
5. Điền URL /exec và URL bảng CRM vào lead-config.json ở thư mục gốc repository (hoặc gửi cho người quản trị website để cập nhật). Không chia sẻ bảng CRM công khai. Chỉ endpoint nhận yêu cầu là public.
6. Sau khi GitHub Pages triển khai, mở trang dự án ở cửa sổ ẩn danh, gửi một yêu cầu thử có tên TEST, xác minh dòng trong Sheets và email. Không công bố tính năng hoạt động hoàn toàn trước bước này.

Trước khi kích hoạt, nút gửi mở email soạn sẵn; khách cần bấm Gửi trong ứng dụng email. Sau khi kết nối, biểu mẫu POST trực tiếp tới Apps Script và trang xác nhận chỉ thông báo đã nhận khi dữ liệu được lưu. Dữ liệu cá nhân không lưu ở GitHub hoặc localStorage. Backend có xác thực cơ bản, honeypot và giới hạn tần suất; chưa có CAPTCHA, cần theo dõi spam và hạn mức Apps Script/MailApp.
