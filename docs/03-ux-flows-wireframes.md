# Solva — Luồng Màn hình & Wireframes (UX Flows & States)

> **Trạng thái:** Đã chốt (Gate 3)  
> **Tham chiếu Design System:** [DESIGN.md](./DESIGN.md)

---

## 1. Sơ đồ Điều hướng Màn hình (Information Architecture)

```mermaid
flowchart TD
    G["Guest (Chưa đăng nhập)"] --> L["/login (Đăng nhập)"]
    L <--> R["/register (Đăng ký)"]
    L -->|Thành công| APP["App Shell (Protected)"]
    APP --> T["/today (Hôm nay — Mặc định)"]
    APP --> I["/inbox (Inbox)"]
    APP --> U["/upcoming (Sắp tới)"]
    APP --> C["/completed (Đã hoàn thành)"]
    APP --> P["/projects/:id (Chi tiết Dự án + Sections)"]
    APP --> QA["Quick Add Modal (Phím tắt Q)"]
    APP --> CMD["Command Palette (Phím tắt Cmd/Ctrl + K)"]
    T & I & U & P --> TD["Task Detail Panel (Sửa chi tiết / Xóa)"]
```

---

## 2. Wireframes Cốt lõi (Desktop 1440px & Mobile 390px)

### 2.1. App Shell & Màn hình `Hôm nay` (Desktop 1440px)

```text
+-----------------------+-------------------------------------------------------+
| SOLVA                 |  Hôm nay   Chủ nhật, 13 Tháng 12                      |
|                       |  [Lọc ưu tiên: Tất cả v]                              |
| [+ Thêm việc      Q ] |                                                       |
| [ Tìm kiếm...    ⌘K ] |  QUÁ HẠN (2)                [Dời tất cả sang hôm nay] |
|                       |  +---------------------------------------------------+ |
|  Inbox            3   |  | ( ) Gửi báo cáo tuần 1      [Công việc] 12/12 •P1 | |
| >Hôm nay          5   |  | ( ) Gia hạn tên miền        [Cá nhân]   11/12 •P2 | |
|  Sắp tới          8   |  +---------------------------------------------------+ |
|  Đã hoàn thành        |                                                       |
|                       |  HÔM NAY (3)                                          |
|  DỰ ÁN            [+] |  +---------------------------------------------------+ |
|  ● Thiết kế Solva 4/6 |  | ( ) Hoàn thiện DESIGN.md    [Solva]     Hôm nay   | |
|  ● Cá nhân        2/5 |  | ( ) Mua cà phê hạt         [Cá nhân]   Hôm nay   | |
|  ● Đọc sách Q4    1/3 |  | ( ) Đọc 20 trang sách       [Đọc sách]  Hôm nay   | |
|                       |  +---------------------------------------------------+ |
|  [Dự án đã lưu trữ]   |                                                       |
|  [Tên user | Đăng xuất]                                                       |
+-----------------------+-------------------------------------------------------+
```

### 2.2. Bố cục Mobile (`390px`)
- Sidebar ẩn mặc định; thanh Header trên cùng hiển thị `[≡ Menu]`, tên màn hình hiện tại (`Hôm nay`), nút `[🔍]` mở `Command Palette` và nút `[+]` mở `Quick Add`.
- Bấm `[≡ Menu]` mở Drawer trượt từ bên trái chứa đầy đủ `Inbox`, `Hôm nay`, `Sắp tới`, `Đã hoàn thành`, danh sách `Dự án` và nút `Đăng xuất`.
- Hàng công việc thu gọn gọn gàng: dòng 1 là `[Checkbox] [Tiêu đề]`, dòng 2 là `[Project Pill] [Due Date] [Priority Dot]` — không bao giờ tràn ngang (`overflow-x: hidden`).

### 2.3. Màn hình `Chi tiết Dự án` (`/projects/:id`)
- **Header Dự án:** Chấm màu dự án + Tên dự án + nút `[Sửa]`, `[Lưu trữ]`, `[Xóa]` + Thanh tiến độ (`4/6 việc · 67%`).
- **Danh sách Phân mục (`Sections`):**
  - Vùng `Chưa phân mục` (nếu có task không thuộc section nào).
  - Từng `Section` có tiêu đề + số lượng việc + nút `+ Thêm việc vào mục này` + nút sửa/xóa section.
  - Hỗ trợ kéo-thả sắp xếp thứ tự task trong cùng section hoặc sang section khác.
- Cuối trang có nút `+ Thêm phân mục (Section)`.

### 2.4. `Quick Add Modal` (`Q`) & `Command Palette` (`⌘K`)
- **Quick Add Modal:**
  - Ô nhập Tiêu đề (auto-focus), ô Mô tả ngắn (tùy chọn).
  - Thanh chọn nhanh phía dưới: `[Dự án / Inbox]` · `[Phân mục]` · `[Hạn chót: Hôm nay / Ngày mai / Chọn ngày]` · `[Ưu tiên: P1–P4]`.
  - Nhấn `Enter` để tạo ngay và reset form cho việc kế tiếp (hoặc `Esc` để đóng).
- **Command Palette (`⌘K`):**
  - Ô tìm kiếm tức thì ở đầu modal.
  - Nhóm 1: `Điều hướng nhanh` (`Inbox`, `Hôm nay`, `Sắp tới`, `Đã hoàn thành`, `+ Thêm việc`).
  - Nhóm 2: `Dự án khớp từ khóa`.
  - Nhóm 3: `Công việc khớp từ khóa` (bấm vào mở ngay dự án/view chứa việc đó).

---

## 3. Ma trận 4 Trạng thái UI theo Màn hình

| Màn hình | `Loading` | `Empty` | `Error` | `Populated` |
|---|---|---|---|---|
| **Hôm nay** | Skeleton header + 4 dòng task | "Hôm nay bạn đã rảnh tay!" + nút `+ Thêm việc` | Banner lỗi tải danh sách + nút `Thử lại` | Khối `Quá hạn` (nếu có) + Khối `Hôm nay` |
| **Inbox** | Skeleton 4 dòng task | "Inbox trống gọn. Ghi nhanh mọi ý tưởng mới." + `+ Thêm việc` | Banner lỗi + `Thử lại` | Danh sách task chưa gắn dự án, hỗ trợ kéo-thả |
| **Sắp tới** | Skeleton 2 nhóm ngày | "Chưa có việc nào được lên lịch sắp tới." + `+ Thêm việc` | Banner lỗi + `Thử lại` | Nhóm theo từng ngày tăng dần |
| **Đã hoàn thành** | Skeleton 4 dòng | "Chưa có công việc nào hoàn thành." | Banner lỗi + `Thử lại` | Danh sách việc đã xong kèm nút `Khôi phục` |
| **Chi tiết Dự án** | Skeleton header + 2 sections | "Dự án chưa có công việc nào." + `+ Thêm việc` + `+ Thêm phân mục` | "Không tải được dự án" + `Thử lại` | Header tiến độ + Sections + Task có kéo-thả |
| **Tìm kiếm (`⌘K`)** | Spinner nhỏ trong ô tìm kiếm | "Không tìm thấy kết quả cho '...'" | "Lỗi tìm kiếm, vui lòng thử lại" | Danh sách Dự án & Công việc khớp từ khóa |
