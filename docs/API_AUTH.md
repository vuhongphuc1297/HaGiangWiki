# HaGiangWiki — API xác thực, chuyến đi và lời mời

## Chạy và kiểm thử

PostgreSQL cần hoạt động và `backend/.env` phải có `DATABASE_URL`. Dùng schema/migration đã có; bước API này không thêm bảng hoặc thay đổi migration.

Từ thư mục gốc:

```sh
npm run dev
npm run test:auth
npm run test:backup
npm run typecheck
npm run build
```

`test:auth` tự tạo HTTP server ở một cổng ngẫu nhiên trên `127.0.0.1`, chạy request thật với PostgreSQL, rồi đóng server và dọn riêng dữ liệu có ID/prefix UUID của lần chạy. Không dùng cổng 5000/5173, không reset database, không thay dữ liệu seed Hà Giang. Các endpoint `/_checks` chỉ có trong HTTP server của test, không đăng ký trong ứng dụng thực tế.

## Các endpoint đã hoạt động

| Method | Endpoint | Quyền và kết quả |
| --- | --- | --- |
| POST | `/api/auth/register-anonymous` | Body `{ "displayName": "Tuấn" }`; tạo User + Session; trả 201 `{ id, displayName }` và cookie |
| GET | `/api/auth/me` | Cần session; trả `{ user: { id, displayName }, trips }`; mỗi trip có `membership`, chỉ lấy ACTIVE |
| POST | `/api/auth/logout` | Thu hồi session hiện tại, xóa cookie; trả `{ success: true }`; gọi khi chưa đăng nhập vẫn hợp lệ |
| POST | `/api/trips` | Cần session; tạo Trip + thành viên OWNER trong một transaction; trả 201 thông tin Trip kèm `members` |
| POST | `/api/trips/import` | Cần session. Nhận bản sao lưu JSON, hỗ trợ `Idempotency-Key`, trả 201 `{ id }` của chuyến mới |
| GET | `/api/trips/:tripId` | Cần session và thành viên ACTIVE; trả thông tin Trip, `members` và `stops` chưa xóa mềm |
| GET | `/api/trips/:tripId/export` | Cần session và thành viên ACTIVE. Tải bản sao lưu JSON của chuyến đi và hành trang của người gọi |
| PATCH | `/api/trips/:tripId` | OWNER đang ACTIVE; kiểm tra version; giảm ngày chuyển điểm vượt thời lượng về kho tạm; trả thêm `movedStopsCount` |
| GET | `/api/trips/demo_trip_hagiang_20261120` | Ngoại lệ công khai chỉ cho đúng chuyến seed; trả `readOnly: true`, không trả userId hoặc thông tin phiên |
| POST | `/api/trips/:tripId/stops` | Thành viên ACTIVE; thêm địa điểm, trả 201; hỗ trợ Idempotency-Key |
| PATCH | `/api/trips/:tripId/stops/reorder` | Thành viên ACTIVE; body `{ day, stopIds }` chứa đầy đủ điểm chưa xóa trong ngày; khóa và sắp xếp trong transaction |
| PATCH | `/api/trips/:tripId/stops/:stopId` | Thành viên ACTIVE; sửa thông tin hoặc chuyển ngày, bắt buộc `version`; hỗ trợ Idempotency-Key |
| DELETE | `/api/trips/:tripId/stops/:stopId` | Thành viên ACTIVE; `version` ở body hoặc query; xóa mềm và dồn thứ tự cùng ngày |
| POST | `/api/trips/:tripId/invites` | Chỉ OWNER đang ACTIVE. Trả 201 `{ inviteCode, inviteToken, inviteUrl, expiresAt }` |
| DELETE | `/api/trips/:tripId/members/:memberId` | Chỉ OWNER đang ACTIVE. Thu hồi quyền của MEMBER cùng chuyến, trả 200 `{ success: true }` |
| GET | `/api/invites/:token` | Công khai; trả preview `{ valid, tripTitle, ownerName, durationDays }` hoặc `{ valid: false, message }` |
| POST | `/api/invites/:token/join` | Body `{ "displayName": "Linh" }`; dùng session hợp lệ hiện có hoặc tạo User + Session; trả `{ success: true, tripId, memberId }` |

Danh sách thành viên trả `id`, `userId`, `nickname`, `displayName`, `role`, `status` và các mốc tham gia/thu hồi. Không trả session hoặc token hash. `stops` sắp xếp theo `day`, `orderIndex`, rồi `id` để thứ tự ổn định.

Body tạo chuyến đi:

```json
{
  "title": "Hà Giang · Explore the Loop",
  "startDate": "2026-11-20",
  "durationDays": 3,
  "vehicle": "XE_MAY",
  "budget": 5000000
}
```

- `title` được trim, từ 1–200 ký tự; `displayName` được trim, từ 1–50 ký tự.
- `startDate` là ngày hợp lệ `YYYY-MM-DD`; `durationDays` từ 1–30, mặc định 3.
- `vehicle`: XE_MAY, O_TO hoặc MAY_BAY; mặc định XE_MAY.
- `budget` tùy chọn, là số nguyên không âm trong giới hạn số nguyên an toàn JavaScript; bỏ qua sẽ lưu 0.
- `templateId` tùy chọn, chỉ nhận `demo_trip_hagiang_20261120`. Sao chép 9 điểm dừng chưa xóa vào chuyến mới có một OWNER; không sao chép thành viên/tài chính/hành lý/phiên/mã mời. Điểm có ngày vượt thời lượng mới được đưa về kho (`day = 0`). Thiếu seed trả 404.
- Các trường tiền BigInt trong response là **chuỗi**, ví dụ `"budget": "5000000"`. Express dùng JSON replacer, không sửa `BigInt.prototype` toàn cục.

Body thêm điểm dừng gồm `name` (1–160 ký tự), `category` tùy chọn (1–60), `day` (0–durationDays, mặc định 0), `arriveTime`/`leaveTime` (`HH:mm` hoặc null), `estimatedCost` (số nguyên an toàn không âm, mặc định 0), `notes` tùy chọn (tối đa 2000) và cặp `latitude`/`longitude`. Các thao tác ghi khóa Trip, kiểm tra lại membership và tăng version của Trip. Sửa/xóa sai version trả 409 kèm `currentVersion`; điểm không thuộc chuyến hoặc đã xóa trả 404. Xem [API_STOPS.md](API_STOPS.md) để biết chi tiết sửa, xóa, sắp xếp và giảm số ngày.

Route công khai của mẫu được đăng ký trước middleware xác thực và chỉ khớp ID cố định trên. Các chuyến thật vẫn yêu cầu session và membership ACTIVE. Các API ghi vẫn yêu cầu quyền, kể cả khi biết ID mẫu.

## Cookie và phiên làm việc

Cookie `session_token` có `HttpOnly`, `SameSite=Lax`, `Path=/`, thời hạn 30 ngày. Có `Secure` khi `NODE_ENV=production`, vì vậy môi trường production cần HTTPS. Database chỉ giữ SHA-256 token; raw token chỉ đi qua cookie, không đưa vào JSON user/session.

Mỗi request có cookie hợp lệ sẽ kiểm tra session còn hạn, chưa bị thu hồi. `lastUsedAt` chỉ cập nhật khi lần dùng trước cách hiện tại hơn 5 phút. Không có cookie hoặc cookie không hợp lệ sẽ để `req.user`/`req.session` là `null`.

Frontend gọi API bằng `fetch` cần `credentials: 'include'`. CORS cho phép `CLIENT_URL` và credentials, đồng thời expose `X-Cache` và `Content-Disposition`. Các API auth/trip/invite trả `Cache-Control: no-store` và `Referrer-Policy: no-referrer`.

## Mã mời dùng một lần và giới hạn hai người

Mã mời ngẫu nhiên có 6 ký tự. `inviteCode` và `inviteToken` cùng mang mã này. Server chỉ lưu hash trong `TripInvite`. Mã có hiệu lực **48 giờ**, dùng một lần và có thể nhập từ Trang chủ hoặc mở qua `inviteUrl` dạng `${CLIENT_URL}/join/${token}`. Các link cũ dùng token hex 64 ký tự vẫn được nhận nếu còn hiệu lực.

Luồng join khóa bản ghi Trip trước, rồi khóa TripInvite bằng `SELECT ... FOR UPDATE`. Điều kiện hết hạn, đã dùng, đã thu hồi và quyền OWNER của người tạo được kiểm tra lại trong transaction. Tạo user/session/member và đánh dấu `usedAt` cùng commit hoặc cùng rollback; cookie chỉ được gắn sau khi commit thành công.

- Hai request dùng cùng token: chỉ một lần thành công.
- Hai token khác nhau của cùng trip: khóa Trip giữ tối đa hai hồ sơ thành viên kể cả hồ sơ lịch sử dùng để tính công nợ.
- Người dùng đã có session: giữ nguyên User và cookie, không đổi tên User; dùng `displayName` trong body làm nickname khi tạo membership mới.
- Đã là thành viên ACTIVE: dùng lại membership, vẫn tiêu thụ token mời.
- Membership REVOKED: từ chối 403, không âm thầm kích hoạt lại.
- MEMBER không tạo được mã mời. Khi đã có đủ hai hồ sơ thành viên, OWNER nhận 409 nếu yêu cầu tạo thêm lời mời.
- Preview token không hợp lệ trả 200 với `valid: false`. Join token không hợp lệ trả 400; trip đã đủ người trả 409.

