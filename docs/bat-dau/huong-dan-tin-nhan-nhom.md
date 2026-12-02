---
description: Hướng dẫn đọc và gửi tin nhắn nhóm Zalo (dành cho dev và agent thực thi)
---

# Hướng dẫn đọc / gửi tin nhắn nhóm

Tài liệu mô tả **input → output** của từng bước để một agent có thể làm theo mà không cần đọc source.
Mọi chi tiết dưới đây đã được đối chiếu với source (`src/apis/listen.ts`, `src/apis/sendMessage.ts`, `src/models/Message.ts`, `src/zalo.ts`).

> Phạm vi: **tin nhắn nhóm** (`ThreadType.Group`). Tin nhắn 1-1 dùng cùng API, chỉ khác `ThreadType.User`.

---

## 0. Điều kiện tiên quyết

| Mục | Yêu cầu |
|---|---|
| Node.js | `>= 18` (theo `engines` trong `package.json`) |
| Package manager | `pnpm` |
| Cài đặt | `pnpm install` |
| Tài khoản Zalo | Tài khoản đã là **thành viên** của nhóm cần đọc/gửi |
| Thông tin đăng nhập | `cookie`, `imei`, `userAgent` (xem mục 1) |

Import trong repo này: `import { Zalo, ThreadType } from "../src/index.js"` (như `test/test.ts`).
Khi dùng như thư viện: tên package trong `package.json` là `zalo-api-sdk`, nhưng các file docs cũ ghi `zalo-api-final`. Hãy kiểm tra tên package thực tế trước khi viết import.

---

## 1. Đăng nhập

### Cách A — bằng cookie / imei / userAgent

**Input**

```ts
import { Zalo } from "../src/index.js";

const zalo = new Zalo({
    selfListen: false, // true = nhận cả tin do chính tài khoản này gửi
    logging: true,     // in log nội bộ
});

const api = await zalo.login({
    cookie: [/* mảng cookie đã export từ trình duyệt đã đăng nhập chat.zalo.me */],
    imei: "<imei>",
    userAgent: "<userAgent dùng khi lấy cookie>",
    language: "vi",
});
```

**Output**: đối tượng `api` (class `API`). Khi thành công, log in ra `Logged in as <uid>`.
`api.getOwnId()` trả về `uid` của tài khoản hiện tại (`string`).

**Lỗi**: `ZaloApiError("Đăng nhập thất bại")` nếu cookie / imei / userAgent sai hoặc hết hạn.

### Cách B — quét QR

```ts
const api = await zalo.loginQR(
    { userAgent: "<tuỳ chọn>", language: "vi", qrPath: "./qr.png" },
    (event) => {
        // event.type === LoginQRCallbackEventType.GotLoginInfo
        // → event.data = { cookie, imei, userAgent }  — hãy lưu lại để lần sau dùng Cách A
        console.log(event.type);
    },
);
```

**Output**: cùng đối tượng `api` như Cách A. Callback cho phép lưu `cookie`, `imei`, `userAgent` để đăng nhập lại mà không cần quét QR.

> ⚠️ Cookie và imei là thông tin nhạy cảm. Không commit vào git, không in ra log. Đọc từ biến môi trường hoặc file nằm trong `.gitignore`.

---

## 2. Đọc tin nhắn nhóm (realtime)

### Input

```ts
import { ThreadType } from "../src/index.js";

api.listener.on("message", (message) => {
    if (message.type !== ThreadType.Group) return; // chỉ xử lý tin nhóm
    if (message.isSelf) return;                    // bỏ qua tin của chính mình

    console.log(message.threadId, message.data.uidFrom, message.data.content);
});

api.listener.start({ retryOnClose: true }); // tự kết nối lại khi socket đóng
```

Có thể dùng `api.listener.onMessage(cb)` thay cho `.on("message", cb)`. Cả hai đều nhận cùng đối tượng `message`.

