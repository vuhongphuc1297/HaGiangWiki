# HaGiangWiki — Quy trình thực hiện dự án

> Kế hoạch xây dựng ứng dụng lập lịch trình, bản đồ và quản lý chi tiêu du lịch dành cho hai người.

- **Ngày cập nhật:** 29/11/2026.
- **Thư mục dự án:** `D:\Dev\HaGiangWiki`.
- **Trạng thái:** đã hoàn thành MVP Tuần 5 trên nhánh tính năng. Đạt **148/148 kiểm thử tự động** và nghiệm thu ngoại tuyến trên Chrome với PostgreSQL cục bộ. Nghiệm thu trên hai điện thoại thật và môi trường triển khai thuộc bước tiếp theo.
- **Khung thời gian tham khảo:** 6 tuần cho 1 lập trình viên làm toàn thời gian.
- **Cách sử dụng:** thực hiện theo thứ tự phụ thuộc; chỉ đánh dấu hoàn thành khi đạt tiêu chí nghiệm thu, không chỉ khi đã viết xong giao diện.

## 1. Mục tiêu của bản MVP

Hai người có thể cùng chuẩn bị và sử dụng một chuyến đi qua luồng:

**Tạo chuyến đi → Gom địa điểm → Xếp lịch → Xem bản đồ → Ghi chi tiêu → Quyết toán.**

### Trong phạm vi

- Tạo và cấu hình chuyến đi; cấp và thu hồi quyền truy cập cho người đồng hành.
- Kho địa điểm chưa xếp lịch, lịch trình theo ngày và thứ tự điểm dừng.
- Giao diện ưu tiên điện thoại, có chuyển đổi giữa bản đồ và danh sách.
- Một kiểu bản đồ địa lý, thời tiết cơ bản và ước tính quãng đường/thời gian di chuyển.
- Thêm, sửa, xóa khoản chi; ba kiểu chia tiền; số dư công nợ và ghi nhận chuyển trả.
- Checklist hành lý cá nhân riêng tư cho từng người (điều chỉnh phạm vi tại Tuần 3: bỏ đồ chung, mỗi người quản lý balo độc lập).
- Xem lịch trình đã tải khi mất mạng; thêm khoản chi vào hàng đợi để đồng bộ khi có mạng.
- Trạng thái lưu dữ liệu rõ ràng; xuất hoặc sao lưu dữ liệu chuyến đi.

### Sau MVP

- Bản đồ ảnh tùy chỉnh và cơ chế hiệu chỉnh tọa độ trên ảnh.
- Tự động gợi ý hành lý theo số ngày và phương tiện.
- Trình bày thời tiết nâng cao cho nhiều khu vực.
- Hiệu ứng, hình ảnh và bố cục Editorial hoàn chỉnh.
- Nhóm nhiều hơn hai người, nhiều loại tiền và các tỷ lệ chia tiền khác.

## 2. Nguyên tắc thực hiện

1. Hoàn thiện từng luồng từ giao diện đến cơ sở dữ liệu, tránh để phần lưu trữ đến cuối dự án.
2. Có môi trường triển khai thử từ tuần 1 và kiểm tra trên hai điện thoại từ tuần 2.
3. Thiết kế quyền truy cập, version dữ liệu và chống gửi trùng ngay từ nền móng.
4. Kiểm thử logic tiền và các thao tác có thể gây mất dữ liệu trong từng giai đoạn.
5. Khi mất mạng hoặc dịch vụ bên ngoài lỗi, việc xem lịch đã lưu và ghi chi tiêu vẫn có phương án xử lý.
6. Chi phí 0 đồng là mục tiêu trong giới hạn sử dụng; kiểm tra điều kiện dịch vụ trước khi chọn nhà cung cấp.
7. Lịch 6 tuần là ước tính, không phải cam kết thời hạn; điều chỉnh theo kết quả nghiệm thu và thời gian thực tế.

## 3. Các quyết định cần chốt trong tuần 1

