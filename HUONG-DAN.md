# Chạy Pre-loved ReFit trên máy khác

Thư mục này có đủ mã nguồn để Docker build và chạy bản demo ReFit. Lần chạy đầu, database tự nạp dữ liệu mẫu: tài khoản, tin đăng, combo, lịch hẹn kiểm định, đơn hàng, yêu cầu đổi trả và ảnh. Ngày tháng trong dữ liệu mẫu được tính theo ngày bạn chạy lần đầu.

## Cần có trên máy

- Docker Desktop (Windows hoặc macOS), hoặc Docker Engine có Compose v2 (Linux). Trên Windows, Docker Desktop cần bật WSL 2.
- Internet trong lần build đầu, để tải image nền và thư viện.
- Các cổng 8080, 8000 và 5435 chưa có chương trình khác dùng.

## Chạy lần đầu

1. Giải nén file zip.
2. Mở Terminal (Windows: PowerShell) trong thư mục `refit-demo`.
3. Chạy lệnh sau:

   ```bash
   docker compose up --build -d --wait
   ```

   Lần đầu mất khoảng 3 đến 10 phút. Lệnh kết thúc khi cả ba container `db`, `backend` và `frontend` đã sẵn sàng và dữ liệu mẫu đã nạp xong.
4. Mở http://localhost:8080.

Máy khác trong cùng mạng mở được bằng `http://<IP của máy này>:8080`.

## Tài khoản demo

Mọi tài khoản dùng mật khẩu `refit2026`. Đăng nhập tại http://localhost:8080/login.

| Tên đăng nhập | Vai trò | Tên |
| --- | --- | --- |
| `0912345678` | Người mua | Nguyễn Minh Anh |
| `0987654321` | Người bán | Trần Văn Bình |
| `admin@refit.vn` | Quản trị | Đặng Hải Yến |
| `mai.trinh@refit.vn` | Vận hành | Trịnh Mai |
| `huy.le@refit.vn` | Kiểm định viên | Lê Quang Huy |
| `an.bui@refit.vn` | Giao vận | Bùi An |

Khi đăng ký tài khoản mới, mã OTP là 6 chữ số bất kỳ.

## Dừng và chạy lại

Dừng, dữ liệu vẫn giữ:

```bash
docker compose stop
```

Chạy lại:

```bash
docker compose start
```

## Đưa dữ liệu về như ban đầu

Lệnh này xóa mọi dữ liệu đã thay đổi trong lúc demo, rồi nạp lại dữ liệu mẫu:

```bash
docker compose down -v
docker compose up --build -d --wait
```

## Khi gặp lỗi

- **`port is already allocated`:** một chương trình khác đang dùng cổng đó. Mở `docker-compose.yml` và đổi số bên trái dấu hai chấm. Ví dụ, đổi `"8080:80"` thành `"9090:80"`, rồi mở http://localhost:9090.
- **`unknown flag: --wait`:** Docker Compose trên máy đã cũ. Cập nhật Docker, hoặc bỏ `--wait`, đợi khoảng một phút rồi mở trang.
- **Xem log:** chạy `docker compose logs backend`.
