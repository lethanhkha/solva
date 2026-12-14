# Design System: Solva

> **Trạng thái:** Đã nâng cấp v2.0 (Light + Dark Mode, Cobalt Blue)  
> **Stitch Project ID:** `5120246360191172162`  
> **Stitch Design System ID:** `assets/f26a6e98bd974a77a3ff360ee0d03ae2`  
> **Stitch Reference Screen:** `f9a9dc07f40245e3aef78e61828a7b88` (*Solva — Hôm nay (Today View)*)

---

## 1. Visual Theme & Atmosphere

Solva mang tinh thần **Tối giản tĩnh lặng (Calm Minimalism)** — lấy cảm hứng từ độ gọn gàng của **Things 3** kết hợp tốc độ thao tác bàn phím của **Linear**. Phiên bản **v2.0** hỗ trợ đồng bộ **Warm Paper Light** (`#FAFAFA` / `#FFFFFF`) và **Crisp Graphite Dark** (`#0F1115` / `#161920`), giữ 1 màu nhấn Cobalt Blue (`#2563EB` / `#3B82F6`), phân tách lớp bằng tông nền + viền `1px`, chuyển động mượt `160–200ms` (`motion/react`), Right Slide-over Inspector, Inline Quick Add và Mobile Floating Quick Bar.

---

## 2. Semantic Color Palette & Tokens

85–90% diện tích là gam trung tính ấm; chỉ có **1 màu nhấn chính (Primary Accent)**; màu trạng thái chỉ dùng cho dữ liệu (ưu tiên, quá hạn, hoàn thành).

### 2.1. CSS Custom Properties (Source of Truth cho `@solva/client`)

| Token CSS | Tên mô tả | Giá trị Hex | Vai trò sử dụng |
|---|---|---|---|
| `--bg-canvas` | Warm Off-White Canvas | `#FAFAFA` | Nền chính khu vực danh sách công việc |
| `--bg-surface` | Crisp Paper White | `#FFFFFF` | Thẻ công việc, modal, dropdown, command palette |
| `--bg-sidebar` | Soft Stone | `#F5F5F4` | Thanh điều hướng bên trái (Sidebar) |
| `--bg-hover` | Subtle Zinc Hover | `#F4F4F5` | Trạng thái hover của hàng công việc & mục menu |
| `--border-subtle` | Hairline Stone | `#E7E5E4` | Viền 1px phân tách sidebar, thẻ việc, divider |
| `--border-strong` | Muted Zinc Border | `#D4D4D8` | Viền checkbox mặc định, viền input khi hover |
| `--text-primary` | Deep Charcoal | `#18181B` | Tiêu đề trang, tên công việc, chữ chính |
| `--text-secondary` | Slate Charcoal | `#52525B` | Nhãn dự án, tên phân mục, mô tả phụ |
| `--text-muted` | Muted Slate | `#71717A` | Ngày tháng, số đếm phụ, icon chưa kích hoạt |
| `--accent-primary` | Cobalt Blue | `#2563EB` | Nút CTA chính (`+ Thêm việc`), trạng thái focus, checkbox hoàn thành |
| `--accent-hover` | Deep Cobalt | `#1D4ED8` | Hover trên nút Primary |
| `--accent-soft` | Ice Blue Tint | `#EFF6FF` | Nền mục đang active trên sidebar |
| `--status-danger` | Crimson Red | `#DC2626` | Ưu tiên `P1` (Cao), nhãn `Quá hạn`, nút Xóa dự án |
| `--status-warning` | Warm Amber | `#D97706` | Ưu tiên `P2` (Trung bình) |
| `--status-info` | Cobalt Info | `#2563EB` | Ưu tiên `P3` (Thấp) |
| `--status-success` | Emerald Green | `#16A34A` | Trạng thái hoàn thành 100%, thông báo thành công |

### 2.2. Bảng màu Dự án chọn lọc (8 màu dịu, độ tương phản tốt)

| Tên | Mã Hex | Tên | Mã Hex |
|---|---|---|---|
| Slate | `#64748B` | Rose | `#E11D48` |
| Blue | `#2563EB` | Violet | `#7C3AED` |
| Emerald | `#059669` | Teal | `#0D9488` |
| Amber | `#D97706` | Orange | `#EA580C` |

---

## 3. Typography Scale

Sử dụng **2 họ font** tải từ Google Fonts hỗ trợ đầy đủ dấu tiếng Việt:
- **UI & Headings:** `Plus Jakarta Sans`
- **Numbers & Shortcuts:** `JetBrains Mono` (bắt buộc bật `font-variant-numeric: tabular-nums` cho bộ đếm `4/6`, `%` tiến độ và badge phím tắt `Q`, `⌘K`, `Esc`).

| Vai trò | Font Family | Size (Desktop / Mobile) | Weight | Line Height | Letter Spacing |
|---|---|---|---|---|---|
| `headline-lg` (Tiêu đề trang) | Plus Jakarta Sans | `24px` / `20px` | `700` | `32px` | `-0.02em` |
| `headline-sm` (Tên Section / Quá hạn) | Plus Jakarta Sans | `14px` | `600` | `20px` | `-0.01em` |
| `body-md` (Tên công việc) | Plus Jakarta Sans | `14px` | `500` | `20px` | `0` |
| `body-sm` (Mô tả ngắn / Empty state) | Plus Jakarta Sans | `13px` | `400` | `18px` | `0` |
| `label-md` (Project chip / Due date) | Plus Jakarta Sans | `12px` | `500` | `16px` | `0` |
| `label-mono` (Số đếm, Phím tắt) | JetBrains Mono | `11px` | `500` | `16px` | `0.02em` |

