# Solva — Đặc tả Sản phẩm (Product Requirements Document — MVP 1)

> **Trạng thái:** Đã chốt (MVP 1)  
> **Phiên bản:** v1.0 (MVP)  
> **Cập nhật lần cuối:** 2026-12-13

---

## 1. Tổng quan sản phẩm (Vision & Positioning)

- **Tên ứng dụng:** **Solva**
- **Mô tả ngắn:** Ứng dụng quản lý công việc (To-do list) và dự án cá nhân tối giản, tốc độ cao.
- **Định vị sản phẩm:** Kết hợp **tốc độ nhập liệu dưới 2 giây** (theo tinh thần Todoist / Linear) với **không gian làm việc gọn gàng, tĩnh lặng** (theo tinh thần Things 3), giúp người dùng nhìn thấy ngay tiến độ từng dự án mà không bị ngợp bởi các công cụ quản trị cồng kềnh.

---

## 2. Đối tượng người dùng, Phân quyền & Bối cảnh sử dụng

### 2.1. Đối tượng mục tiêu (Target Audience)
- **Người dùng cá nhân** (nhân viên tri thức, lập trình viên, sinh viên, freelancer) cần một nơi duy nhất để ghi nhanh mọi đầu việc hằng ngày và gom nhóm chúng theo từng dự án rõ ràng.

### 2.2. Vai trò & Phân quyền (Roles & Permissions)

| Vai trò | Phạm vi truy cập | Quyền hạn |
|---|---|---|
| `Guest` (Chưa đăng nhập) | Chỉ truy cập màn hình Đăng nhập, Đăng ký, Quên mật khẩu | Không truy cập được dữ liệu công việc hoặc dự án |
| `Authenticated User` (Người dùng đã đăng nhập) | Toàn bộ Workspace cá nhân | Toàn quyền Tạo / Xem / Sửa / Lưu trữ / Xóa đối với Dự án, Phân mục (Section) và Công việc thuộc sở hữu của mình |

- **Cô lập dữ liệu (Data Isolation):** Mọi truy vấn và thao tác đều gắn chặt với `user_id`. Người dùng chỉ nhìn thấy và chỉnh sửa được dữ liệu của chính mình, đồng bộ xuyên suốt trên mọi thiết bị đã đăng nhập.

### 2.3. Bối cảnh sử dụng
- **Nền tảng:** Web App tối ưu cho **Desktop trước** (hỗ trợ điều hướng và nhập nhanh bằng bàn phím như `Q` để mở Quick Add, `Cmd/Ctrl + K` để tìm kiếm/chuyển nhanh), đồng thời thiết kế **Responsive** mượt mà trên trình duyệt Mobile.

---

## 3. Bài toán & Giá trị cốt lõi (Problem & Core Value)

| Nỗi đau hiện tại | Giải pháp của Solva | Giá trị mang lại |
|---|---|---|
| Ghi chú rải rác ở nhiều nơi, dễ quên hạn chót | Hộp thư đến (`Inbox`) + Góc nhìn `Hôm nay` & `Sắp tới` tập trung | Không bỏ sót việc cần làm trong ngày |
| Công cụ quản lý dự án lớn (Jira, Asana...) quá nhiều trường nhập gây ngại mở app | Thanh `Quick Add` tức thì (< 2 giây), tự nhận ngữ cảnh Dự án/Ngày đang xem | Giảm tối đa ma sát khi nảy ra ý tưởng hoặc đầu việc mới |
| To-do list phẳng không thấy được bức tranh lớn theo từng mục tiêu | Gom việc theo `Dự án` kèm `Sections` và thanh tiến độ (`done/total` & `%`) | Nắm bắt ngay tiến độ từng dự án mà không rối mắt |

---

## 4. Phạm vi MVP 1 (Scope)

### 4.1. Trong phạm vi (In-Scope — Bản MVP 1)

1. **Xác thực & Đồng bộ tài khoản:**
   - Đăng ký tài khoản mới, Đăng nhập, Đăng xuất, Quên / Đặt lại mật khẩu.
   - Đồng bộ dữ liệu thời gian thực hoặc tức thì giữa các thiết bị qua tài khoản cá nhân.

2. **4 Góc nhìn thông minh (Smart Views):**
   - `Inbox`: Nơi hứng mọi công việc chưa phân loại dự án.
   - `Hôm nay`: Hiển thị việc có hạn chót (`due_date`) là hôm nay, kèm khối **Quá hạn (`Overdue`)** nổi bật ở trên cùng với nút dời nhanh.
   - `Sắp tới`: Hiển thị các công việc có hạn chót trong những ngày tiếp theo, nhóm theo từng ngày.
   - `Đã hoàn thành`: Lưu lịch sử các việc đã xong, cho phép tìm lại hoặc khôi phục về trạng thái chưa hoàn thành.