OWNER có thể thu hồi MEMBER cùng chuyến bằng `DELETE /api/trips/:tripId/members/:memberId`. Server khóa Trip, chuyển hồ sơ sang `REVOKED`, cập nhật version chuyến và vô hiệu hóa các lời mời chưa dùng của chuyến đó. Gọi lại cho cùng thành viên đã thu hồi vẫn trả 200. Thiếu session trả 401. Người gọi thiếu quyền OWNER hoặc thao tác nhắm vào OWNER trả 403. ID thành viên không tồn tại hoặc thuộc chuyến khác trả 404. Người bị thu hồi mất quyền đọc, viết và replay thao tác của chuyến nhưng vẫn dùng được phiên của mình ở các chuyến khác. Bản ghi công nợ và hành trang cá nhân của họ được giữ trong database.

## Chống gửi trùng

Tạo/sửa/khôi phục chuyến đi và thêm/sửa/xóa/sắp xếp điểm dừng hỗ trợ header tùy chọn `Idempotency-Key`. Chấp nhận 1–200 ký tự ASCII gồm chữ, số, `.`, `_`, `:` và `-`. Nên tạo UUID mới cho mỗi thao tác và dùng lại cùng key khi retry chính thao tác đó.

- Cùng user + key + method/URL/body hợp lệ: trả lại đúng status/body đã lưu, có `X-Cache: HIT`.
- Request đầu thành công có `X-Cache: MISS`. Tạo/sửa chuyến và ghi điểm dừng giữ kết quả 24 giờ. Kết quả nhập lại giữ cùng chuyến mới kể cả quá 24 giờ.
- Key còn hạn nhưng payload khác: 409; không chạy lại controller.
- User khác không nhận response của user đã dùng key; membership đã bị thu hồi không được replay dữ liệu của trip.
- Hash body dùng JSON có thứ tự key ổn định sau Zod validation; số tiền trong cache cũng được serialize thành chuỗi.

Khi tạo hoặc khôi phục chuyến chưa có tripId, khóa lưu trữ mang namespace tương ứng và được tìm theo userId. PostgreSQL transaction advisory lock tuần tự hóa các request cùng user, key và thao tác. Sau controller, response 2xx được ghi vào `IdempotencyRecord` cùng transaction tạo Trip + OWNER và dữ liệu khôi phục. Chỉ gửi JSON sau commit. Response lỗi hoặc lỗi DB làm rollback toàn bộ, không để lại cache hoặc Trip dở dang.

Khi tái sử dụng middleware cho API JSON thuộc trip trong tương lai, thứ tự là `requireAuth` → `tripAccess` → validation → `idempotency` → controller. Service phải dùng `req.transaction` qua `inTransaction(...)`; không dùng Prisma singleton để ghi bên ngoài transaction đang được middleware mở. Không áp dụng middleware lưu response cho endpoint trả secret/cookie như tạo session hoặc mã mời.

## Xuất và khôi phục bản sao lưu

`GET /api/trips/:tripId/export` trả `200` với `Content-Type: application/json`, `Content-Disposition: attachment; filename="hagiangwiki-YYYY-MM-DD.json"` và `Cache-Control: no-store`. Server đọc một snapshot nhất quán của chuyến, kiểm tra người gọi đang `ACTIVE`, chọn các điểm dừng, khoản chi và chuyển trả chưa xóa mềm. Nếu khoản chi từng gắn với điểm đã xóa thì bản sao lưu để `stopId: null`, vẫn giữ khoản chi và công nợ.

| Trường cấp cao nhất | Dữ liệu |
| --- | --- |
| `schemaVersion`, `exportedAt`, `exporterMemberId` | Phiên bản số `1`, thời điểm xuất UTC ISO 8601 với mili giây, ID thành viên đã xuất |
| `trip` | `id`, `title`, `startDate` (`YYYY-MM-DD`), `durationDays`, `vehicle`, `budget`, `timezone` |
| `members` | Tối đa 2 mục. Mỗi mục có `id`, `nickname`, `displayName`, `role`, `status` |
| `stops` | Tối đa 750 mục. ID, tên, loại, ngày, thứ tự, giờ đến/rời đi, cặp GPS, dự toán và ghi chú |
| `expenses`, `settlements` | Tối đa 2.500 khoản chi và 1.000 chuyển trả. Các tham chiếu tới thành viên/điểm dừng, số tiền, thông tin khoản chi hoặc chuyển trả và thời điểm |
| `expenseCategories` | Tối đa 250 tên danh mục chi tiêu của chuyến |
| `packingCategories`, `packingItems` | Tối đa 250 danh mục và 1.000 món, chỉ lấy dữ liệu cá nhân của người xuất. Món có tiêu đề, trạng thái đã chuẩn bị và ID danh mục nếu có |

