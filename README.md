# zalo-api-sdk

Thư viện API Zalo **cá nhân** (không chính thức) cho JavaScript/TypeScript, chạy trên Node.js 18 trở lên, hỗ trợ cả ESM và CommonJS.

> ⚠️ Đây không phải API chính thức của Zalo. Sử dụng thư viện có thể vi phạm điều khoản dịch vụ và khiến tài khoản bị khóa. Bạn tự chịu trách nhiệm, không dùng để spam hay vi phạm pháp luật.

Tài liệu đầy đủ: [bach205.gitbook.io/zalo-api-sdk](https://bach205.gitbook.io/zalo-api-sdk/)

## Cài đặt

```bash
npm install zalo-api-sdk
# hoặc
pnpm add zalo-api-sdk
```

## Bắt đầu nhanh

### Đăng nhập bằng mã QR

```js
import { writeFile } from "node:fs/promises";
import { Zalo, LoginQRCallbackEventType } from "zalo-api-sdk";

const zalo = new Zalo();

const api = await zalo.loginQR({}, async (event) => {
    if (event.type === LoginQRCallbackEventType.QRCodeGenerated) {
        await event.actions.saveToFile("qr.png"); // mở file này và quét bằng app Zalo
    }
    if (event.type === LoginQRCallbackEventType.GotLoginInfo) {
        // Lưu lại để lần sau đăng nhập không cần quét QR
        await writeFile("credentials.json", JSON.stringify(event.data));
    }
});
```

`credentials.json` cho phép truy cập tài khoản của bạn: không commit và không chia sẻ file này.

### Đăng nhập bằng cookie đã lưu

```js
import { readFile } from "node:fs/promises";
import { Zalo } from "zalo-api-sdk";

const { cookie, imei, userAgent } = JSON.parse(await readFile("credentials.json", "utf8"));
const api = await new Zalo().login({ cookie, imei, userAgent });
```

### Nhận và trả lời tin nhắn

```js
import { ThreadType } from "zalo-api-sdk";

api.listener.on("message", async (message) => {
    if (message.isSelf || typeof message.data.content !== "string") return;

    if (message.type === ThreadType.User) {
        await api.sendMessage("Đã nhận tin nhắn của bạn", message.threadId, message.type);
    }
});

api.listener.on("error", console.error);
api.listener.start({ retryOnClose: true });
```

Mỗi tài khoản chỉ nên có một kết nối nghe tại một thời điểm.

Các sự kiện khác: `reaction`, `undo`, `typing`, `friend_event`, `group_event`, `connected`, `disconnected`, `closed`.

## Ví dụ thường dùng

`api` là đối tượng trả về sau khi đăng nhập.

```js
import { ThreadType } from "zalo-api-sdk";

// Gửi tin nhắn (mặc định là chat cá nhân)
await api.sendMessage("Xin chào", userId);
await api.sendMessage("Chào cả nhóm", groupId, ThreadType.Group);

// Gửi kèm file
await api.sendMessage({ msg: "Báo giá", attachments: "./bao-gia.pdf" }, userId);

// Bạn bè
const friends = await api.getAllFriends();
const user = await api.findUser("0912345678");
await api.sendFriendRequest("Chào bạn, kết bạn nhé", user.uid);
await api.acceptFriendRequest(userId);

// Nhóm
const group = await api.createGroup({ name: "Nhóm dự án", members: [userId1, userId2] });
await api.addUserToGroup(userId3, group.groupId);
```

## Đồng bộ tin nhắn cũ từ điện thoại

`syncMessagesFromPhone` (từ bản 1.3.0) lấy hội thoại và tin nhắn đang lưu trên điện thoại, giống nút "Đồng bộ tin nhắn" của Zalo Web. Điện thoại phải đang online và bạn cần bấm xác nhận trên đó.

Hàm dùng chung kết nối của `api.listener`, nên phải chờ listener nhận khóa (`cipher_key`) trước khi gọi. Nếu listener đã chạy và đã nhận khóa thì bỏ qua ba dòng đầu.

```js
import { once } from "node:events";

const ready = once(api.listener, "cipher_key");
api.listener.start();
await ready;

const { conversations, errors } = await api.syncMessagesFromPhone({
    from: Date.now() - 3 * 24 * 60 * 60 * 1000, // mặc định là 14 ngày
    onProgress: (progress) => console.log(progress.type),
});
console.log(conversations.length, errors.length);
```

Lỗi được ném ra dưới dạng `ZaloSyncError`. Để giải mã dữ liệu, thư viện tải module WebAssembly của Zalo từ chat.zalo.me và chạy nó trong tiến trình của bạn, nên tính năng này có thể ngừng hoạt động khi Zalo Web thay đổi.

Xem đầy đủ tùy chọn (lưu theo từng đợt, tự nối lại, hủy giữa chừng) tại [syncMessagesFromPhone](docs/api/syncmessagesfromphone.md).

## Tính năng chính

| Nhóm chức năng | Phương thức tiêu biểu |
|---|---|
| Tin nhắn | `sendMessage`, `sendSticker`, `sendVideo`, `sendVoice`, `forwardMessage`, `undo`, `addReaction`, `syncMessagesFromPhone` |
| Bạn bè | `getAllFriends`, `findUser`, `getMultiUsersByPhones`, `sendFriendRequest`, `blockUser` |
| Nhóm | `createGroup`, `addUserToGroup`, `getGroupInfo`, `getRelatedFriendGroup`, `getCloudMessage` |
| Bình chọn | `createPoll`, `votePoll`, `addPollOptions`, `sharePoll`, `lockPoll` |
| Sticker và GIF | `searchSticker`, `getStickerCategories`, `searchGiphyGif`, `getGiphyGifTrending` |

Danh sách đầy đủ nằm trong [`src/apis`](src/apis), tài liệu chi tiết trong [`docs`](docs/README.md).

## Phát triển

```bash
pnpm install
pnpm build   # build ESM và CommonJS vào dist/
pnpm test    # unit test với transport giả lập
```

`pnpm test:smoke` gọi tới Zalo thật bằng tài khoản của bạn, xem [`test/smoke.mjs`](test/smoke.mjs) trước khi chạy.

`pnpm test:sync-crypto` kiểm tra đồng bộ từ điện thoại còn khớp với bản web Zalo hiện tại, không cần đăng nhập. `pnpm test:sync-phone` đồng bộ thật với điện thoại của bạn.

## Đóng góp và báo lỗi

Mở issue hoặc pull request tại [github.com/bach205/zalo-api](https://github.com/bach205/zalo-api/issues).

## Giấy phép và nguồn gốc

Phát hành theo giấy phép MIT, xem [LICENSE](LICENSE).

Dự án được fork từ [zalo-api-final](https://github.com/hiennguyen270995/zalo-api-final) của hiennguyen270995.

Phần đồng bộ từ điện thoại được phát triển dựa trên [zca-js](https://github.com/RFS-ADRENO/zca-js) 2.4.0 (MIT), thông tin bản quyền nằm trong [LICENSE](LICENSE).
