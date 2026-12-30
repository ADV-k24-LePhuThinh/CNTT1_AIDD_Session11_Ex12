# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | `Chạy cả bộ và chạy riêng từng test trước khi sửa, ghi bảng kết quả; phân tích nguyên nhân gốc của từng test đỏ; so sánh các cách chữa.` | Chạy `node --test` (`4 tests, pass 2, fail 2`) và `--test-name-pattern` cho S1..S4; lưu `evidence/before-*.txt`; kết luận S2 đỏ gốc do ngày `2026-01-05` đã qua, S3 đỏ lây do phòng còn bị chiếm. | Đọc lại 5 tệp log, đối chiếu mã `server/index.js` thấy `isBookingNotStarted` so với `new Date()`; đồng ý không bỏ quy tắc nghiệp vụ. |
| 2 | `Chọn cách máy chủ nhận giờ giả TEST_NOW khi NODE_ENV=test; sửa tests/cancel.test.js cho từng test tự mở máy chủ riêng, thêm S5 ranh giới đúng 09:00; chưa sửa server.` | Viết lại `tests/cancel.test.js` với `openApp(t)` riêng cho từng test, thêm S5; chưa đổi `server/index.js`. | Chạy `node --test`: vẫn đỏ S2, S3 (chứng minh test mới tự đứng một mình vẫn tái hiện lỗi thời gian); commit riêng tệp test `037f945`. |
| 3 | `Sửa server để đọc TEST_NOW khi NODE_ENV=test, chạy lại cả bộ và từng test, thử làm hỏng ranh giới.` | Thêm 3 dòng trong `getCurrentLocalDateTime()`; chạy lại 5/5 xanh cả bộ lẫn riêng từng test; thử đổi `>` thành `>=` thấy S5 đỏ rồi khôi phục. | Kiểm `git diff f9c2213..HEAD --stat` chỉ đụng `server/index.js` và `tests/cancel.test.js`; xem log sau khi sửa, ảnh chụp; commit `8279781`. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `node --test` | `tests 4, pass 2, fail 2` (590ms) | `409 !== 200` (S2), `409 !== 201` (S3) | `f9c2213` |
| Trước, chạy riêng | `node --test --test-name-pattern="S2:"` | `tests 1, pass 0, fail 1` | `TypeError: Cannot read properties of undefined (reading 'id')` | `f9c2213` |
| Đỏ (test mới, server chưa sửa) | `node --test` | `tests 5, pass 3, fail 2` | S2/S3 nhận 409 | `037f945` |
| Xanh | `node --test` | `tests 5, pass 5, fail 0` (1702ms) | *(không có)* | `8279781` |
| Xanh, chạy riêng S1..S5 | `node --test --test-name-pattern="Sx:"` | mỗi lần `tests 1, pass 1, fail 0` | *(không có)* | `8279781` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| Đổi `booking.startTime > current.time` thành `>=` trong `isBookingNotStarted` (`evidence/mutation-boundary.txt`) | **Đỏ** đúng S5 (`tests 5, pass 4, fail 1`, `200 !== 409`) | Khôi phục `>` từ bản sao `server/index.js`, chạy lại `node --test` → 5/5 xanh |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Bản test viết lại vẫn gọi `app.book({date: '2026-01-05', ..., endTime: '10:00'})` cho riêng S1 với `startTime` 09:01, nhưng ở lần viết đầu tiên đặt `endTime: '10:00'` thừa nhánh điều kiện `startTime === '09:00' ? '10:00' : '10:00'` (vô nghĩa).
- Phát hiện bằng cách nào: Đọc lại tệp `tests/cancel.test.js` sau khi agent trả về.
- Đã xử lý và kiểm lại ra sao: Rút gọn còn `endTime: '10:00'`, chạy lại `node --test` vẫn 5/5 xanh. Ngoài ra kiểm thêm: S2 chạy riêng trước khi sửa server vẫn đỏ bằng `TypeError` như gốc, nên phụ thuộc thứ tự đã được gỡ.

## 5. Giải thích bằng lời của mình

- Test nào canh quy tắc, nó gửi gì và mong gì?
  - **S2** đặt lịch `2026-01-05` lúc 09:01 (theo đồng hồ giả 09:00), gửi `PATCH /api/bookings/:id/cancel` `{scope:'single'}`, mong `200` và trạng thái `cancelled`.
  - **S3** sau khi hủy ở S2, gửi lại `POST /api/bookings` đúng khung giờ đó, mong `201` (khung giờ của lịch đã hủy mở lại).
  - **S4** gửi hủy lịch `2020-03-02`, mong `409` và vẫn `booked`.
  - **S5** gửi hủy lịch bắt đầu đúng 09:00 bằng "bây giờ", mong `409` và vẫn `booked` — canh ranh giới "chưa bắt đầu" là `>` không phải `>=`.
- Bộ test còn chưa canh điều gì?
  - Hủy `scope: 'following'` khi chuỗi lặp có buổi đã bắt đầu;
  - Hủy `scope: 'following'` khi tất cả buổi còn lại đã qua (phải 409);
  - Đặt lịch vào quá khứ có bị chặn không (hiện chỉ chặn khi hủy);
  - Giao diện `Lịch của tôi` hiển thị thông báo 409 khi hủy lịch đã bắt đầu (chỉ kiểm API).
