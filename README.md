# HaGiangWiki

HaGiangWiki giúp hai người lên lịch khám phá Hà Giang, xem bản đồ và thời tiết, ghi chi tiêu, quyết toán và chuẩn bị hành trang riêng. Ứng dụng dùng React, Vite và Tailwind ở frontend, Express và Prisma 6 ở backend, PostgreSQL để lưu dữ liệu.

## Chạy cục bộ

1. Cài Node.js 22.12 trở lên, npm 10 trở lên và PostgreSQL. Dự án đã được kiểm thử với PostgreSQL 18.
2. Tạo database `hagiangwiki` trên PostgreSQL cục bộ. Có thể chạy `CREATE DATABASE hagiangwiki;` từ pgAdmin hoặc `psql` khi đang kết nối vào database `postgres`.
3. Sao chép `backend/.env.example` thành `backend/.env`, rồi cập nhật tài khoản và mật khẩu PostgreSQL trong `DATABASE_URL`. Tài khoản chạy `prisma migrate dev` cần quyền tạo shadow database.
4. Chạy từ thư mục gốc của repo.

```sh
npm ci
npm run db:migrate --workspace backend
npm run db:seed --workspace backend
npm run db:verify --workspace backend
npm run dev
```

Mở [trang chủ cục bộ](http://localhost:5173). Vite chuyển `/api/*` sang cổng 5000. Kiểm tra API tại [đường dẫn health cục bộ](http://localhost:5000/api/health). Muốn thử hai phiên trên cùng máy, dùng hai hồ sơ trình duyệt độc lập. Muốn thử mất mạng và mở lại lịch, dùng bản build qua HTTPS hoặc `localhost` để trình duyệt đăng ký Service Worker.

| Biến | Cách dùng |
| --- | --- |
| `DATABASE_URL` | Bắt buộc. URL PostgreSQL của môi trường tương ứng. URL-encode ký tự đặc biệt trong mật khẩu. |
| `PORT` | Backend mặc định 5000. Nếu đổi cổng cục bộ, cập nhật cả đích proxy trong `frontend/vite.config.ts`. Render cung cấp cổng cho dịch vụ. |
| `CLIENT_URL` | Origin đầy đủ của frontend, mặc định `http://localhost:5173`. Backend dùng để tạo link mời và cấu hình CORS. |
| `NODE_ENV` | Đặt `production` trên Render để bật cờ `Secure` của cookie. Môi trường cục bộ dùng HTTP có thể bỏ trống. |

Migration áp dụng từ các tệp trong `backend/prisma/migrations/`. Seed thêm hoặc cập nhật lịch trình Hà Giang mẫu, nên dùng seed ở máy phát triển hoặc môi trường QA. Hướng dẫn PostgreSQL, Studio và dữ liệu mẫu có trong [tài liệu cơ sở dữ liệu](docs/DATABASE.md).

## Luồng sử dụng

1. Từ trang chủ `/`, tạo chuyến trống hoặc sao chép lịch trình mẫu. Mở danh sách thành viên, mời bạn đồng hành bằng mã 6 ký tự hoặc link.
2. Lưu địa điểm trong **Kho tạm**, rồi xếp vào từng ngày. Trong tab **Bản đồ**, xem ghim GPS và thông tin tuyến khi có dữ liệu.
3. Mở **Chi tiêu** để ghi tiền và chuyển trả. Khi mất mạng, vẫn có thể xem lịch đã lưu và thêm khoản chi vào hàng đợi trên thiết bị. Kết nối lại để đồng bộ.
4. Mở **Hành lý** để quản lý danh sách riêng. Muốn tải tệp JSON, mở **Cài đặt chuyến đi** → **Xuất bản sao lưu (.json)**. Muốn nhập tệp, mở màn hình tạo chuyến → **Khôi phục từ file sao lưu (.json)**. Chuyến khôi phục có một chủ chuyến đang hoạt động là người nhập và giữ sổ công nợ theo quy tắc tại [tài liệu API](docs/API_AUTH.md#xuất-và-khôi-phục-bản-sao-lưu).

## Kiểm thử và build

Chạy từ thư mục gốc sau khi áp dụng migration vào PostgreSQL cục bộ. Các bộ `auth`, `stops`, `expenses`, `packing`, `external` và `backup` dùng HTTP và PostgreSQL. Các bộ còn lại chạy từ mã frontend và không cần API đang mở.

```sh
npm run typecheck
npm run test:auth
npm run test:stops
npm run test:expenses
npm run test:packing
npm run test:external
npm run test:backup
npm run test:sync
npm run test:expense-ui
npm run test:packing-ui
npm run test:landing
npm run test:offline
npm run build --workspace frontend
npm run build --workspace backend
```

`npm run build` chạy cả hai bản build. Đầu ra nằm ở `frontend/dist` và `backend/dist`. Khởi động API đã build bằng `npm run start --workspace backend`. Trên Windows, nếu Prisma báo lỗi tệp engine đang được sử dụng, dừng tiến trình dev/test backend của bạn rồi chạy lại lệnh build.

Kết quả Tuần 6 trên PostgreSQL cục bộ là 156 lượt kiểm thử đạt theo tổng kết của 11 bộ, cùng typecheck, cả hai bản build và 13 kiểm tra ràng buộc trong `db:verify`.

## Nghiệm thu và phát hành

- [Bài kiểm thử trọn luồng trên hai điện thoại](docs/KIEM_THU_THU_CONG.md#bài-m3--nghiệm-thu-mvp-trên-hai-điện-thoại)
- [Cấu hình phát hành, kiểm tra sau deploy và rollback](docs/QUY_TRINH_DU_AN.md#kiểm-tra-sau-deploy-và-rollback)
- [Quy trình Git và bàn giao nhánh](docs/GIT_WORKFLOW.md)
- [API xác thực, chuyến đi, lời mời và sao lưu](docs/API_AUTH.md), [API chi tiêu](docs/API_EXPENSES.md), [API điểm dừng](docs/API_STOPS.md), [API hành lý](docs/API_PACKING.md)
- [Giao diện và đồng bộ ngoại tuyến](docs/FRONTEND.md)
