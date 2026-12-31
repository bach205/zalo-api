---
description: Lắng nghe tin nhắn bằng listener của zalo-api-sdk
---

# Nhận tin nhắn Zalo theo thời gian thực

Đăng ký sự kiện `message` trên `api.listener` của zalo-api-sdk rồi gọi `api.listener.start()`.

## Điều kiện

Cài `zalo-api-sdk`, Node.js 18 trở lên, chạy dạng ES module và có file `credentials.json` (xem [Đăng nhập với QRCode](../dang-nhap/dang-nhap-voi-qrcode.md)).

## Mã ví dụ đầy đủ

```js
import { readFile } from "node:fs/promises";
import { Zalo, ThreadType } from "zalo-api-sdk";

const { cookie, imei, userAgent } = JSON.parse(await readFile("credentials.json", "utf8"));
const api = await new Zalo().login({ cookie, imei, userAgent });

api.listener.on("message", async (message) => {
    if (message.isSelf || typeof message.data.content !== "string") return;
    if (message.type === ThreadType.User) {
        await api.sendMessage("Đã nhận", message.threadId, message.type);
    }
});
api.listener.on("error", console.error);
api.listener.on("closed", (code) => console.log("Đã đóng:", code));
api.listener.start({ retryOnClose: true });
```

## Tự kết nối lại

`retryOnClose: true` tự nối lại với những mã đóng mà cấu hình của Zalo cho phép thử lại. Khi không thử lại nữa, sự kiện `closed` được phát ra.

## Lỗi thường gặp

Gọi `start()` hai lần sẽ ném lỗi `Already started`. Xem [Listener bị ngắt kết nối](../tra-cuu/xu-ly-loi.md).
