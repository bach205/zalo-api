---
description: Gửi tin nhắn cá nhân và nhóm bằng zalo-api-sdk
---

# Gửi tin nhắn Zalo bằng Node.js

Dùng `api.sendMessage(nội_dung, threadId, type)` của zalo-api-sdk. Mặc định là chat cá nhân, với nhóm truyền `ThreadType.Group`.

## Điều kiện

Cài `zalo-api-sdk`, Node.js 18 trở lên, chạy dạng ES module và có file `credentials.json` (xem [Đăng nhập với QRCode](../dang-nhap/dang-nhap-voi-qrcode.md)).

## Mã ví dụ đầy đủ

```js
import { readFile } from "node:fs/promises";
import { Zalo, ThreadType } from "zalo-api-sdk";

const { cookie, imei, userAgent } = JSON.parse(await readFile("credentials.json", "utf8"));
const api = await new Zalo().login({ cookie, imei, userAgent });

await api.sendMessage("Xin chào", "ID_NGUOI_DUNG");
await api.sendMessage("Chào cả nhóm", "ID_NHOM", ThreadType.Group);
await api.sendMessage({ msg: "Báo giá", attachments: "./bao-gia.pdf" }, "ID_NGUOI_DUNG");
```

## Kết quả trả về

`{ message, attachment }`: `message` chứa `msgId` của tin văn bản (hoặc `null`), `attachment` là danh sách kết quả của file gửi kèm.

## Lỗi thường gặp

Thiếu nội dung hoặc `threadId` sẽ ném `ZaloApiError`. Xem [Xử lý lỗi](../tra-cuu/xu-ly-loi.md) và [sendMessage](../api/sendmessage.md).
