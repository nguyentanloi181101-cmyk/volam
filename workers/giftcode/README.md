# Triển khai đổi giftcode trên Cloudflare Workers Free

Worker dùng Firebase Authentication và Firestore của dự án `game-118e8`. Giữ nguyên quy tắc Firestore đang chạy. Admin tiếp tục tạo mã trong `gift_codes`.

1. Đăng nhập tài khoản Cloudflare có gói Workers Free bằng `npx wrangler login`.
2. Tạo tài khoản dịch vụ riêng trên dự án Google Cloud `game-118e8` với quyền đọc và ghi tài liệu Firestore cần thiết. Nếu dùng vai trò dựng sẵn, chọn Cloud Datastore User, tránh dùng Owner hoặc Editor. Tạo khóa cho tài khoản dịch vụ và giữ khóa ở ngoài thư mục mã nguồn.
3. Trong `wrangler.toml`, điền `GAME_ORIGINS` bằng origin chính xác của trang game, gồm giao thức và tên miền, không kèm đường dẫn. Dùng dấu phẩy nếu có nhiều origin. Giữ gói Free.
4. Trong thư mục này, thêm các secret bằng các lệnh sau. Dán giá trị khi Wrangler hỏi. Khóa riêng là trường `private_key` dạng PEM, gồm cả đầu và cuối khối khóa. API key là khóa ứng dụng web Firebase.

```sh
npx wrangler secret put FIRESTORE_CLIENT_EMAIL
npx wrangler secret put FIRESTORE_PRIVATE_KEY
npx wrangler secret put FIREBASE_WEB_API_KEY
npx wrangler deploy
```

5. Điền URL HTTPS mà Wrangler trả về, kèm `/redeem`, vào `gift-worker-config.js` ở gốc dự án. Phát hành lại trang game cùng file cấu hình. Khóa riêng chỉ lưu ở Worker Secret.
6. Tạo một mã thử có một lượt trong Admin. Đăng nhập bằng tài khoản người chơi và xác nhận lần đầu cộng quà, lần thứ hai báo đã dùng. Kiểm tra lại số dư và lịch sử mã trong Admin.