| Nội dung | Kết quả cần xác định |
| --- | --- |
| Truy cập chuyến đi | Cách mời người đồng hành, xác thực yêu cầu sửa dữ liệu và thu hồi quyền. Không dùng riêng ID chuyến đi làm bằng chứng cấp quyền. |
| Ngày và giờ | Ngày khởi hành, múi giờ chuyến đi và cách lưu giờ đến/rời địa điểm. |
| Ngân sách | Tính cho cả hai hay từng người; có bao gồm khoản cá nhân không; có cộng dự toán địa điểm trong kho tạm không. |
| Tiền lẻ | Đơn vị tiền, cách chia số lẻ và làm tròn; dùng cùng quy tắc ở backend, giao diện và kiểm thử. |
| Chuyển trả | Ghi nhận thanh toán công nợ riêng với chi tiêu, cách sửa/hủy và cách tính số còn nợ. |
| Thay đổi số ngày | Cách xử lý điểm dừng thuộc những ngày bị bỏ, tránh làm mất dữ liệu âm thầm. |
| Địa điểm thiếu GPS | Cho phép lưu địa điểm chưa có tọa độ; không gọi định tuyến/thời tiết bằng tọa độ giả định. |
| Ngoại tuyến | MVP hỗ trợ đọc lịch đã tải và thêm khoản chi; sửa lịch trình cần kết nối mạng. |
| Dịch vụ và phiên bản | Chốt phiên bản công nghệ, nhà cung cấp, giới hạn miễn phí và cấu hình triển khai. |

## 4. Roadmap tổng thể

```mermaid
flowchart TD
    A["Tuần 1 · Nền móng<br/>Phạm vi, dữ liệu, quyền truy cập"]
    B["Tuần 2 · Lập kế hoạch<br/>Kho địa điểm và lịch trình"]
    C["Tuần 3 · Quản lý tiền<br/>Chi tiêu, công nợ và hành lý"]
    D["Tuần 4 · Khám phá<br/>Bản đồ và thời tiết"]
    E["Tuần 5 · Sử dụng khi di chuyển<br/>Ngoại tuyến và đồng bộ"]
    F["Tuần 6 · Hoàn thiện<br/>Kiểm thử thực tế và phát hành"]
    G["Mục tiêu · MVP sử dụng được<br/>cho chuyến đi của hai người"]
    H["Sau MVP<br/>Bản đồ ảnh, gợi ý hành lý<br/>và hoàn thiện giao diện"]

    A --> B
    B -->|"M1 · Hai thiết bị cùng lập lịch"| C
    C -->|"M2 · Công nợ tính chính xác"| D
    D --> E
    E --> F
    F -->|"M3 · Vượt qua kiểm thử chuyến đi"| G
    G -.-> H
```

## 5. Công việc và nghiệm thu từng giai đoạn

### Tuần 1 — Chốt phạm vi và dựng nền móng

**Công việc**

- [ ] Chốt các quyết định nghiệp vụ tại mục 3 và phác thảo các màn hình điện thoại chính.
- [ ] Chốt phiên bản công nghệ; định hướng ban đầu là React + Vite + Tailwind, Node.js + Express, Prisma + PostgreSQL.
- [ ] Tạo cấu trúc frontend/backend, cấu hình môi trường mẫu và hướng dẫn chạy cục bộ.
- [ ] Hoàn thiện các mô hình Trip, Stop, Expense, PackingItem; thiết kế thêm dữ liệu quyền truy cập và thanh toán công nợ.
- [ ] Bổ sung ngày khởi hành, quy tắc validation, chỉ mục và ràng buộc quan hệ cần thiết.
- [ ] Bảo đảm khoản chi và điểm dừng được liên kết thuộc cùng một chuyến đi.
- [ ] Thiết kế ID do client tạo, khóa chống gửi trùng và kiểm tra version cho thao tác ghi.
- [ ] Xây dựng luồng tạo/mở chuyến đi, mời người đồng hành và thu hồi quyền.
- [ ] Triển khai môi trường thử với dữ liệu mẫu Hà Giang.

**Nghiệm thu:** mở được bản triển khai thử trên điện thoại; tạo và tải lại được chuyến đi; yêu cầu sửa từ người không có quyền bị từ chối. Không đưa thông tin bí mật vào mã nguồn hoặc tài liệu công khai.

### Tuần 2 — Kho địa điểm và lịch trình dùng chung

**Công việc**

