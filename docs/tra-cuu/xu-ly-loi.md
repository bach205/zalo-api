---
description: Ý nghĩa mã lỗi và cách khắc phục
---

# Xử lý lỗi

zalo-api-sdk ném `ZaloApiError` cho lỗi API và `ZaloSyncError` cho lỗi đồng bộ từ điện thoại.

## ZaloApiError

Có `message` và `code` (số do Zalo trả về, hoặc `null`). Với `getCloudMessage`, mã `-69` nghĩa là đã hết dữ liệu.

## ZaloSyncError

| `code` | Ý nghĩa |
|---|---|
| `SyncErrorCode.ConnectionClosed` | Listener chưa kết nối hoặc bị ngắt |
| `SyncErrorCode.Cancelled` | Người gọi đã dừng đồng bộ |
| `SyncDeviceStatus.*` | Điện thoại từ chối, hủy, bận, thiếu bộ nhớ hoặc đã đăng xuất |
| `null` | Hết giờ chờ hoặc dữ liệu không đọc được |

## Listener bị ngắt kết nối

| Mã | `CloseReason` |
|---|---|
| 1000 | `ManualClosure`: bạn tự dừng |
| 1006 | `AbnormalClosure`: mất kết nối bất thường |
| 3000 | `DuplicateConnection`: tài khoản mở thêm kết nối khác |
| 3003 | `KickConnection`: bị Zalo ngắt |