### Output — đối tượng `GroupMessage`

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `type` | `ThreadType.Group` | Luôn là `Group` với tin nhóm |
| `threadId` | `string` | **ID nhóm** — dùng làm tham số `threadId` khi gửi trả lời |
| `isSelf` | `boolean` | `true` nếu tin do chính tài khoản đang đăng nhập gửi |
| `data.msgId` | `string` | ID tin nhắn |
| `data.cliMsgId` | `string` | ID tin nhắn phía client |
| `data.uidFrom` | `string` | **ID người gửi** |
| `data.idTo` | `string` | ID nhóm (trùng `threadId`) |
| `data.dName` | `string` | Tên hiển thị của người gửi |
| `data.ts` | `string` | Timestamp (ms, dạng chuỗi) |
| `data.msgType` | `string` | Loại tin (ví dụ `webchat`, `chat.photo`, `chat.sticker`…) |
| `data.content` | `string` hoặc `object` | **Text → `string`**. Ảnh, file, sticker… → `object` |
| `data.mentions` | `TMention[] \| undefined` | Danh sách người được tag: `{ uid, pos, len, type }` (`type: 1` là tag cả nhóm) |
| `data.quote` | `TQuote \| undefined` | Tin được trích dẫn (nếu đây là tin trả lời) |
| `data.ttl` | `number` | Thời gian tồn tại của tin |

Quy ước khi xử lý:
- **Luôn kiểm tra `typeof message.data.content === "string"`** trước khi coi nó là text.
- Tin nhóm **do mình gửi** chỉ xuất hiện khi `new Zalo({ selfListen: true })`, và lúc đó `data.uidFrom` được thay bằng `uid` của mình.

### Các sự kiện liên quan

| Sự kiện | Khi nào | Payload |
|---|---|---|
| `"message"` | Có tin mới (nhóm và 1-1) | `Message` |
| `"undo"` | Một tin bị thu hồi | `Undo` |
| `"group_event"` | Thành viên vào/ra, đổi tên nhóm… | `GroupEvent` (xem `docs/listener/group_event.md`) |
| `"old_messages"` | Sau khi gọi `requestOldMessages` | `[messages: Message[], type: ThreadType]` |

### Lấy lại lịch sử tin nhóm

```ts
api.listener.on("old_messages", (messages, type) => {
    if (type !== ThreadType.Group) return;
    for (const m of messages) console.log(m.threadId, m.data.content);
});

api.listener.requestOldMessages(ThreadType.Group);          // lấy lô đầu
api.listener.requestOldMessages(ThreadType.Group, lastId);  // lấy tiếp, lastId = msgId của tin cũ nhất đã nhận
```

Hàm này **không trả về giá trị**. Kết quả đến qua sự kiện `"old_messages"`.
Chỉ gọi sau khi `listener.start()` đã kết nối (trong `onConnected`).

---

## 3. Gửi tin nhắn vào nhóm

### Chữ ký

```ts
api.sendMessage(
    message: string | MessageContent,
    threadId: string,                    // ID NHÓM
    type: ThreadType = ThreadType.User,  // ⚠️ mặc định là User → PHẢI truyền ThreadType.Group
): Promise<SendMessageResponse>
```

### Output (khi thành công)

```ts
{
    message: { msgId: number } | null,     // null nếu chỉ gửi attachment
    attachment: { msgId: number }[],       // rỗng nếu không có attachment
}
```

### Lỗi (`ZaloApiError`)

| Thông báo | Nguyên nhân |
|---|---|
| `Missing message content` | Không có `msg` và cũng không có attachment |
| `Missing threadId` | `threadId` rỗng |
| `Exceed maximum file of N` | Số attachment vượt giới hạn |
| `Invalid mentions: total mention characters exceed message length` | Tổng `len` của các mention lớn hơn độ dài `msg` |
| `Failed to download attachment from URL: …` | Không tải được attachment dạng URL |
| `Failed to encrypt message` | Lỗi mã hoá tham số (thường do context/đăng nhập hỏng) |
| `This kind of 'webchat' quote type is not available` / `The 'group.poll' quote type is not available` | Trích dẫn loại tin không được hỗ trợ |

### 3.1 Gửi text

```ts
await api.sendMessage("Xin chào nhóm!", groupId, ThreadType.Group);
// → { message: { msgId: 123... }, attachment: [] }
```