- [x] Thêm, sửa, xóa địa điểm; lưu kho tạm với `day = 0`.
- [x] Chuyển địa điểm vào ngày, chuyển giữa các ngày và đổi thứ tự trong ngày.
- [x] Cập nhật thứ tự theo transaction; đánh số nhãn hiển thị liên tục từ 01.
- [x] Hiển thị lịch trình, giờ, ghi chú (gồm thông tin đặt chỗ) và dự toán tại điểm dừng.
- [x] Cập nhật cấu hình chuyến đi và xử lý giảm số ngày theo quy tắc đã chốt.
- [x] Bổ sung trạng thái tải, dữ liệu trống, lỗi lưu và dữ liệu đã thay đổi trên thiết bị khác.
- [x] Làm mới dữ liệu thủ công/ngầm khi quay lại; phát hiện cập nhật dựa trên version cũ, đã kiểm tra bằng hai phiên trình duyệt độc lập.
- [x] Bổ sung Bước 2.4: nút thành viên trên TopBar, danh sách ACTIVE có vai trò/nhãn Bạn, ô chờ và lối vào luồng mời 48 giờ; nghiệm thu một người → hai người qua hai phiên độc lập.

**Mốc M1:** hai thiết bị cùng thêm/sửa/xếp điểm dừng; tải lại vẫn đúng dữ liệu; thay đổi thứ tự không làm mất hoặc trùng điểm; quyền truy cập được áp dụng cho mọi thao tác.