---

## 4. Layout, Spacing, Shape & Elevation

- **Hệ thống lưới & Khoảng trắng (thang 4px/8px):**
  - **Desktop (`≥ 1024px`):** Sidebar cố định rộng `260px` (`#F5F5F4`) + vùng nội dung chính trên nền `#FAFAFA` với danh sách công việc căn giữa `max-width: 760px`, padding ngang `24px`.
  - **Mobile (`< 768px`):** Sidebar thu gọn thành Slide-over Drawer mở bằng nút menu góc trên trái; vùng nội dung chiếm `100%` chiều rộng với padding ngang `16px`; nút `+` nổi hoặc thanh header gọn để thêm việc nhanh.
- **Bo góc (Soft Roundedness):**
  - `4px` (`rounded`): Badge phím tắt (`Q`, `⌘K`), pill nhỏ.
  - `6px` (`rounded-md`): Button, Input, Select.
  - `8px` (`rounded-lg`): Hàng công việc (`TaskRow`), Dropdown, Toast.
  - `12px` (`rounded-xl`): Modal (`Quick Add`, `Command Palette`, `Xác nhận xóa`).
- **Độ nổi (Elevation):**
  - Ưu tiên **bề mặt phẳng + viền `1px solid #E7E5E4`**.
  - Chỉ dùng bóng đổ rất nhẹ (`0 4px 12px rgba(24, 24, 27, 0.06)`) cho các lớp nổi (`Modal`, `Command Palette`, `Undo Toast`).

---

## 5. Component Specifications

1. **Buttons:**
   - `Primary`: nền `#2563EB`, chữ `#FFFFFF`, bo góc `6px`, chiều cao `36px`.
   - `Secondary`: nền `#FFFFFF`, viền `1px #E7E5E4`, chữ `#18181B`.
   - `Ghost`: nền trong suốt, hover `#F4F4F5`, chữ `#52525B` (dùng cho nút `Dời tất cả sang hôm nay`).
   - `Danger`: nền `#DC2626`, chữ `#FFFFFF` (chỉ dùng trong modal xác nhận xóa dự án/tài khoản).
2. **Task Checkbox:** Kích thước `18px × 18px` tròn (`rounded-full`), viền `1.5px` theo màu ưu tiên (`P1`: `#DC2626`, `P2`: `#D97706`, `P3`: `#2563EB`, `P4`: `#D4D4D8`). Khi hoàn thành, tô nền `#2563EB` kèm dấu tick trắng và gạch ngang nhẹ tên công việc.
3. **Task Row (`TaskItem`):** Nền `#FFFFFF`, viền dưới/xung quanh `1px #E7E5E4`, padding `10px 12px`, hiển thị tối đa 3 lớp thông tin: `[Drag handle + Checkbox] [Tiêu đề + Mô tả 1 dòng] [Project Pill + Due Date + Priority Dot]`. Các nút Sửa/Xóa chỉ hiện tinh tế khi hover hoặc focus.
4. **Project Progress Bar:** Thanh mảnh cao `4px`, nền `#E7E5E4`, phần hoàn thành tô màu của chính dự án đó; đi kèm nhãn `done/total` và `%` bằng `JetBrains Mono` (`tabular-nums`).
5. **Undo Toast:** Nổi ở góc dưới phải (hoặc giữa đáy trên Mobile), nền `#18181B`, chữ `#FFFFFF`, nút `Hoàn tác` nổi bật màu `#60A5FA`, tự đóng sau `5000ms`.

---

## 6. 4 Trạng thái UI bắt buộc

Mọi màn hình dữ liệu (`Inbox`, `Hôm nay`, `Sắp tới`, `Đã hoàn thành`, `Dự án`) bắt buộc triển khai đủ 4 trạng thái:
1. **`Loading`:** Khung Skeleton (`animate-pulse` màu `#E7E5E4`/`#F4F4F5`) khớp kích thước thật của header và 4–5 hàng công việc để không bị giật layout (CLS = 0).
2. **`Empty`:** Biểu tượng Lucide nét mảnh `1.5px` trong vòng tròn `#F5F5F4`, 1 tiêu đề ngắn + 1 câu mô tả tích cực + 1 nút CTA (`+ Thêm việc`).
3. **`Error`:** Khối thông báo nền `#FEF2F2`, viền `1px #FECACA`, chữ `#991B1B` nêu rõ lỗi kết nối/server kèm nút **`Thử lại`**.
4. **`Populated`:** Dữ liệu thật bằng tiếng Việt, căn chỉnh gọn gàng, không dùng "Lorem ipsum".

---

## 7. Danh sách CẤM ("Anti-AI-Slop Guardrails")

- **CẤM** dùng gradient tím-xanh, nền tối neon, hoặc hiệu ứng glassmorphism (`backdrop-blur` tràn lan).
- **CẤM** dùng emoji (`🔥`, `🚀`, `✅`, `📁`) làm icon giao diện chính — bắt buộc dùng **Lucide React** đồng nhất nét `1.5px`–`1.75px`.
- **CẤM** bố cục 3 card thống kê rập khuôn ở đầu trang; chỉ giữ tiến độ gọn ngay trên header dự án và sidebar.
- **CẤM** card lồng card vô nghĩa hoặc hardcode màu/font ngoài token đã khóa ở mục 2 & 3.