Các ID trong tệp dùng để liên kết các mục trong bản sao lưu. Thông tin hiển thị thành viên gồm những cột trong bảng trên. Server loại tài khoản, phiên, cookie, hash, mã mời, khóa idempotency và hành trang của thành viên khác khi tạo tệp. Chuyến mẫu công khai không có quyền xuất. Có thể xem schema trường chính xác tại [backup.validation.ts](../backend/src/modules/trip/backup.validation.ts).

Gửi trực tiếp đối tượng JSON tới `POST /api/trips/import` với `Content-Type: application/json` và session. JSON tối đa **4 MiB**. Có thể bỏ các mảng chi tiêu, chuyển trả, danh mục chi tiêu và hành trang nếu chúng trống. Trường lạ, phiên bản sai, thiếu trường bắt buộc, tọa độ sai, ngày giờ sai, tham chiếu không thuộc tệp và vượt số lượng trong bảng trả 400. Vượt kích thước byte trả 413. Tiền dùng chuỗi số nguyên thập phân tới `9223372036854775807`, ví dụ `"9007199254740993"`. Ngân sách và dự toán có thể bằng 0, khoản chi và chuyển trả phải lớn hơn 0. Khi xuất, chuyến vượt giới hạn số lượng hoặc byte trả 413. Dữ liệu chuyến không phù hợp schema sao lưu trả 409.

Import luôn tạo ID chuyến mới và ánh xạ lại ID liên quan. Người nhập trở thành OWNER duy nhất đang `ACTIVE`, ứng với `exporterMemberId` trong tài chính, và nhận các món/danh mục hành trang của tệp. Nếu bản sao có sổ tài chính và người thứ hai, server tạo hồ sơ lịch sử `REVOKED` để giữ hướng công nợ. Hồ sơ này không có session và chiếm một chỗ trong sổ hai người, vì vậy chuyến đó không nhận thêm người. Chuyến khôi phục chỉ có lịch hoặc hành trang tiếp tục mời được một người. Xem [quy tắc lưu trữ](DATABASE.md#khôi-phục-bản-sao-lưu-chuyến-đi).

Trả 201 `{ "id": "..." }` sau khi transaction hoàn tất. Gửi lại cùng người dùng, body và `Idempotency-Key` trả lại ID cũ với `X-Cache: HIT` khi chuyến mới còn tồn tại. Dùng cùng khóa với body khác trả 409.

## Lỗi và kết quả nghiệm thu

| HTTP | Trường hợp |
| --- | --- |
| 400 | Zod validation kèm `details` theo field, JSON lỗi, mã mời không hợp lệ |
| 401 | Thiếu session, session hết hạn hoặc bị thu hồi |
| 403 | Không có membership ACTIVE, sai quyền OWNER, cố tham gia lại sau thu hồi |
| 409 | Prisma P2002, Idempotency-Key xung đột, trip đã đủ hai người |
| 413 | Bản sao lưu vượt kích thước cho phép |
| 500 | Lỗi bất ngờ; chỉ trả thông điệp an toàn, không lộ SQL/stack/secret |

Error handler dùng chung cho response thông thường và response được hoãn bởi transaction. Chỉ gửi lỗi sau rollback. Bộ test gồm luồng A → tạo trip → mời B → B tham gia → xem trip → từ chối dùng lại mã → chặn C, cùng các ca session hết hạn/thu hồi, role OWNER, validation, throttle, race condition, rollback và BigInt.

Ca kiểm tra rollback cố ý gây lỗi Prisma P2002 và lỗi 500. Log lỗi tương ứng trong lúc chạy test là kết quả mong đợi. Ở Tuần 6, tổng kết `test:auth` có 35 lượt đạt và `test:backup` có 6 lượt đạt. Cả hai có `fail 0`.

Xem [FRONTEND.md](FRONTEND.md) cho phiên và đồng bộ ngoại tuyến, [API_STOPS.md](API_STOPS.md) cho lịch trình, [API_EXPENSES.md](API_EXPENSES.md) cho công nợ và [API_PACKING.md](API_PACKING.md) cho hành trang.