**Kết quả Bước 2.3:** OWNER sửa cấu hình và giảm 3 → 2 ngày, hai điểm Ngày 3 chuyển vào Kho tạm; MEMBER chỉ xem cấu hình, làm mới thấy thay đổi. Hai tài khoản cùng thêm/xếp/đổi thứ tự rồi F5 giữ đúng dữ liệu; xung đột 409 ở chuyến/điểm dừng giữ bản nháp và có nút làm mới. Đạt typecheck/build và 64 kiểm tra tự động (30 auth, 25 stops, 9 sync). Chi tiết, ảnh và giới hạn nghiệm thu tại [FRONTEND.md](FRONTEND.md#cấu-hình-chuyến-đi-và-đồng-bộ-hai-người-bước-23). Chưa coi mô phỏng là nghiệm thu thực địa trên hai điện thoại.

### Tuần 3 — Chi tiêu, công nợ và checklist

**Công việc**

- [x] Thêm, sửa, xóa chi tiêu, có thể gắn với điểm dừng hoặc chỉ gắn với chuyến đi (gồm nút ghi nhanh từ thẻ điểm dừng trên Lịch trình).
- [x] Hỗ trợ người trả A/B và ba kiểu `EQUAL`, `FOR_OTHER`, `PERSONAL`.
- [x] Hiển thị dự toán, thực chi và chênh lệch theo quy tắc ngân sách đã thống nhất (cảnh báo >80% vàng, >100% đỏ).
- [x] Tính công nợ bằng `BigInt`, xử lý tiền lẻ chính xác từng đồng và trạng thái không còn nợ.
- [x] Ghi nhận chuyển trả bằng dữ liệu thanh toán riêng (`SettlementTransfer`); tính số dư còn lại và không cộng vào tổng chi.
- [x] Áp dụng chống gửi trùng (`Idempotency-Key`) và kiểm tra version (`409`) ngay từ API ghi chi tiêu, chuyển trả và hành trang.
- [x] Làm checklist hành trang cá nhân riêng tư cho từng người (điều chỉnh phạm vi theo yêu cầu chủ dự án: bỏ phần đồ chung; lọc cứng theo chủ sở hữu ở backend để A/B không thấy hoặc tác động đồ của nhau, kèm gợi ý 7 món phượt Hà Giang).
- [x] Kiểm thử phép tính công nợ, sửa/xóa giao dịch, thao tác gửi lại yêu cầu và tính riêng tư hành trang.

**Mốc M2:** các tình huống chia tiền cho kết quả đúng; sửa/xóa cập nhật đúng số dư; chuyển trả giảm đúng số còn nợ; gửi lại cùng giao dịch không tạo bản sao.

**Ví dụ đối chiếu:** A trả 600.000đ chia đôi, B trả 200.000đ chia đôi, A trả hộ B 100.000đ ⇒ B nợ A 300.000đ. Nếu B đã chuyển trả A 100.000đ thì số còn nợ là 200.000đ. Khoản cá nhân không làm thay đổi công nợ giữa hai người.

**Kết quả Tuần 3 (Bước 3.1–3.3):** hoàn thiện sổ chi tiêu, quyết toán công nợ hai người và hành trang cá nhân riêng tư mà không sửa đổi schema/migration. Đối chiếu hai phiên cookie độc lập đạt đúng kịch bản chuẩn 300k → 200k → 300k → 200k, ghi nhanh từ điểm dừng, xung đột 409, và xác nhận A/B không thấy hay sửa được hành trang của nhau. Đạt `typecheck`, `build` frontend và 108/108 kiểm thử tự động (auth 30, stops 25, sync 9, expenses 17, expense-ui 3, packing 15, packing-ui 9). Chi tiết tại [API_EXPENSES.md](API_EXPENSES.md), [FRONTEND_EXPENSES.md](FRONTEND_EXPENSES.md), [API_PACKING.md](API_PACKING.md) và [FRONTEND_PACKING.md](FRONTEND_PACKING.md). Chưa coi mô phỏng trình duyệt là nghiệm thu thực địa trên hai điện thoại vật lý.

### Tuần 4 — Bản đồ địa lý và thời tiết cơ bản

**Công việc**

- [ ] Làm một bản đồ địa lý với ghim điểm dừng, lọc theo ngày và chọn điểm trên danh sách/bản đồ.
- [ ] Tạo chuyển đổi Bản đồ/Danh sách phù hợp điện thoại.
- [ ] Nhập hoặc chọn GPS thực; hiển thị rõ địa điểm chưa có tọa độ.
- [ ] Tích hợp ước tính quãng đường/thời gian giữa các điểm, theo cấu hình phương tiện phù hợp.
- [ ] Tích hợp thời tiết hiện tại hoặc dự báo ngày đến khi nguồn dữ liệu hỗ trợ.
- [ ] Hiển thị nguồn, thời điểm dữ liệu và trạng thái không có dự báo cho ngày được chọn.
- [ ] Thêm cache có thời hạn, timeout, giới hạn gọi lại và phương án khi API lỗi.

**Nghiệm thu:** ghim khớp địa điểm; không dùng tọa độ giả cho điểm còn thiếu GPS; phân biệt dữ liệu thời tiết hiện tại với dự báo; lỗi dịch vụ ngoài không chặn lập lịch và ghi tiền.

### Tuần 5 — Ngoại tuyến và đồng bộ an toàn

**Công việc**

- [x] Cache App Shell và lưu lịch trình, sổ chi tiêu đã tải trong IndexedDB theo tài khoản/chuyến đi, kèm thời điểm lưu.
- [x] Lưu bền vững khoản chi mới và giữ nguyên khóa chống trùng khi đóng/mở ứng dụng.
- [x] Gửi hàng đợi tuần tự khi có mạng, quay lại ứng dụng hoặc chọn Đồng bộ ngay.
- [x] Hiển thị Đang lưu, Đang đồng bộ, Ngoại tuyến, Chờ đồng bộ, Cần kiểm tra và Đã lưu.
- [x] Gửi lại bằng đúng khóa khi phản hồi bị mất sau khi máy chủ ghi, kể cả sau mốc 24 giờ.
- [x] Dừng tự gửi khoản lỗi truy cập hoặc gắn điểm dừng đã xóa. Chặn các chỉnh sửa cần kết nối và giữ kiểm tra xung đột version khi có mạng.
- [x] Mô phỏng mất mạng và mở lại bản build trên Chrome, cùng các ca gửi đồng thời và thu hồi quyền trong kiểm thử tự động.
- [ ] Nghiệm thu ngoại tuyến và đồng bộ trên hai điện thoại thật.

**Nghiệm thu:** mất mạng vẫn đọc được lịch đã tải và thêm khoản chi chờ gửi; mở lại ứng dụng không mất hàng đợi; có mạng lại thì mỗi khoản được ghi đúng một lần. Không báo Đã lưu khi server chưa xác nhận và không ghi đè xung đột âm thầm.

### Tuần 6 — Hoàn thiện MVP, sao lưu và chuẩn bị phát hành

**Công việc**

- [x] Thêm xuất và khôi phục JSON phiên bản 1, bảo toàn tiền nguyên đồng và hành trang riêng của người xuất.
- [x] Bổ sung kịch bản tự động cho quyền truy cập, thu hồi, cách ly dữ liệu, công nợ khi khôi phục và lỗi dịch vụ ngoài.
- [x] Hoàn thiện README, cấu hình môi trường mẫu, bài nghiệm thu và hướng dẫn kiểm tra sau deploy, rollback.
- [ ] Chạy [Bài M3 trên hai điện thoại thật](KIEM_THU_THU_CONG.md#bài-m3--nghiệm-thu-mvp-trên-hai-điện-thoại). Ghi kết quả chức năng, thao tác chạm, trạng thái lỗi và thời gian tải.
- [ ] Xác nhận giới hạn dịch vụ ngoài và chạy bộ kiểm tra nhanh trên môi trường phát hành sau khi chủ dự án deploy.

**Mốc M3:** hoàn thành chuyến đi giả lập từ tạo lịch đến quyết toán, thu hồi quyền và khôi phục, bao gồm mất mạng và lỗi dịch vụ ngoài. Chốt mốc sau khi hai điện thoại đạt các bước tại mục 7 và bộ kiểm tra sau deploy đạt. Lỗi truy cập trái phép, mất dữ liệu, ghi trùng hoặc tính sai tiền phải được xử lý trước phát hành.

## 6. Quy trình cho mỗi hạng mục

1. **Xác định kết quả:** ghi hành vi mong muốn, dữ liệu đầu vào, trường hợp lỗi và tiêu chí nghiệm thu.
2. **Kiểm tra phụ thuộc:** xác định thay đổi schema, API, quyền truy cập và ảnh hưởng đến dữ liệu cũ.
3. **Triển khai:** hoàn thiện từ lưu trữ/API đến giao diện và trạng thái lưu dữ liệu.
4. **Xác minh:** kiểm tra luồng chính và trường hợp biên; tự động hóa các kiểm thử nghiệp vụ hoặc rủi ro dữ liệu quan trọng.
5. **Thử trên môi trường triển khai:** kiểm tra bằng dữ liệu mẫu; dùng hai thiết bị khi có chức năng dùng chung.
6. **Ghi nhận:** cập nhật tiến độ, lỗi còn tồn tại và quyết định thay đổi phạm vi.

Một hạng mục chỉ hoàn thành khi dữ liệu được lưu đúng, quyền truy cập được kiểm tra, lỗi liên quan được xử lý và tiêu chí nghiệm thu đã đạt. Việc đánh dấu hoàn thành phải dựa trên kết quả kiểm tra thực tế.

## 7. Kịch bản nghiệm thu xuyên suốt

- [x] A tạo chuyến đi 3 ngày, cấp quyền cho B; B mở được trong phiên cookie độc lập (mô phỏng thiết bị khác).
- [x] A thêm địa điểm vào kho tạm, B xếp vào ngày 1; cả hai tải lại vẫn thấy đúng lịch.
- [x] Hai người cập nhật cùng một dữ liệu; ứng dụng phát hiện và xử lý xung đột theo quy tắc đã chốt.
- [x] Đổi thứ tự điểm dừng và giảm số ngày không làm mất dữ liệu âm thầm.
- [x] Thêm khoản chi với đủ ba kiểu chia, sửa/xóa khoản chi và kiểm tra số dư.
- [x] Kiểm tra tình huống tiền lẻ, số dư bằng 0 và ghi nhận chuyển trả một phần/toàn bộ.
- [x] Kiểm tra khoản chi không thể gắn điểm dừng thuộc chuyến khác.
- [x] Trên Chrome, ngắt mạng, đọc lịch đã tải, thêm khoản chi rồi đóng/mở lại ứng dụng.
- [x] Kết nối lại và gửi lại yêu cầu; mỗi khoản chi chỉ xuất hiện một lần.
- [x] `test:external` mô phỏng Open-Meteo lỗi và OSRM hết thời gian chờ. Tạo điểm dừng và ghi chi tiêu vẫn thành công.
- [x] `test:backup` xác minh A thu hồi quyền của B và server từ chối yêu cầu ghi tiếp theo của B.
- [x] `test:backup` xác minh dữ liệu hành lý riêng, trạng thái thành viên, tiền, tham chiếu và idempotency qua xuất và khôi phục.
- [ ] Chạy trọn luồng trên hai điện thoại thật, gồm thao tác thu hồi quyền, tải bản sao lưu và chọn tệp để khôi phục. [Bài M3](KIEM_THU_THU_CONG.md#bài-m3--nghiệm-thu-mvp-trên-hai-điện-thoại).

## 8. Theo dõi tiến độ và điều chỉnh phạm vi

| Hạng mục | Trạng thái hiện tại | Bằng chứng để cập nhật |
| --- | --- | --- |
| Thư mục dự án | Đã tạo | Có thư mục `HaGiangWiki`. |
| Tài liệu tổng quan dự án | Đã tạo | Có tệp `README.md`. |
| Tài liệu quy trình | Đã tạo | Có tệp `QUY_TRINH_DU_AN.md`. |
| Tuần 1 | Đã có nền móng cục bộ; còn nghiệm thu triển khai | Prisma/PostgreSQL, session, lời mời, quyền và kiểm thử HTTP; hướng dẫn tại DATABASE.md, FRONTEND.md. |
| Tuần 2 / M1 | Đạt mô phỏng hai phiên; chờ hai điện thoại thật | Bước 2.1–2.4; CRUD/xếp lịch, co ngày không mất dữ liệu, OWNER/MEMBER, 409, refresh, danh sách thành viên và mời từ TopBar; 64 test pass và ảnh nghiệm thu cục bộ. |
| Tuần 3 / M2 | Đạt mô phỏng hai phiên; chờ hai điện thoại thật | Bước 3.1–3.3; Expense/Settlement BigInt, 3 kiểu chia, chuyển trả, hành trang cá nhân riêng tư (bỏ đồ chung theo quyết định chủ dự án); 108 test pass và ảnh nghiệm thu cục bộ. |
| Tuần 4 | Đã hoàn thành bản đồ và thời tiết | Bản đồ Leaflet, định tuyến OSRM, thời tiết Open-Meteo và phương án khi dịch vụ ngoài lỗi. |
| Bước 4.3 | Đã tích hợp vào `dev` | Danh mục hành trang, trang đầu, mã mời 6 ký tự và xóa chuyến. |
| Tuần 5 | Đã tích hợp vào `dev`, chờ nghiệm thu thiết bị thật. | 11 ca `test:offline`, 18 ca `test:expenses`, 148 kiểm thử ở Tuần 5. Chrome xác minh mở lại khi mất mạng, lưu hàng đợi và replay `X-Cache: HIT`. |
| Tuần 6 / M3 | Đã hoàn thiện mã trên `feature/backup-and-release`. Chờ nghiệm thu trên hai điện thoại và kiểm tra sau deploy. | 156 lượt kiểm thử đạt theo tổng kết của 11 bộ, gồm 6 từ `test:backup` và 12 từ `test:external`. Typecheck, hai bản build và 13 kiểm tra `db:verify` đạt. Chromium với hai phiên riêng kiểm tra thu hồi, tải đúng dữ liệu, từ chối phản hồi xuất thiếu dữ liệu và thử lại khôi phục mà không tạo bản sao. [Bài M3](KIEM_THU_THU_CONG.md#bài-m3--nghiệm-thu-mvp-trên-hai-điện-thoại). |

Khi chậm tiến độ, giảm mức hoàn thiện hình thức, lùi tính năng nâng cao và có thể lùi checklist nếu phần chi tiêu cần thêm thời gian. Giữ ưu tiên cho quyền truy cập, lưu dữ liệu, công nợ chính xác và sử dụng được trên hai điện thoại. Sau mỗi tuần, cập nhật trạng thái, bằng chứng nghiệm thu và thời gian dự kiến còn lại vào tài liệu này.

## Kiểm tra sau deploy và rollback

Chủ dự án thực hiện phát hành sau khi nghiệm thu và merge theo [quy trình Git](GIT_WORKFLOW.md). Trước khi đưa bản mới lên production, ghi lại SHA của bản hiện tại, ID deploy thành công trên Cloudflare Pages và Render, cùng tên nhánh Neon. Xem thời hạn lưu lịch sử của nhánh Neon trong Console để biết có thể khôi phục tới thời điểm nào. [Neon History window](https://neon.com/docs/postgres/backup-restore/history-window).

### Cấu hình và thứ tự phát hành

| Thành phần | Cấu hình theo repo |
| --- | --- |
| Render | Root Directory là gốc repo để dùng `package-lock.json` và workspaces. Build `npm ci --include=dev && npm run build --workspace backend`, start `npm run start --workspace backend`, health check `/api/health`. Chọn Node 22.12 trở lên. Đặt `NODE_ENV=production`, `CLIENT_URL` theo origin HTTPS của Pages và `DATABASE_URL` của Neon. Để Render cấp `PORT`. |
| Cloudflare Pages | Root Directory là gốc repo. Dùng `npm ci --include=dev && npm run build --workspace frontend` với output `frontend/dist` và Node 22.12 trở lên. Pages Functions đọc `functions/api/[[path]].js` tại gốc repo. Kiểm tra `sw.js` và `sw-assets.js` từ cùng bản build. |
| Neon | Dùng database đúng môi trường, với kết nối TLS theo URL Neon cung cấp. Từ checkout của SHA định phát hành, kiểm tra `npm exec --workspace backend -- prisma migrate status` với `DATABASE_URL` kết nối trực tiếp của nhánh cần kiểm tra. Nếu còn migration, chạy `npm exec --workspace backend -- prisma migrate deploy` với cùng kết nối trực tiếp trước khi đưa API mới vào phục vụ. Nếu đã cập nhật tới dev trước Tuần 6 thì bản này không thêm migration. Nếu triển khai từ bản cũ hơn, kiểm tra đã có migration danh mục chi tiêu `20261129000000_expense_categories`. |

- Bản thử trước merge dùng API cùng SHA trên Render QA và database QA riêng. Proxy Pages hiện đặt đích cố định là `hagiangwiki-api.onrender.com`, nên Pages Preview mặc định vẫn gửi request API sang Render production. Dùng một checkout QA để trỏ Function đến Render QA, hoặc dùng bản build cục bộ sau reverse proxy HTTPS như [Bài M3](KIEM_THU_THU_CONG.md#bài-m3--nghiệm-thu-mvp-trên-hai-điện-thoại). Đối chiếu tên nhánh Neon và `CLIENT_URL` trước khi tạo dữ liệu QA.
- Kiểm tra trạng thái migration trước, rồi triển khai backend Render. Khi Render báo live và health đạt, mới đưa bản Pages cùng SHA lên production. Nếu cả hai dịch vụ tự deploy theo `main`, điều phối lần deploy này để frontend chỉ cập nhật sau backend. [Render Monorepo Support](https://render.com/docs/monorepo-support), [Render Deploys](https://render.com/docs/deploys), [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/get-started/).
- Open-Meteo Open-Access có giới hạn 10.000 lượt/ngày và dùng cho mục đích phi thương mại. Máy chủ OSRM công cộng phục vụ theo khả năng và có thể chặn tải quá mức. Backend cache thời tiết 30 phút, định tuyến 24 giờ và chờ mỗi request nguồn ngoài tối đa 5 giây. Trên bản phát hành, thử một tuyến có hai điểm GPS, đọc dự báo và kiểm tra fallback khi nguồn ngoài không trả lời. [Open-Meteo Pricing](https://open-meteo.com/en/pricing), [OSRM API usage policy](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy).

### Kiểm tra nhanh trên bản đang live

1. Mở trực tiếp `/api/health` trên Render và cùng đường dẫn qua Pages. Cả hai trả HTTP 200 và JSON có `status: "ok"`. Sau đó mở `/demo` và đọc lịch mẫu, hoặc tạo một chuyến QA, để xác nhận API thật sự truy cập được PostgreSQL.
2. Mở mới `/`, `/trip` và `/onboarding` qua domain Pages. Các đường dẫn tải SPA. Đăng ký phiên QA, tải lại trang và xác nhận ứng dụng vẫn nhận ra đúng người. Trình duyệt gửi cookie chỉ qua HTTPS. Mở link mời và xác nhận host khớp domain Pages.
3. Tạo một chuyến QA, mời bằng mã 6 ký tự và dùng hai phiên riêng để thử thêm điểm, thêm khoản chi, quyết toán và thu hồi quyền. Xuất tệp từ A và kiểm tra `Content-Type`, `Content-Disposition`, `Cache-Control: no-store`. Khôi phục và đối chiếu tiền, thứ tự điểm và hành lý.
4. Kiểm tra `/sw.js` và `/sw-assets.js` trả JavaScript và có `Cache-Control: no-cache`. Mở bản mới trong một hồ sơ sạch, rồi thử bằng hồ sơ đã dùng phiên bản trước. Đóng các tab cũ của ứng dụng để worker đang chờ có thể kích hoạt. Xác nhận mở lịch đã tải khi mất mạng và chỉ ghi một khoản chi khi kết nối lại.
5. Ghi SHA, thời điểm và kết quả vào ghi chú phát hành. Kiểm tra log Render và Pages đối với lỗi proxy 5xx hoặc migration. Lỗi quyền, trùng khoản chi, mất dữ liệu hoặc sai công nợ là lý do dừng phát hành và xử lý ngay.

### Quay về phiên bản trước

1. Xác định lỗi ở frontend, API hay dữ liệu. Ghi thời điểm phát hiện, deploy ID, mức ảnh hưởng và giữ log để đối chiếu. Tạm dừng lượt deploy tự động đang chờ nếu có thể tái triển khai bản lỗi.
2. **Cloudflare Pages.** Vào **Workers & Pages → dự án → Deployments**. Mở menu của bản production thành công trước đó, chọn **Rollback to this deployment** rồi xác nhận. Chọn bản có Pages Function trỏ đúng Render. [Cloudflare Pages Rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/).
3. **Render.** Nếu cần hạ API, đối chiếu bản cũ với schema và dữ liệu Neon hiện tại trên một nhánh kiểm tra. Bản cũ đếm thành viên `ACTIVE` khi phát lời mời, nên có thể thêm người thứ ba vào chuyến đã có công nợ với thành viên bị thu hồi và làm hỏng sổ quyết toán. Nếu kiểm tra thấy rủi ro này, ưu tiên sửa tiến để giữ kiểm tra số thành viên, hoặc tạm chặn tạo và sử dụng mã mời trong thời gian hạ API. Khi bản cũ tương thích, vào **Deploys → bản thành công trước đó → Rollback → Rollback to this deploy**. Kiểm tra biến môi trường của bản đích và đợi health check đạt. Dashboard Render sẽ tắt autodeploy sau rollback. Bật lại sau khi bản sửa đạt kiểm tra. [Render Rollbacks](https://render.com/docs/rollbacks).
4. **Neon.** Rollback Pages/Render giữ nguyên database. Khi cần phục hồi dữ liệu, dừng ghi và tạo nhánh kiểm tra ở timestamp hoặc LSN ngay trước sự cố trong cửa sổ lịch sử. So sánh với dữ liệu đang live, kiểm tra migration và chạy bản API đích với nhánh đó. Nếu cần phục hồi nhánh production, xác nhận phạm vi ảnh hưởng của các ghi nhận sau mốc chọn rồi dùng **Postgres database → Backup & Restore → Restore from history** trên Neon Console. Neon lưu trạng thái trước thao tác thành nhánh backup. Giữ nhánh này để đối chiếu và phục hồi các thay đổi mới hơn nếu cần. [Neon Instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore).
5. Chạy lại bộ kiểm tra nhanh tương ứng với tính năng của bản đích trên cả phiên mới và phiên từng chạy bản lỗi. Đóng tab cũ, mở lại để kích hoạt worker của bản đang live. Giữ dữ liệu trang trên thiết bị còn khoản chi chờ gửi để có thể đồng bộ sau khi API phục hồi. Chỉ mở lại ghi dữ liệu và autodeploy sau khi kiểm tra đạt.
