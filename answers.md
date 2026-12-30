# Test hôm trước xanh, hôm nay đỏ — Phân tích và cách chữa

Sinh viên: Lê Phú Thịnh — Lớp HCM-Ks24-CNTT1
Chạy trên Node v24.22.3, ngày 30/12/2026. Lệnh: `node --test` (cả bộ) và `node --test --test-name-pattern="S2:" tests/cancel.test.js` (đổi S2 thành từng mã S1..S4). Toàn bộ đầu ra ở `evidence/`.

## 1. Bảng kết quả trước khi sửa (`tests/cancel.test.js` gốc, 4 test)

| Ca | Cả bộ (`evidence/before-suite.txt`) | Chạy riêng (`evidence/before-isolated-S*.txt`) |
|---|---|---|
| S1 đặt lịch `2026-01-05` | Đạt (201) | Đạt (201) |
| S2 hủy lịch `2026-01-05` lúc 09:00 | **Đỏ**: 409 thay vì 200 | **Đỏ**: `TypeError: Cannot read properties of undefined (reading 'id')` vì không có S1 nào tạo lịch |
| S3 đặt lại `2026-01-05` lúc 09:00 | **Đỏ**: 409 thay vì 201 | Đạt (201) — nhưng không hề hủy gì, chỉ là phòng trống sẵn |
| S4 hủy lịch quá khứ `2020-03-02` | Đạt (409) | Đạt (409) |

Dòng tổng kết trước khi sửa: cả bộ `tests 4, pass 2, fail 2`; riêng S1 đạt, S2 đỏ, S3 đạt, S4 đạt.

## 2. Nguyên nhân gốc của từng test đỏ

- **S2 (đỏ gốc — lỗi thời gian):** S2 đặt lịch ngày `2026-01-05` lúc 09:00 rồi hủy. Hôm test viết (trước 05/01/2026) lịch nằm trong tương lai nên hủy được; hôm nay (30/12/2026) ngày đó đã qua nên máy chủ trả 409 theo đúng quy tắc "không hủy lịch đã bắt đầu". Code không đổi, chỉ có ngày thật trôi qua. Khi chạy riêng, S2 còn đỏ thêm một tầng: nó phụ thuộc lịch do S1 tạo nên `find(...)` trả `undefined` (lỗi phụ thuộc thứ tự).
- **S3 (đỏ lây — không phải lỗi gốc):** S3 chỉ đặt lại đúng khung giờ S2 vừa hủy. Vì S2 không hủy được, lịch cũ vẫn chiếm phòng nên S3 nhận 409 từ quy tắc chống trùng lịch. Khi chạy riêng, S3 xanh (đặt được) — chứng tỏ S3 đỏ lây từ S2 chứ bản thân nó không sai. S4 tự đặt lịch quá khứ và không chia sẻ dữ liệu nên luôn xanh.

**Không** bỏ quy tắc "không hủy lịch đã bắt đầu": quy tắc nghiệp vụ giữ nguyên; lỗi nằm ở test phụ thuộc giờ hệ thống và thứ tự chạy.

## 3. So sánh các cách chữa

| Cách | Được | Mất |
|---|---|---|
| Đẩy ngày sang xa (ví dụ `2099-01-05`) | Sửa ít dòng, không đụng máy chủ | Vẫn có hạn (năm 2099 sẽ đỏ lại), không kiểm được ranh giới "bây giờ", S3 vẫn lệ thuộc S2 |
| Tính ngày theo "hôm nay" (`today + 1`) | Không cố định năm, luôn đúng | Lệch ngày giữa tiến trình test và máy chủ nếu chạy sát nửa đêm; khó kiểm sát phút; mỗi test vẫn dùng chung một máy chủ nếu không tách |
| Máy chủ nhận giờ giả qua `TEST_NOW` khi `NODE_ENV=test` (đã chọn) | Tái lập được mọi mốc (trước/đúng/sau 09:00), cùng kết quả hôm nay hay năm sau, chạy riêng hay cả bộ như nhau | Thêm vài dòng nhánh test trong `server/index.js`; phải tách máy chủ + CSDL riêng cho từng test |

Chọn cách 3. Thay đổi:
- `server/index.js`: `getCurrentLocalDateTime()` chỉ đọc `process.env.TEST_NOW` khi `NODE_ENV === 'test'`, bình thường vẫn dùng `new Date()`. Phép so sánh nghiệp vụ `isBookingNotStarted` không đổi.
- `tests/cancel.test.js`: mỗi test tự mở máy chủ + SQLite tạm riêng với `TEST_NOW='2026-01-05T09:00:00'`, dọn bằng `t.after`; S2 tự đặt rồi tự hủy; S3 tự đặt–hủy–kiểm trạng thái rồi đặt lại; thêm **S5** cho ranh giới: lịch bắt đầu đúng lúc `09:00` (bằng "bây giờ") phải bị từ chối 409 và giữ trạng thái `booked`.

## 4. Bảng kết quả sau khi sửa

| Ca | Cả bộ (`evidence/after-suite.txt`) | Chạy riêng (`evidence/after-isolated-S*.txt`) |
|---|---|---|
| S1 đặt lịch sắp tới (09:01) | Đạt 201 | Đạt 201 |
| S2 hủy lịch chưa bắt đầu (09:01) | Đạt 200, `cancelled` | Đạt 200 |
| S3 đặt lại khung giờ đã hủy | Đạt 201 | Đạt 201 |
| S4 hủy lịch quá khứ | Đạt 409, vẫn `booked` | Đạt 409 |
| S5 đúng lúc bắt đầu (09:00) | Đạt 409, vẫn `booked` | Đạt 409 |

Dòng tổng kết sau khi sửa: cả bộ `tests 5, pass 5, fail 0`; riêng từng test đều `1 pass, 0 fail`.

Thử làm hỏng ranh giới (`evidence/mutation-boundary.txt`): đổi `booking.startTime > current.time` thành `>=` → chỉ S5 đỏ (`tests 5, pass 4, fail 1`, `200 !== 409`), chứng tỏ S5 canh đúng ranh giới. Đã khôi phục và chạy lại 5/5 xanh.

Ảnh chụp màn hình: `evidence/before-suite.png`, `evidence/after-suite.png`.