3. **Quản lý Dự án (Projects):**
   - Tạo, xem, đổi tên, chỉnh màu sắc và chọn biểu tượng tối giản cho dự án.
   - Thanh tiến độ hiển thị trực tiếp tỷ lệ hoàn thành (`done/total` và `%`).
   - Chia nhóm bên trong dự án bằng **Phân mục (`Sections`)** (ví dụ: *Chuẩn bị*, *Đang làm*, *Kiểm tra*).
   - Hỗ trợ **Lưu trữ (`Archive`)** dự án đã xong để giữ sidebar gọn gàng và **Xóa (`Delete`)** dự án kèm hộp thoại xác nhận nêu rõ số lượng công việc bị ảnh hưởng.

4. **Quản lý Công việc (Tasks):**
   - `Quick Add` siêu nhanh (< 2 giây): nhập tiêu đề và nhấn `Enter` để lưu ngay; tự động điền sẵn Dự án hoặc Ngày đến hạn theo màn hình người dùng đang đứng.
   - Thuộc tính công việc: Tiêu đề (bắt buộc), Mô tả ngắn, Dự án (tùy chọn, mặc định `Inbox`), Phân mục (`Section`), Hạn chót (`due_date`), Mức ưu tiên (`P1` Cao / `P2` Trung bình / `P3` Thấp / `P4` Không).
   - Kéo-thả sắp xếp thứ tự công việc trong danh sách/phân mục; lọc nhanh theo mức ưu tiên hoặc trạng thái.
   - Đánh dấu hoàn thành kèm **Undo toast trong 5 giây** để hoàn tác ngay nếu bấm nhầm.

5. **Tìm kiếm nhanh (`Cmd/Ctrl + K`):**
   - Hộp thoại tìm kiếm tức thì theo tên công việc và tên dự án, cho phép nhảy thẳng tới kết quả bằng bàn phím hoặc chuột.

6. **Ghi chú nhanh bằng Chatbot AI (v1.1):**
   - Mở nhanh bằng phím tắt `A` hoặc nút **Ghi chú AI** trên Sidebar / header Mobile.
   - Cho phép nhập ghi chú tự nhiên bằng tiếng Việt, AI tự tách thành danh sách công việc đề xuất (tự khớp dự án hiện có, tính hạn chót từ ngày hôm nay, gợi ý mức ưu tiên P1–P4), hiển thị thẻ xem trước để chỉnh sửa/tích chọn rồi lưu hàng loạt 1 click.

### 4.2. Ngoài phạm vi (Out-of-Scope — Backlog v1.1+)
- Làm việc nhóm, mời thành viên, chia sẻ dự án hoặc phân quyền Owner/Member.
- Góc nhìn Kanban kéo-thả cột, Lịch biểu (Calendar) lưới tháng/tuần, biểu đồ Gantt.
- Công việc con (`Subtasks`) nhiều cấp lồng nhau.
- Lặp lại định kỳ phức tạp (`Recurring` theo chu kỳ tùy biến).
- Hệ thống nhãn (`Tags`) đa chiều độc lập với Dự án.
- Đính kèm tệp tin, trình soạn thảo Markdown nâng cao / block editor.
- Bộ đếm Pomodoro / Time tracking gắn vào task.
- Thông báo đẩy (Push notification) hệ điều hành và chế độ Offline-first hoàn toàn.

---

## 5. Luồng nghiệp vụ cốt lõi & Nhánh ngoại lệ (User Flows & Edge Cases)

### 5.1. Vòng đời công việc tổng quát

```mermaid
flowchart LR
    A["Quick Add (Q / Nut +)"] -->|"Co chon Du an"| B["Du an / Section"]
    A -->|"Khong chon Du an"| C["Inbox"]
    B --> D{"Co han chot?"}
    C --> D
    D -->|"Hom nay"| E["Goc nhin Hom nay"]
    D -->|"Qua han"| F["Khoi Qua han (Doi nhanh)"]
    D -->|"Tuong lai"| G["Goc nhin Sap toi"]
    E --> H["Danh dau Hoan thanh"]
    F --> H
    G --> H
    B --> H
    C --> H
    H -->|"Undo Toast (5s)"| I["Khoi phuc ve danh sach cu"]
    H -->|"Sau 5s"| J["Luu tai Da hoan thanh"]
```

### 5.2. Chi tiết 6 luồng chính & Xử lý ngoại lệ

1. **Onboarding lần đầu:**
   - *Luồng chuẩn:* Người dùng đăng ký/đăng nhập lần đầu → hệ thống tạo sẵn không gian `Inbox` trống gọn (hoặc 1 dự án mẫu tùy chọn có thể xóa dễ dàng) → đưa thẳng vào màn hình `Hôm nay` / `Inbox` với nút `Quick Add` nổi bật.
   - *Ngoại lệ:* Sai định dạng email, mật khẩu yếu hoặc email đã tồn tại → hiển thị thông báo lỗi rõ ràng ngay tại trường nhập, không làm mất dữ liệu các trường khác.

