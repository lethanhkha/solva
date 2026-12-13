# Solva — Báo cáo Kiểm thử Toàn diện & Nghiệm thu (QA Release Checklist)

> **Trạng thái:** Đã chốt (Gate 5 — 100% PASS)  
> **Phiên bản:** v1.0 (MVP 1)  
> **Kế hoạch tham chiếu:** [04-implementation-plan.md](./04-implementation-plan.md)

---

## 1. Kết quả Kiểm thử Chức năng (`TC-01` → `TC-18`)

| Mã ca | Mô tả ngắn | Phương thức kiểm chứng | Trạng thái |
|---|---|---|---|
| **TC-01** | `GET /api/v1/health` kết nối DB & Security Headers | Vitest (`auth.test.ts`) + Playwright | `PASS` |
| **TC-02** | Đăng ký tài khoản mới + cấp session cookie `HttpOnly` | Vitest (`auth.test.ts`) + Playwright | `PASS` |
| **TC-03** | Chống trùng email (`409`) & từ chối sai mật khẩu (`401`) | Vitest (`auth.test.ts`) | `PASS` |
| **TC-04** | Chặn truy cập chưa đăng nhập (`401` & redirect `/login`) | Vitest (`auth.test.ts`) + Playwright | `PASS` |
| **TC-05** | Cô lập dữ liệu tuyệt đối giữa Tài khoản A và Tài khoản B | Vitest (`workspace.test.ts`) | `PASS` |
| **TC-06** | Tạo Dự án (màu, icon) + 2 Phân mục (`Sections`) | Vitest (`workspace.test.ts`) + Playwright | `PASS` |
| **TC-07** | Lưu trữ (`Archive`) & Khôi phục (`Unarchive`) dự án | Vitest (`workspace.test.ts`) | `PASS` |
| **TC-08** | Xóa dự án chế độ chuyển task về `Inbox` hoặc xóa cùng dự án | Vitest (`workspace.test.ts`) | `PASS` |
| **TC-09** | `Quick Add` (`Q`) tự nhận ngữ cảnh Dự án/Hôm nay & lưu < 2s | Playwright (`run-qa.mjs`) | `PASS` |
| **TC-10** | Chặn submit `Quick Add` khi tiêu đề rỗng / khoảng trắng | Playwright (`run-qa.mjs`) | `PASS` |
| **TC-11** | Optimistic hoàn thành task + cập nhật tiến độ + Undo Toast 5s | Vitest + Playwright (`run-qa.mjs`) | `PASS` |
| **TC-12** | Dời toàn bộ việc `Quá hạn` sang `Hôm nay` | Vitest (`workspace.test.ts`) | `PASS` |
| **TC-13** | Góc nhìn `Sắp tới` & `Đã hoàn thành` + khôi phục việc | Vitest + Build Verification | `PASS` |
| **TC-14** | Lọc ưu tiên `P1–P4` & chỉnh sửa chi tiết trong Panel | Vitest + UI Component Check | `PASS` |
| **TC-15** | Optimistic UI rollback khi lỗi & trạng thái `Error` có `Thử lại` | Code Audit (`useTasks.ts` + `SmartViewPage.tsx`) | `PASS` |
| **TC-16** | Tìm kiếm tức thì qua `Command Palette` (`Cmd/Ctrl + K`) & `Esc` | Vitest + Playwright (`run-qa.mjs`) | `PASS` |
| **TC-17** | Kéo-thả sắp xếp vị trí & chuyển `Section` lưu bền vững | Vitest (`workspace.test.ts`) | `PASS` |
| **TC-18** | Responsive Desktop (`1440px`) & Mobile (`390px`) + Drawer | Playwright Visual QA (`run-qa.mjs`) | `PASS` |

---

## 2. Kiểm định Trực quan, Accessibility, Bảo mật & Hiệu năng

- **Visual QA (Desktop `1440×900` & Mobile `390×844`):**
  - Tuân thủ nghiêm ngặt `docs/DESIGN.md`: nền `#FAFAFA`, sidebar `#F5F5F4` viền `1px #E7E5E4`, duy nhất 1 accent `#2563EB`, font `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), hiển thị tiếng Việt sắc nét, không tràn ngang (`scrollWidth <= innerWidth`), 0 lỗi console/pageerror sau đăng nhập.
- **Accessibility (A11y):**
  - Khai báo `<html lang="vi">`, cấu trúc heading `<h1>` rõ ràng, toàn bộ icon-only button có `aria-label`, điều hướng bàn phím đầy đủ (`Q`, `Cmd/Ctrl + K`, `Esc`, `Tab`).
- **Bảo mật:**
  - Cookie phiên `HttpOnly`, `SameSite=Lax`, `Secure` (production); mật khẩu băm `bcryptjs`; mọi API nghiệp vụ đi qua `requireAuth` và lọc cứng theo `user_id`.
  - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`) được xác minh trực tiếp trên production server.
  - Không lưu secret/credential trong mã nguồn hoặc lịch sử Git.
- **Hiệu năng Production Build:**
  - `client/dist/assets/index-*.js` gzip ~169 KB, CSS gzip ~5.3 KB.
