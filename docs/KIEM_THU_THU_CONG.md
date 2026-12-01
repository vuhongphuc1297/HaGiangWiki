# Kiểm thử dành cho chủ dự án

Bạn là người trực tiếp dùng app và đánh giá kết quả. Không cần biết code để bắt đầu.

## Cách phối hợp

- Mỗi lần bàn giao tính năng, AI cung cấp: tính năng giúp làm gì, đường dẫn mở, các bước thử, kết quả mong đợi và giới hạn hiện tại.
- AI chịu trách nhiệm kiểm tra kỹ thuật trước khi bàn giao; ghi rõ kiểm tra nào đã chạy và kết quả thực tế.
- Bạn làm theo bài test, đồng thời ghi lại chỗ khó hiểu, bất tiện hoặc khác mong muốn.
- Kết quả kiểm tra kỹ thuật và kết quả bạn tự kiểm thử được ghi riêng. AI không tự đánh dấu rằng bạn đã nghiệm thu.
- Khi bạn báo lỗi, AI tìm nguyên nhân, sửa và đưa lại đúng bước cần thử. Bạn không cần chẩn đoán lỗi trong code.

## App hiện giúp làm gì?

HaGiangWiki giúp hai người chuẩn bị lịch trình đi Hà Giang, xem tuyến đường và thời tiết, ghi chi tiêu, quyết toán và quản lý hành trang cá nhân.

- **Kho tạm:** nơi lưu địa điểm bạn muốn ghé nhưng chưa quyết định ngày đi.
- **Ngày 1, Ngày 2…:** lịch trình đã xếp cho từng ngày.
- Bấm **Làm mới dữ liệu** sau khi người đồng hành sửa để kiểm tra thay đổi giữa hai thiết bị.

## Bài 01 — Từ ý tưởng đến lịch trình

**Mục tiêu:** tự tạo một chuyến đi, lưu một quán ăn để cân nhắc rồi xếp quán vào Ngày 2; kiểm tra tải lại trang vẫn còn thông tin.

**Thời gian dự kiến:** 5–10 phút.

**Trạng thái nghiệm thu của bạn:** Chưa kiểm thử.

