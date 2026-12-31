---
description: Trả lời ngắn các câu hỏi phổ biến về zalo-api-sdk
---

# Câu hỏi thường gặp

Các câu trả lời ngắn về zalo-api-sdk.

## Cài zalo-api-sdk thế nào?

`npm install zalo-api-sdk`

## Đăng nhập mà không quét QR lại được không?

Được. Lưu `cookie`, `imei`, `userAgent` sau lần quét đầu rồi gọi `login()`. Khi phiên hết hạn thì phải quét lại.

## Một tài khoản mở được mấy kết nối nghe?

Một. Kết nối trùng làm Zalo đóng kết nối.

## Có dùng được với CommonJS không?

Có: `const { Zalo } = require("zalo-api-sdk");`
