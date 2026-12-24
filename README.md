# Tính Dầu – App Android tính dầu FO/DO

App chạy offline, gồm 5 mục: **Dầu FO**, **Dầu DO** (tính khối lượng từ bảng tra két: sounding/ullage → nội suy → VCF ASTM 54B → V15 → MT),
**Thể tích** (12 loại hình, có tính lượng chất lỏng theo chiều cao), **Lịch sử** và **Hướng dẫn**.

## Cấu trúc
| Thư mục / file | Nội dung |
|---|---|
| `src/tanks.js` | Bảng tra các két (số hóa từ bảng nhà máy). **Thêm két mới ở đây.** |
| `src/engine.js` | Lõi tính toán: nội suy, VCF 54B, WCF, khối lượng |
| `src/shapes.js` | Công thức thể tích 12 loại hình |
| `src/app.html` | Giao diện |
| `test/` | 23 test kiểm tra độ chính xác (`npm test`) |
| `build.js` | Ghép thành `www/index.html` (1 file) |
| `android/` | Project Android (Capacitor 8, Android 7.0 trở lên) |
| `.github/workflows/build-apk.yml` | GitHub tự build APK |

## Cách 1 – Build APK bằng GitHub (không cần cài gì trên máy)
1. Tạo repo mới trên github.com (có thể để Private).
2. Upload toàn bộ thư mục này lên repo, nhánh `main`. Có thể kéo thả trên web
   (Add file → Upload files), giữ nguyên cả thư mục ẩn `.github`.
3. Vào tab **Actions**, chờ job "Build APK" chạy xong (khoảng 3–5 phút).
4. Vào **Releases** để tải `TinhDau-v1.0.x.apk`, mở bằng điện thoại để cài
   (cho phép "Cài ứng dụng không rõ nguồn gốc").

Mỗi lần sửa code và push, GitHub tự build ra một bản APK mới.

## Cách 2 – Build trên Windows bằng Android Studio
1. Cài Node.js 22 và Android Studio (có kèm JDK 21).
2. Trong thư mục này chạy:
   ```
   npm install
   npm test
   npm run android:sync
   npx cap open android
   ```
3. Trong Android Studio: Build → Build App Bundle(s) / APK(s) → Build APK(s).

## Thêm két mới
Trong `src/tanks.js`, thêm một khối với `id`, `name`, `product` ("FO" hoặc "DO") và `rows`
theo đúng thứ tự cột của bảng tra: `[Sounding, Capacity, LCG, TCG, VCG, FSM]`.
Chạy `npm test` để kiểm tra bảng (sounding và dung tích phải tăng dần), rồi build lại.

## Ghi chú nghiệp vụ
- **Mốc đo:** cộng vào số đọc thước để ra sounding theo bảng. Bảng F.O.T (P) bắt đầu từ 1.250 m.
- **Hiệu chỉnh (m):** nhập tay cho trim/list ở mỗi lần đo.
- App không ngoại suy: nếu sounding nằm ngoài phạm vi bảng, app sẽ báo lỗi.
- APK được ký bằng **khóa cố định** (`android/app/release.p12.enc`, mã hóa AES-256). GitHub Actions giải mã bằng secret
  `KEYSTORE_PASSWORD`, nên các bản sau cài đè được lên bản cũ mà không mất dữ liệu.
  Giữ kỹ bản sao lưu khóa + mật khẩu: mất khóa thì bản sau buộc phải gỡ app cũ.

## Icon & màn hình khởi động
- Icon riêng của app (máy chính tàu 3 xi-lanh + giọt dầu): `resources/icon-foreground.svg`, bản 512px: `resources/icon-512.png`.
- Đã tạo sẵn đủ cỡ cho Android trong `android/app/src/main/res/mipmap-*` (icon thường, icon tròn, adaptive icon nền #0B2A4A)
  và màn hình khởi động `drawable*/splash.png`.
- Muốn đổi icon: thay các file PNG trong `mipmap-*` cùng tên, cùng kích thước
  (hoặc trong Android Studio: chuột phải `res` → New → Image Asset).