**Nơi thử:** [Mở app trên máy này](http://localhost:5173). Đường dẫn này dùng trên máy đang chạy dự án.

**Chuẩn bị:** dùng một chuyến riêng mang tên `TEST - Chuyến đi của tôi` theo bước 1. Mọi thao tác của bài này thực hiện trong chuyến đó.

| Bước | Bạn làm | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Mở [trang tạo chuyến trống](http://localhost:5173/onboarding?template=0). Nhập tên của bạn nếu được hỏi. Đặt tên chuyến `TEST - Chuyến đi của tôi`, giữ 3 ngày; ô **Dùng lịch trình Hà Giang mẫu** để bỏ chọn. Bấm **Tạo chuyến đi**. | Về màn hình Lịch trình, thấy đúng tên chuyến và các tab Kho tạm, Ngày 1, Ngày 2, Ngày 3. Chuyến chưa có địa điểm. |
| 2 | Chọn **Kho tạm** → **Thêm địa điểm**. Nhập tên `Quán ăn TEST`, chọn loại **Ăn uống**, kiểm tra **Xếp lịch** là **Kho tạm**, dự toán `200000`, ghi chú `Ghé ăn trưa`. Để trống giờ và cả hai ô GPS. Bấm **Lưu địa điểm**. | Form đóng; Kho tạm có đúng một thẻ Quán ăn TEST với ghi chú Ghé ăn trưa và nhãn Chưa có GPS. |
| 3 | Tải lại trang bằng F5 hoặc nút tải lại của trình duyệt, rồi chọn lại **Kho tạm**. | Quán ăn TEST vẫn còn đúng một thẻ, giữ nguyên ghi chú. Việc màn hình trở về Ngày 1 sau khi tải lại không tính là lỗi của bài này. |
| 4 | Trên thẻ Quán ăn TEST, bấm **Xếp vào ngày**, chọn **Ngày 2**, bấm **Xếp vào Ngày 2**. Sau đó kiểm tra cả Kho tạm và Ngày 2. | Quán xuất hiện đúng một lần trong Ngày 2 và không còn trong Kho tạm. Ghi chú vẫn còn. |
| 5 | Tại Ngày 2, bấm **Sửa** trên thẻ. Kiểm tra dự toán vẫn là `200000`. Đổi ghi chú thành `Ghé ăn trưa lúc 12h`, bấm **Lưu thay đổi**. Tải lại trang rồi chọn lại **Ngày 2**. | Quán vẫn ở Ngày 2, đúng một thẻ; ghi chú mới được giữ lại. Mở Sửa kiểm tra thì dự toán vẫn là `200000`. |

Nếu một bước không thực hiện được, báo ngay số bước và điều bạn thấy. Không cần cố hoàn thành những bước phụ thuộc phía sau.

## Gửi kết quả ngay trong chat

Không cần sửa tài liệu hay dùng Git. Bạn có thể trả lời:

```text
Bài 01
1: OK
2: OK
3: Lỗi — tải lại rồi vào Kho tạm thì không thấy Quán ăn TEST.
4–5: Chưa thử vì vướng bước 3.
Chỗ khó hiểu: Tôi chưa nhận ra nút chuyển sang Kho tạm.
```

Bạn cũng có thể gửi ảnh hoặc mô tả tự nhiên. Báo rõ mình đã bấm gì và thấy gì là đủ. Cả lỗi chức năng lẫn chỗ khó dùng đều là phản hồi cần ghi nhận.

## Các bài tiếp theo

Chỉ nhận bài kế tiếp khi đã xử lý kết quả bài đang làm:

1. Nhập thiếu thông tin, hủy thao tác và sửa dữ liệu sai.
2. Thêm nhiều địa điểm, đổi thứ tự, chuyển ngày và xóa địa điểm.
3. Mời người đồng hành, cùng chỉnh sửa và mở lại lời mời đã dùng.

Mỗi bài sẽ được hướng dẫn riêng theo phiên bản app lúc bàn giao.

## Bài M3 — Nghiệm thu MVP trên hai điện thoại

**Trạng thái:** Chờ chủ dự án chạy trên hai điện thoại thật. Dự kiến 30–45 phút.

**Chuẩn bị.** Dùng Android Chrome làm máy A và iPhone Safari làm máy B nếu có. Dùng tab thường để kiểm tra ứng dụng còn dữ liệu khi mở lại. Hai máy phải tạo hai phiên riêng. Ghi lại tên phiên bản hoặc SHA đang thử, địa chỉ môi trường, hệ điều hành và phiên bản trình duyệt.

Mở cùng một địa chỉ HTTPS trên cả hai máy. Trước khi merge, dùng bản build của nhánh tính năng với API cùng phiên bản và database QA riêng. Nếu chạy cục bộ, dừng tiến trình dev, chạy `npm run build`, rồi mở API bằng `npm run start --workspace backend` và frontend bằng `npm run preview --workspace frontend -- --port 5173 --strictPort` trong hai cửa sổ riêng. Dùng reverse proxy HTTPS cho frontend từ mạng hai điện thoại truy cập được, với chứng chỉ được cả hai máy tin cậy. Proxy chuyển tiếp tới `localhost:5173` với host của upstream. Vite Preview dùng proxy `/api` từ cấu hình Vite. Đặt `CLIENT_URL` theo địa chỉ HTTPS dùng trên điện thoại. Nếu dùng Pages preview, kiểm tra đích API theo [hướng dẫn môi trường thử](QUY_TRINH_DU_AN.md#kiểm-tra-sau-deploy-và-rollback). [Vite Preview Options](https://vite.dev/config/preview-options#preview-proxy).

Đặt tên chuyến theo mẫu `QA M3 - <ngày, giờ>`. Dùng tên và số tiền thử. Giữ tệp JSON trên thiết bị thử vì tệp chứa lịch trình, chi tiêu và hành lý cá nhân.

Tọa độ tham chiếu cho bước 3 theo thứ tự vĩ độ, kinh độ là Cổng trời Quản Bạ `23.04932, 104.99302` và Cột cờ Lũng Cú `23.36346, 105.31633`. [Bản đồ Cổng trời Quản Bạ](https://mapcarta.com/N5724377221), [Bản đồ Cột cờ Lũng Cú](https://mapcarta.com/W504649258).

| Bước | Bạn làm | Kết quả mong đợi |
| --- | --- | --- |
| 1. Trang chủ và tạo chuyến | A mở `/`, chọn **Tạo chuyến đi mới**, nhập tên A và tên chuyến. Chọn ngày khởi hành hôm nay, 3 ngày, để trống tùy chọn dùng mẫu rồi tạo. | A vào `/trip`, thấy chuyến mới và là chủ chuyến. |
| 2. Mời qua mã | A mở **Thành viên chuyến đi** từ cụm avatar → **Mời người đồng hành**. B mở `/`, nhập mã 6 ký tự vào ô **Tham gia chuyến đi**, nhập tên B rồi tham gia. A bấm **Làm mới dữ liệu**. B thử mở lại mã trong một tab. | Hai máy mở cùng chuyến và thấy hai thành viên. Mã đã dùng hết hiệu lực. |
| 3. Kho tạm và xếp lịch | A thêm hai điểm vào **Kho tạm** theo tọa độ ở trên, kèm ghi chú để đối chiếu. B làm mới rồi xếp cả hai vào Ngày 1 và đổi thứ tự. A làm mới rồi mở lại trang. | Hai điểm đúng thứ tự ở Ngày 1, mỗi điểm xuất hiện một lần. Kho tạm trống. Ghi chú và tọa độ còn nguyên. |
| 4. Bản đồ và thời tiết | A mở tab **Bản đồ**, chọn Ngày 1, chạm ghim. B mở lịch trình và xem thẻ thời tiết của ngày. | Ghim khớp tên điểm và thứ tự. API ngoài hoạt động thì hiện dự báo và thông tin tuyến cho các điểm có GPS. Nếu nguồn ngoài lỗi thì ghi lại thông báo và thử thêm một điểm ở Kho tạm cùng một khoản chi cá nhân riêng, sau đó xóa dữ liệu thử phụ để giữ các số ở bước 7. |
| 5. Hành lý riêng | A thêm danh mục `Đồ mưa QA`, thêm `Áo mưa A` vào danh mục và đánh dấu đã chuẩn bị. B thêm `Đồ riêng B`. Mỗi máy mở lại tab **Hành lý**. | A thấy danh mục và món của A, B thấy món của B. Mỗi máy chỉ thấy hành lý của mình. |
| 6. Mất mạng và mở lại | A để lịch và tab **Chi tiêu** tải xong khi có mạng. Sau đó bật chế độ máy bay, kiểm tra Wi-Fi và dữ liệu di động đều tắt. Đóng tab rồi mở lại `/trip`, đọc Ngày 1 và thêm khoản `Xăng QA` 100.000đ do A trả, kiểu **Chia đôi**. Đóng/mở lại lần nữa khi vẫn mất mạng. | Lịch đã lưu mở được, có chỉ báo ngoại tuyến. Khoản `Xăng QA` hiện trong hàng đợi sau khi mở lại. |
| 7. Đồng bộ và quyết toán | A khôi phục mạng và chờ hàng đợi gửi xong. B bấm **Làm mới dữ liệu**. Hai máy kiểm tra **Quyết toán hai người**. A ghi nhận B chuyển trả 20.000đ. B làm mới. | `Xăng QA` chỉ ghi một lần. Tổng chi 100.000đ. B nợ A 50.000đ trước chuyển trả và 30.000đ sau chuyển trả, cả hai máy hiện cùng kết quả. |
| 8. Thu hồi quyền | B mở form thêm điểm và để form đang mở. A mở **Thành viên chuyến đi**, chọn thu hồi quyền của B và xác nhận. B thử lưu form rồi làm mới dữ liệu. | B bị từ chối hoặc được đưa ra khỏi chuyến khi ứng dụng cập nhật quyền. A vẫn xem và sửa lịch, thấy một thành viên hoạt động và còn đầy đủ công nợ lịch sử. |
| 9. Xuất và khôi phục | A mở **Cài đặt chuyến đi** → **Xuất bản sao lưu (.json)** và kiểm tra thư mục Tải về hoặc ứng dụng Tệp. Từ màn hình tạo chuyến, chọn **Khôi phục từ file sao lưu (.json)**, chọn tệp vừa tải rồi bấm **Khôi phục chuyến đi**. | Tệp chứa điểm dừng, khoản chi, chuyển trả và hành lý của A. Tìm `Đồ riêng B` trong tệp sẽ không có kết quả. App mở `/trip` của chuyến mới. Thứ tự điểm, tổng chi 100.000đ, nợ 30.000đ, danh mục và dấu tích hành lý giống bản gốc. Chuyến gốc vẫn xem được trong **Đổi chuyến đi**. |
| 10. Tệp lỗi | A chọn một bản JSON thử bị hỏng, ví dụ một tệp `.json` chỉ có ký tự `{`, rồi thử khôi phục. | Có thông báo lỗi và không có chuyến mới trong danh sách. |

Ghi từng bước là **OK**, **Lỗi** hoặc **Chưa thử**, kèm máy A/B, thao tác và điều hiện trên màn hình. Ghi thời gian mở trang lần đầu và lần mở lại nếu thấy chậm. Khi gửi ảnh, che mã mời và dữ liệu riêng. Dùng [quy trình kiểm tra sau deploy](QUY_TRINH_DU_AN.md#kiểm-tra-sau-deploy-và-rollback) để chạy lại bộ kiểm tra nhanh trên bản phát hành.