### 3.2 Tag người dùng (chỉ hoạt động trong nhóm)

```ts
const msg = "Xin chào @Nam";
await api.sendMessage(
    {
        msg,
        mentions: [{ pos: msg.indexOf("@Nam"), len: "@Nam".length, uid: "<uid người được tag>" }],
    },
    groupId,
    ThreadType.Group,
);
```

- `pos` là vị trí ký tự `@` trong `msg`, `len` là độ dài chuỗi tag, gồm cả `@`.
- Tag cả nhóm: `uid: "-1"`.
- Mention có `pos < 0`, `len <= 0` hoặc thiếu `uid` sẽ bị bỏ qua. Mention chỉ có hiệu lực khi `type === ThreadType.Group`.

### 3.3 Định dạng chữ và độ quan trọng

```ts
import { TextStyle, Urgency } from "../src/index.js";

const text = "THÔNG BÁO";
await api.sendMessage(
    {
        msg: text,
        urgency: Urgency.Important, // Default | Important | Urgent
        styles: [
            { start: 0, len: text.length, st: TextStyle.Bold },
            { start: 0, len: text.length, st: TextStyle.Red },
        ],
    },
    groupId,
    ThreadType.Group,
);
```

### 3.4 Trả lời kèm trích dẫn (quote)

⚠️ Truyền **`message.data`**, **không** truyền cả `message`. Docs cũ (`docs/api/sendmessage.md`) ghi `quote: message` nhưng code cần các trường như `uidFrom`, `msgId`, `cliMsgId`, `ts`, `content`, `msgType`, `propertyExt`, `ttl`, và các trường này nằm trong `message.data`.

```ts
api.listener.on("message", async (message) => {
    if (message.type !== ThreadType.Group || message.isSelf) return;
    await api.sendMessage(
        { msg: "Đã nhận", quote: message.data },
        message.threadId,
        ThreadType.Group,
    );
});
```

### 3.5 Gửi file / ảnh / video / gif

```ts
import path from "node:path";

await api.sendMessage(
    {
        msg: "Mô tả (tuỳ chọn)",
        attachments: [
            path.resolve("./a.png"),              // đường dẫn local
            "https://example.com/b.jpg",          // hoặc URL http(s) — sẽ được tải về rồi gửi
        ],
    },
    groupId,
    ThreadType.Group,
);
```

Quy tắc:
- Có thể bỏ `msg` khi chỉ gửi attachment (đã sửa ở commit `fix: allow send attachments without a message`).
- Một ảnh `jpg/jpeg/png/webp` duy nhất: `msg` được dùng làm **chú thích gắn liền với ảnh**, trong cùng một tin.
- Các trường hợp khác có `msg`: **gửi 2 tin riêng** — text trước, attachment sau. Response sẽ có cả `message` và `attachment`.
- Nhiều ảnh: được gộp thành một nhóm ảnh (group layout).
- `gif` được upload riêng qua endpoint của User ngay cả khi gửi vào nhóm. **Chưa kiểm chứng** gif vào nhóm trên thực tế, nên hãy test trước khi dựa vào.
- `ttl` (ms) đặt thời gian tự huỷ của tin.

---

## 4. Lấy thông tin nhóm (để biết `groupId`)

| Hàm | Input | Output |
|---|---|---|
| `api.getAllGroups()` | — | `{ version, gridVerMap: { [groupId]: string } }`. **Chỉ có ID nhóm** (là các key của `gridVerMap`), không có tên |
| `api.getGroupInfo(groupId \| groupId[])` | `string` hoặc `string[]` | `{ gridInfoMap: { [groupId]: GroupInfo } }`, `GroupInfo` có `name`, `memberIds`, `adminIds`, `totalMember`, `creatorId`… |
| `api.getGroupMembersInfo(memberId \| memberId[])` | uid thành viên | `{ profiles: { [uid]: { displayName, zaloName, avatar, … } } }` |

Cách lấy danh sách nhóm kèm tên:

```ts
const { gridVerMap } = await api.getAllGroups();
const groupIds = Object.keys(gridVerMap);
const { gridInfoMap } = await api.getGroupInfo(groupIds);
for (const [id, info] of Object.entries(gridInfoMap)) console.log(id, info.name, info.totalMember);
```

Nếu danh sách nhóm lớn, nên gọi `getGroupInfo` theo từng lô nhỏ (ví dụ 50 ID một lần) thay vì một lần toàn bộ.

---

## 5. Kịch bản mẫu hoàn chỉnh (copy-paste)

Mục tiêu: lắng nghe mọi nhóm; khi ai đó nhắn `ping` thì bot trả lời `pong` có trích dẫn.

```ts
import { Zalo, ThreadType } from "../src/index.js";

const zalo = new Zalo({ selfListen: false, logging: true });

const api = await zalo.login({
    cookie: JSON.parse(process.env.ZALO_COOKIE!), // mảng cookie
    imei: process.env.ZALO_IMEI!,
    userAgent: process.env.ZALO_UA!,
    language: "vi",
});

api.listener.onConnected(() => console.log("Connected"));
api.listener.onClosed((reason) => console.log("Closed", reason));
api.listener.onError((e) => console.error("Error", e));

api.listener.on("message", async (message) => {
    if (message.type !== ThreadType.Group || message.isSelf) return;

    const { content } = message.data;
    if (typeof content !== "string") return;

    console.log(`[group ${message.threadId}] ${message.data.dName}: ${content}`);

    if (content.trim().toLowerCase() === "ping") {
        const res = await api.sendMessage(
            { msg: "pong", quote: message.data },
            message.threadId,
            ThreadType.Group,
        );
        console.log("Sent:", res); // { message: { msgId: ... }, attachment: [] }
    }
});

api.listener.start({ retryOnClose: true });
```

---

## 6. Checklist nghiệm thu

Agent nên tự kiểm tra các điểm sau (cần tài khoản Zalo thật và một nhóm để thử):

1. Đăng nhập xong, log có `Logged in as <uid>`.
2. Dùng **tài khoản Zalo khác** gửi `ping` vào nhóm → console in ra dòng `[group <id>] <tên>: ping`.
3. Bot gửi lại `pong` có trích dẫn → nhóm hiển thị tin trả lời, `sendMessage` resolve `{ message: { msgId }, attachment: [] }`.
4. Gửi thử một ảnh vào nhóm → resolve có `attachment.length === 1`.
5. Gửi thử tin có tag → người được tag nhận thông báo.
6. Thu hồi một tin trong nhóm → sự kiện `"undo"` được phát ra.

---

## 7. Lỗi thường gặp

| Triệu chứng | Nguyên nhân / cách xử lý |
|---|---|
| Tin gửi đi nhưng người nhận là cá nhân chứ không phải nhóm, hoặc báo lỗi | Quên truyền `ThreadType.Group` (mặc định là `User`) |
| Tag không hiển thị | `pos` / `len` sai so với vị trí thực trong `msg`, hoặc không phải nhóm |
| Không nhận được tin của chính mình | Cần `selfListen: true` |
| Listener tự đóng sau một lúc | Thêm `start({ retryOnClose: true })`; kiểm tra lý do ở `onClosed` |
| `quote` báo lỗi hoặc không hiển thị | Truyền `message.data`, không truyền `message`; không quote được tin `webchat` dạng object hoặc `group.poll` |
| `content` là object, không in được text | Đó là tin ảnh/file/sticker; chỉ `string` mới là text thuần |
| Đăng nhập thất bại | Cookie hết hạn hoặc `imei` / `userAgent` không khớp với phiên lấy cookie |

---

## 8. Việc chưa được kiểm chứng

- Chưa chạy thử với tài khoản Zalo thật. Toàn bộ tài liệu này đến từ việc đọc code.
- Gif gửi vào nhóm (xem 3.5).
- Cách chạy script TypeScript trong repo: script `test:feat` dùng `node test/feat.ts`, trong khi các file import có đuôi `.js`. Hãy kiểm tra lại lệnh chạy (ví dụ build ra `dist` bằng `pnpm build` rồi import từ `dist/index.js`, hoặc dùng runner TypeScript đã cài).
