# Solva

Ứng dụng quản lý công việc (To-do list) & dự án cá nhân tối giản, tốc độ cao — lấy cảm hứng từ Things 3 và Linear.

## Tính năng chính (MVP 1)
- **4 góc nhìn thông minh:** `Inbox`, `Hôm nay` (kèm khối `Quá hạn` & nút dời tất cả sang hôm nay), `Sắp tới` (nhóm theo ngày), `Đã hoàn thành` (cho phép khôi phục).
- **Quản lý Dự án & Phân mục:** Tạo/sửa/lưu trữ/xóa dự án (chọn chuyển việc về Inbox hoặc xóa kèm), thanh tiến độ (`done/total` & `%`), chia nhóm bằng `Sections`.
- **Thao tác siêu nhanh:** `Quick Add` (phím `Q`, tự nhận ngữ cảnh Dự án/Hôm nay), **Ghi chú AI** (phím `A`, tách ghi chú tiếng Việt tự nhiên thành nhiều công việc), `Command Palette` (`Cmd/Ctrl + K`), lọc ưu tiên `P1–P4`, kéo-thả sắp xếp vị trí, **Optimistic UI + Undo Toast 5 giây**.
- **Bảo mật:** Tài khoản cá nhân dùng Session Cookie (`HttpOnly`) + `bcryptjs`, cô lập dữ liệu tuyệt đối theo `user_id`.

## Kiến trúc Monorepo
- `shared/` (`@solva/shared`): Zod schemas, constants & TypeScript DTOs dùng chung.
- `server/` (`@solva/server`): Hono 4 + Drizzle ORM (`pg`) + REST API `/api/v1/*` + phục vụ static bundle `client/dist/`.
- `client/` (`@solva/client`): React 19 + Vite 6 + Tailwind CSS v4 + TanStack Query v5 + `@dnd-kit` + `cmdk`.

## Cài đặt & Chạy Local
```bash
# 1. Cài dependencies
npm install

# 2. Cấu hình môi trường (Docker Postgres local dùng cổng host 5434)
cp .env.example .env

# 3. Khởi động PostgreSQL qua Docker (cổng 5434:5432, tránh trùng Postgres 5432 trên máy)
#    Hoặc dùng DATABASE_URL=pglite://memory để chạy nhanh không cần Docker
docker compose -f docker-compose.dev.yml up -d
npm run db:migrate

# 4. Chạy dev (Server :3200 + Client :5173)
npm run dev

# (Tùy chọn) Hoặc chạy tách 2 terminal tại thư mục gốc Solva:
# Terminal 1: npm run dev:server
# Terminal 2: npm run dev:client
```

## Kiểm thử & Build
```bash
npm run typecheck
npm run lint
npm run build
npm test
node tests/e2e/run-qa.mjs   # Chạy sau `npm run build` (test trên server/dist + pglite://memory)
```

## Triển khai Production (VPS)
- Đóng gói multi-stage Alpine Docker (`Dockerfile`), giới hạn `--max-old-space-size=128`, port nội bộ `3200`.
- **Tự động CI/CD qua GitHub Actions** ([`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml)): chỉ cần `git commit` + `git push` lên nhánh `main`, hệ thống tự động chạy `typecheck` → `lint` → `build` → `test`, sau đó SSH/SCP deploy lên VPS, giữ nguyên `.env` production và kiểm tra `https://solva.lethanhkha.id.vn/api/v1/health`.
- **Deploy thủ công (dự phòng) từ Windows:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File T:\VPS_Backups\deploy_to_vps.ps1 -Service solva-web
  ```
