---
description: Lấy lịch sử chat bằng syncMessagesFromPhone
---

# Đồng bộ tin nhắn cũ từ điện thoại

Gọi `api.syncMessagesFromPhone()` (zalo-api-sdk 1.3.0 trở lên) để lấy tin nhắn đang lưu trên điện thoại.

## Điều kiện

Cài `zalo-api-sdk`, Node.js 18 trở lên, chạy dạng ES module và có file `credentials.json` (xem [Đăng nhập với QRCode](../dang-nhap/dang-nhap-voi-qrcode.md)). Điện thoại đang online và bạn bấm xác nhận trên đó.

## Mã ví dụ đầy đủ

```js
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { Zalo, ThreadType } from "zalo-api-sdk";

const { cookie, imei, userAgent } = JSON.parse(await readFile("credentials.json", "utf8"));
const api = await new Zalo().login({ cookie, imei, userAgent });

const ready = once(api.listener, "cipher_key");
api.listener.start();
await ready;

const { conversations, errors } = await api.syncMessagesFromPhone({
    from: Date.now() - 3 * 24 * 60 * 60 * 1000, // mặc định 14 ngày
});
console.log(conversations.length, errors.length);
```

## Lưu theo từng đợt

Truyền `onBatch` để nhận tối đa 30 hội thoại mỗi đợt và lưu ngay. Khi đó `messages` trong kết quả cuối là mảng rỗng.

## Lỗi thường gặp

`ZaloSyncError`: listener chưa kết nối, điện thoại từ chối hoặc bận, hết giờ chờ. Xem [syncMessagesFromPhone](../api/syncmessagesfromphone.md).