2. **Quick Add theo ngữ cảnh:**
   - *Luồng chuẩn:* Nhấn phím `Q` hoặc nút `+ Thêm việc` → mở thanh nhập liệu nhanh. Nếu đang ở trang Dự án A, trường Dự án tự chọn sẵn là A; nếu đang ở `Hôm nay`, hạn chót tự chọn sẵn là hôm nay. Nhấn `Enter` để tạo và giữ hộp nhập sẵn sàng cho việc tiếp theo (hoặc `Esc` để đóng).
   - *Ngoại lệ:*
     - Tiêu đề rỗng hoặc chỉ có khoảng trắng → chặn submit, rung nhẹ hoặc hiện gợi ý nhập tiêu đề.
     - Mất kết nối mạng khi lưu → giữ nguyên nội dung người dùng vừa gõ trong ô nhập, hiển thị thông báo lỗi kèm nút `Thử lại`, không làm mất chữ.

3. **Hoàn thành công việc & Undo Toast (Optimistic UI):**
   - *Luồng chuẩn:* Bấm checkbox hoàn thành → giao diện cập nhật ngay lập tức (Optimistic UI), thanh tiến độ dự án tăng tương ứng, đồng thời hiện Undo Toast trong 5 giây. Nếu bấm `Hoàn tác` trong 5 giây → trả việc về đúng vị trí cũ.
   - *Ngoại lệ:* API cập nhật thất bại → tự động rollback trạng thái checkbox và thanh tiến độ về trước đó, hiện thông báo lỗi ngắn gọn.

4. **Xử lý công việc Quá hạn (`Overdue`):**
   - *Luồng chuẩn:* Tại màn hình `Hôm nay`, nếu có việc có `due_date < hôm nay` chưa hoàn thành, gom vào khối `Quá hạn` ở đầu trang kèm nút **`Dời tất cả sang hôm nay`** hoặc dời từng việc.
   - *Ngoại lệ:* Bấm nhầm `Dời tất cả sang hôm nay` → cung cấp toast hoàn tác hoặc cho phép chỉnh lại ngày trực tiếp từng việc.

5. **Lưu trữ (`Archive`) & Xóa (`Delete`) Dự án:**
   - *Luồng chuẩn:* Người dùng có thể `Lưu trữ` dự án đã hoàn tất để ẩn khỏi danh sách chính (vẫn có thể xem lại/khôi phục trong mục Dự án đã lưu trữ). Khi chọn `Xóa`, hệ thống mở modal xác nhận nêu rõ: *"Dự án này đang có X công việc chưa hoàn thành. Xác nhận xóa?"*.
   - *Ngoại lệ:* Dự án trống (0 công việc) → vẫn xác nhận ngắn gọn trước khi xóa vĩnh viễn để tránh bấm nhầm.

6. **Hết phiên đăng nhập & Trạng thái trống (Empty States):**
   - *Hết phiên (401/Expired Token):* Tự động điều hướng về màn hình Đăng nhập kèm thông báo *"Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại"*, sau khi đăng nhập lại đưa về đúng trang trước đó.
   - *Trạng thái trống:* Mọi góc nhìn (`Inbox`, `Hôm nay`, `Sắp tới`, `Dự án`, `Kết quả tìm kiếm`) đều có màn hình trống thân thiện với 1 câu hướng dẫn và nút hành động trực tiếp (ví dụ: `+ Thêm việc đầu tiên`).

---

## 6. Tiêu chí nghiệm thu & Thước đo thành công (Success Criteria)

| Hạng mục | Tiêu chí đo lường cụ thể (MVP 1) |
|---|---|
| **Tốc độ nhập liệu** | Thao tác từ lúc mở `Quick Add` đến lúc tạo xong 1 công việc (chỉ có tiêu đề) hoàn tất trong **≤ 3 giây** (không bắt buộc rời bàn phím). |
| **Theo dõi tiến độ dự án** | Mọi dự án đều hiển thị chính xác số việc đã xong / tổng số việc (`done/total`) và `%` tiến độ, cập nhật tức thì khi thêm/xóa/hoàn thành task. |
| **Đồng bộ & Cô lập dữ liệu** | Dữ liệu thay đổi trên thiết bị A xuất hiện trên thiết bị B sau khi tải lại/đồng bộ; Tài khoản A **không thể** đọc hoặc sửa dữ liệu của Tài khoản B. |
| **Độ ổn định giao diện (Responsive)** | Hiển thị đầy đủ chức năng cốt lõi, không tràn ngang (horizontal overflow), không vỡ bố cục trên cả **Desktop (1440px)** và **Mobile (390px)**. |
| **Xử lý lỗi & Hoàn tác** | Có Undo Toast 5 giây khi hoàn thành việc; có xác nhận rõ ràng trước khi xóa dự án; có đủ 4 trạng thái UI (`loading`, `empty`, `error`, `populated`) ở mọi màn hình chính. |
