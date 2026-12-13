# Solva — Kế hoạch Triển khai theo Lát cắt dọc (Implementation Plan)

> **Trạng thái:** Đã chốt (Gate 4)  
> **Tham chiếu:** [01-product-prd.md](./01-product-prd.md) · [02-system-architecture.md](./02-system-architecture.md) · [DESIGN.md](./DESIGN.md)

---

## 1. Chiến lược Triển khai (Vertical Slices)

Mỗi lát cắt đi xuyên suốt **Database/Schema → Backend Hono API → Frontend UI/TanStack Query → Kiểm thử & Visual QA**, đảm bảo sau mỗi lát cắt đều có chức năng chạy thật đầu-cuối, `typecheck`, `lint`, `build`, `test` đều `PASS` trước khi commit.

| Lát cắt | Phạm vi chính | Đầu ra chạy được |
|---|---|---|
| **Slice 0: Foundation & DB** | Khởi tạo monorepo `npm workspaces` (`shared`, `server`, `client`), `Dockerfile`, `docker-compose.dev.yml`, `.env.example`, Drizzle schema + SQL migration đầu tiên, Design Tokens CSS + UI Primitives (`Button`, `Input`, `Modal`, `Toast`, `Skeleton`), `/api/v1/health`. | Server & Client chạy local + Docker build thành công; PostgreSQL migrate sạch 5 bảng. |
| **Slice 1: Auth & Data Isolation** | API `register`, `login`, `logout`, `me` (session cookie `HttpOnly` + `bcryptjs` + rate limit), `requireAuth` middleware, trang `/login`, `/register`, `ProtectedRoute` giữ URL đích. | Đăng ký/Đăng nhập/Đăng xuất thật; hết phiên tự chuyển về `/login`; dữ liệu cách ly theo `user_id`. |
| **Slice 2: Projects & Sections** | API CRUD `projects` (kèm thống kê `totalTasks`/`completedTasks`), `archiveProject`, `deleteProject` (`move_to_inbox` hoặc `delete_tasks`), CRUD `sections`; Sidebar danh sách dự án + thanh tiến độ, trang `/projects/:id`, modal Xác nhận xóa dự án, mục Dự án đã lưu trữ. | Tạo/Sửa/Lưu trữ/Xóa dự án, thêm/sửa/xóa `Sections`, thanh tiến độ cập nhật chính xác. |
| **Slice 3: Tasks, Quick Add, Smart Views & Optimistic Undo** | API CRUD `tasks`, `toggle`, `reschedule-overdue`; 4 góc nhìn (`Inbox`, `Hôm nay` + khối `Quá hạn`, `Sắp tới`, `Đã hoàn thành`), `Quick Add Modal` (`Q`, tự nhận ngữ cảnh Dự án/Ngày), `TaskDetailPanel`, lọc ưu tiên `P1–P4`, Optimistic UI + **Undo Toast 5 giây** + rollback khi lỗi. | Toàn bộ luồng quản lý việc hằng ngày chạy mượt < 2 giây, đủ 4 trạng thái UI. |
| **Slice 4: Command Palette (`⌘K`) & Drag-and-Drop Reorder** | API `GET /api/v1/search` & `PATCH /api/v1/tasks/reorder` (Fractional Indexing); tích hợp `cmdk` cho `Cmd/Ctrl + K` và `@dnd-kit` cho kéo-thả sắp xếp task trong danh sách / giữa các `Sections`. | Tìm kiếm tức thì bằng bàn phím và kéo-thả sắp xếp lưu thứ tự bền vững trong DB. |

---

## 2. Bảng Mã ca Nghiệm thu (Test Cases — MVP 1)

| Mã ca | Lát cắt | Kịch bản kiểm tra | Kết quả kỳ vọng |
|---|---|---|---|
| **TC-01** | Slice 0 | Gọi `GET /api/v1/health` khi PostgreSQL đang chạy | Trả về `200 OK` `{ ok: true, db: "connected" }` |
| **TC-02** | Slice 1 | Đăng ký tài khoản mới hợp lệ trên `/register` | Tạo user + session cookie `HttpOnly`, chuyển thẳng vào `/today` |
| **TC-03** | Slice 1 | Đăng nhập sai mật khẩu hoặc đăng ký email đã tồn tại | Hiển thị lỗi tiếng Việt rõ ràng (`401`/`409`), không crash |
| **TC-04** | Slice 1 | Truy cập `/today` hoặc gọi `/api/v1/tasks` khi chưa đăng nhập | UI chuyển về `/login`; API trả về `401 UNAUTHORIZED` |
| **TC-05** | Slice 1 | Tài khoản A tạo task/dự án; Tài khoản B đăng nhập và gọi API đọc/sửa ID của A | B chỉ thấy dữ liệu của B; mọi thao tác vào ID của A trả về `404`/`403` |
| **TC-06** | Slice 2 | Tạo dự án mới (tên, màu, icon) và thêm 2 `Sections` bên trong | Dự án hiện ngay trên Sidebar với tiến độ `0/0`; trang `/projects/:id` hiển thị 2 sections |
| **TC-07** | Slice 2 | Lưu trữ (`Archive`) dự án rồi khôi phục (`Unarchive`) | Dự án ẩn khỏi danh sách chính, xuất hiện ở mục Đã lưu trữ và khôi phục nguyên vẹn |
| **TC-08** | Slice 2 | Xóa dự án đang có công việc bên trong | Hiện modal cảnh báo rõ số công việc ảnh hưởng; cho phép chọn chuyển về `Inbox` hoặc xóa cùng dự án |
| **TC-09** | Slice 3 | Nhấn phím `Q` khi đang ở `/projects/:id` hoặc `/today` và nhập tiêu đề + `Enter` | `Quick Add` tự chọn sẵn Dự án (hoặc Hôm nay), tạo task trong ≤ 2s |
| **TC-10** | Slice 3 | Bấm `Enter` trong `Quick Add` khi tiêu đề rỗng / toàn khoảng trắng | Chặn submit, báo lỗi validation ngay tại ô tiêu đề |
| **TC-11** | Slice 3 | Bấm checkbox hoàn thành task rồi bấm `Hoàn tác` trong Undo Toast 5s | Tiến độ dự án tăng ngay rồi quay lại đúng trạng thái & vị trí cũ khi hoàn tác |
| **TC-12** | Slice 3 | Tạo task có `due_date` quá khứ, mở `/today` và bấm `Dời tất cả sang hôm nay` | Khối `Quá hạn` biến mất, các task được chuyển sang khối `Hôm nay` |
| **TC-13** | Slice 3 | Mở `/upcoming` và `/completed`, khôi phục 1 task đã hoàn thành | `/upcoming` nhóm đúng theo ngày; khôi phục ở `/completed` đưa task về danh sách chưa xong |
| **TC-14** | Slice 3 | Lọc công việc theo mức ưu tiên `P1–P4` và sửa chi tiết task trong Panel | Danh sách lọc chính xác; cập nhật tiêu đề/mô tả/hạn/ưu tiên lưu bền vững |
| **TC-15** | Slice 3 | Giả lập API lỗi (`500` hoặc mất mạng) khi toggle hoàn thành / tải danh sách | Optimistic UI rollback về trạng thái cũ; hiện trạng thái `Error` kèm nút `Thử lại` |
| **TC-16** | Slice 4 | Nhấn `Cmd/Ctrl + K`, gõ từ khóa tìm dự án hoặc công việc | Hiện kết quả tức thì, nhấn `Enter` nhảy thẳng tới màn hình đích |
| **TC-17** | Slice 4 | Kéo-thả đổi thứ tự task trong cùng danh sách hoặc sang `Section` khác rồi reload | Thứ tự mới và `section_id` được giữ nguyên sau khi tải lại trang |
| **TC-18** | Slice 4 | Kiểm tra giao diện trên Desktop (`1440px`) và Mobile (`390px`) | Đủ 4 trạng thái UI, không tràn ngang, Drawer Mobile hoạt động mượt, đạt chuẩn `DESIGN.md` |
