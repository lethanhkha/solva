# Solva — Kiến trúc Hệ thống & Công nghệ (System Architecture)

> **Trạng thái:** Đã chốt (MVP 1 — Self-hosted VPS)  
> **Phiên bản:** v1.0 (MVP 1)  
> **Tham chiếu PRD:** [01-product-prd.md](./01-product-prd.md)

---

## 1. Đề xuất & Chốt Tech Stack (ADR — Chuẩn mẫu Oruva cho VPS 1 GB RAM)

### 1.1. Bảng công nghệ lựa chọn

| Lớp (Layer) | Công nghệ chọn | Vai trò trong Solva |
|---|---|---|
| **Cấu trúc Monorepo** | `npm workspaces` (`@solva/shared`, `@solva/server`, `@solva/client`) | Dùng chung Zod validation schemas & TypeScript types giữa Frontend và Backend |
| **Frontend Core** | React 19 + Vite 6 + TypeScript (`strict`) + React Router v7 | SPA siêu nhẹ, khởi động và phản hồi thao tác bàn phím tức thì (< 50ms) |
| **Styling & Motion** | Tailwind CSS v4 + Lucide React + `motion` | Phát triển UI nhất quán theo Design Tokens, icon tối giản, chuyển động mượt |
| **Tương tác chuyên biệt** | `@dnd-kit/core` + `@dnd-kit/sortable` + `cmdk` | Kéo-thả sắp xếp task hỗ trợ Accessibility + Command Palette (`Cmd/Ctrl + K`) |
| **Data Fetching & Cache** | TanStack Query v5 | Quản lý server state, cache thông minh, Optimistic UI + rollback tự động cho hoàn thành/Undo/reorder |
| **Backend API** | Node 22 + **Hono 4** (`@hono/node-server`) + Zod | API siêu nhẹ, tốn ít RAM (< 60–80 MiB), phục vụ cả `/api/v1/*` và static bundle `client/dist/` |
| **ORM & Database** | **Drizzle ORM** (`drizzle-kit`) + PostgreSQL 16 (`pg`) | Type-safe SQL, migration sạch sẽ, kết nối vào `infra-postgres` dùng chung trên VPS (`solva_db`) |
| **Authentication** | Session Cookie (`HttpOnly`) + `bcryptjs` | Lưu session trong bảng `sessions` (token hash), dễ thu hồi khi đăng xuất/đổi mật khẩu |
| **Container & Proxy** | Multi-stage Docker (`node:22-alpine`, `--max-old-space-size=128`) + Caddy 2 | Đóng gói 1 container `app-solva-web` (`:3200`) sau `infra-caddy` (Auto-SSL Let's Encrypt) |
| **Kiểm thử** | Vitest + Testing Library + Playwright | Unit/Integration test cho logic nghiệp vụ & API, E2E + Visual QA trên trình duyệt thật |

### 1.2. Lý do chọn & Đánh đổi (Trade-offs)

- **Vì sao chọn Monolith đóng gói 1 container (`Hono + React SPA + Shared Postgres`) giống Oruva?**
  - Trên VPS `Cloud Nano` (1 vCPU, 1 GB RAM), việc chạy 1 container Alpine giới hạn heap `128 MB` kết nối vào `infra-postgres` có sẵn giúp tổng mức tiêu thụ RAM chỉ khoảng ~40–70 MiB (tương đương Oruva ~39 MiB), tránh đội RAM và tránh phụ thuộc bên thứ ba (Supabase/Vercel).
  - *Đánh đổi:* Không tách rời Frontend lên CDN toàn cầu; hoàn toàn chấp nhận được với người dùng cá nhân tại Việt Nam và giúp triển khai 1-click qua `deploy_to_vps.ps1` cực kỳ gọn.
- **Vì sao chọn `Drizzle ORM` + `Hono` thay vì `Prisma` + `Express/NestJS`?**
  - Prisma Engine và NestJS nặng RAM hơn đáng kể trên VPS 1 GB RAM. Drizzle + Hono gần như không có overhead runtime, chạy tốt ngay cả khi giới hạn `--max-old-space-size=128`.

---

## 2. Kiến trúc Tổng thể & Luồng Dữ liệu

### 2.1. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    U["Trình duyệt (Desktop / Mobile)"] -->|"HTTPS (Auto-SSL)"| C["infra-caddy (Reverse Proxy)"]
    C -->|"HTTP :3200 (web_net)"| APP["app-solva-web (Hono Server + Static SPA)"]
    APP -->|"Static Assets"| SPA["client/dist (React 19 + TanStack Query)"]
    APP -->|"/api/v1/* + Zod + Auth Middleware"| DB[("infra-postgres :5432 (solva_db)")]
```

### 2.2. Luồng Optimistic UI & Undo Toast (5 giây)
1. Người dùng bấm checkbox hoàn thành task hoặc dời ngày/kéo-thả sắp xếp.
2. **TanStack Query (`onMutate`)** lập tức snapshot cache hiện tại và cập nhật UI ngay (cập nhật danh sách + thanh tiến độ dự án `done/total`).
3. Với thao tác hoàn thành task, UI hiển thị **Undo Toast trong 5 giây**.
   - Nếu người dùng bấm `Hoàn tác`: gọi `PATCH /api/v1/tasks/:id/toggle` khôi phục `is_completed = false` và đưa task về đúng vị trí cũ.
4. Nếu API trả về lỗi (`onError`): tự động **rollback** cache về bản snapshot trước đó và hiển thị thông báo lỗi rõ ràng.

---

## 3. Mô hình Dữ liệu (Database Schema / ERD & Drizzle Migration)

### 3.1. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ projects : "owns"
    users ||--o{ sections : "owns"
    users ||--o{ tasks : "owns"
    projects ||--o{ sections : "contains"
    projects ||--o{ tasks : "groups (nullable = Inbox)"
    sections ||--o{ tasks : "organizes (nullable)"

    users {
        uuid id PK
        text email UK
        text password_hash
        text full_name
        timestamptz created_at
        timestamptz updated_at
    }

    sessions {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz created_at
    }

    projects {
        uuid id PK
        uuid user_id FK
        text name
        text color
        text icon
        boolean is_archived
        double_precision position
        timestamptz created_at
        timestamptz updated_at
    }

    sections {
        uuid id PK
        uuid user_id FK
        uuid project_id FK
        text name
        double_precision position
        timestamptz created_at
    }

    tasks {
        uuid id PK
        uuid user_id FK
        uuid project_id FK "NULL = Inbox"
        uuid section_id FK "NULL = Unsectioned"
        text title
        text description
        date due_date "NULL = Khong han"
        smallint priority "1..4 (1 = Cao nhat)"
        boolean is_completed
        timestamptz completed_at
        double_precision position
        timestamptz created_at
        timestamptz updated_at
    }
```

### 3.2. Chi tiết bảng & Ràng buộc toàn vẹn

1. **`users`**:
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `email text NOT NULL UNIQUE` (chuẩn hóa lowercase + trim)
   - `password_hash text NOT NULL` (hash bằng `bcryptjs`, cost 10)
   - `full_name text NOT NULL DEFAULT ''`
   - `created_at`, `updated_at` (`timestamptz NOT NULL DEFAULT now()`).
2. **`sessions`**:
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `token_hash text NOT NULL UNIQUE` (SHA-256 của session token lưu trong cookie `HttpOnly`)
   - `expires_at timestamptz NOT NULL`, `created_at timestamptz NOT NULL DEFAULT now()`.
3. **`projects`**:
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80)`
   - `color text NOT NULL DEFAULT '#64748b'`
   - `icon text NOT NULL DEFAULT 'folder'`
   - `is_archived boolean NOT NULL DEFAULT false`
   - `position double precision NOT NULL DEFAULT 1000` (Fractional Indexing)
   - `created_at`, `updated_at` (`timestamptz NOT NULL DEFAULT now()`).
4. **`sections`**:
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE`
   - `name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80)`
   - `position double precision NOT NULL DEFAULT 1000`
   - `created_at timestamptz NOT NULL DEFAULT now()`.
5. **`tasks`**:
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`
   - `project_id uuid NULL REFERENCES projects(id) ON DELETE CASCADE` (`NULL` = nằm trong `Inbox`)
   - `section_id uuid NULL REFERENCES sections(id) ON DELETE SET NULL`
   - `title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200)`
   - `description text NOT NULL DEFAULT ''`
   - `due_date date NULL` (kiểu `date` thuần để tránh lệch múi giờ khi lọc `Hôm nay` / `Quá hạn` / `Sắp tới`)
   - `priority smallint NOT NULL DEFAULT 4 CHECK (priority BETWEEN 1 AND 4)` (`1`: Cao, `2`: Trung bình, `3`: Thấp, `4`: Không ưu tiên)
   - `is_completed boolean NOT NULL DEFAULT false`
   - `completed_at timestamptz NULL`
   - `position double precision NOT NULL DEFAULT 1000` (Fractional Indexing)
   - `created_at`, `updated_at` (`timestamptz NOT NULL DEFAULT now()`).

### 3.3. Chiến lược Index & Migration
- **Indexes tối ưu truy vấn:**
  - `idx_sessions_token_hash` & `idx_sessions_expires_at`
  - `idx_tasks_user_inbox`: `(user_id, is_completed, position) WHERE project_id IS NULL`
  - `idx_tasks_user_due`: `(user_id, is_completed, due_date) WHERE due_date IS NOT NULL`
  - `idx_tasks_user_project`: `(user_id, project_id, section_id, is_completed, position)`
  - `idx_tasks_user_completed`: `(user_id, completed_at DESC) WHERE is_completed = true`
  - `idx_projects_user_active`: `(user_id, is_archived, position)`
- **Chiến lược Migration:**
  - Dùng `drizzle-kit generate` sinh file SQL trong `server/drizzle/` (được theo dõi trên Git).
  - Khi container khởi động (`CMD`), chạy `node server/dist/db/migrate.js` rồi mới chạy `node server/dist/index.js`.

---

## 4. Hợp đồng Giao tiếp (REST API `/api/v1/*` & Error Contract)

### 4.1. Danh sách Endpoint chính

| Nhóm | Method & Path | Mô tả & Hành vi đặc biệt |
|---|---|---|
| **Health** | `GET /api/v1/health` | Kiểm tra server + `SELECT 1` kết nối PostgreSQL |
| **Auth** | `POST /api/v1/auth/register`<br>`POST /api/v1/auth/login`<br>`POST /api/v1/auth/logout`<br>`GET /api/v1/auth/me` | Set/clear cookie `HttpOnly` (`solva_session`); `register` tự tạo session đăng nhập ngay |
| **Projects** | `GET /api/v1/projects`<br>`POST /api/v1/projects`<br>`PATCH /api/v1/projects/:id`<br>`DELETE /api/v1/projects/:id` | `GET` trả về kèm `totalTasks` và `completedTasks` để vẽ thanh tiến độ; `DELETE` hỗ trợ query `?mode=move_to_inbox\|delete_tasks` |
| **Sections** | `GET /api/v1/projects/:projectId/sections`<br>`POST /api/v1/projects/:projectId/sections`<br>`PATCH /api/v1/sections/:id`<br>`DELETE /api/v1/sections/:id` | `DELETE` section đưa các task thuộc section đó về `section_id = NULL` trong cùng dự án |
| **Tasks** | `GET /api/v1/tasks?view=inbox\|today\|upcoming\|completed\|project&projectId=...`<br>`POST /api/v1/tasks`<br>`POST /api/v1/tasks/batch`<br>`PATCH /api/v1/tasks/:id`<br>`PATCH /api/v1/tasks/:id/toggle`<br>`POST /api/v1/tasks/reschedule-overdue`<br>`PATCH /api/v1/tasks/reorder`<br>`DELETE /api/v1/tasks/:id` | `batch`: lưu hàng loạt tối đa 20 task từ Chatbot AI; `reschedule-overdue`: dời toàn bộ task chưa xong có `due_date < today` sang `today`; `reorder`: cập nhật `position` (và `section_id` nếu kéo sang section khác) |
| **Search** | `GET /api/v1/search?q=...` | Tìm kiếm tức thì theo tên công việc và tên dự án của user hiện tại |
| **AI Assistant** | `GET /api/v1/ai/status`<br>`POST /api/v1/ai/parse` | Phân tích ghi chú tiếng Việt bằng OpenAI-compatible Free LLM (`Cerebras` / `Gemini` / `Groq`) với fallback tự động và lọc chống hallucination ID |

### 4.2. Chuẩn mã lỗi ứng dụng (`AppError`)

```ts
export type AppErrorCode =
  | 'UNAUTHORIZED'      // 401 - Chưa đăng nhập hoặc session hết hạn
  | 'FORBIDDEN'         // 403 - Không có quyền truy cập tài nguyên
  | 'VALIDATION_ERROR'  // 400 - Dữ liệu không hợp lệ (Zod)
  | 'NOT_FOUND'         // 404 - Không tìm thấy bản ghi
  | 'CONFLICT'          // 409 - Trùng email khi đăng ký
  | 'NETWORK_ERROR'     // Lỗi mạng phía client
  | 'UNKNOWN_ERROR';    // 500 - Lỗi hệ thống

export interface AppError {
  code: AppErrorCode;
  message: string; // Thông điệp tiếng Việt thân thiện cho UI
  details?: unknown;
}
```

---

## 5. Bảo mật & Hạ tầng VPS

1. **Xác thực & Phiên (AuthN):**
   - Session token ngẫu nhiên 32 bytes (CSPRNG), lưu bản băm SHA-256 trong DB `sessions`, gửi về trình duyệt qua cookie `HttpOnly`, `SameSite=Lax`, `Secure` (trên HTTPS production).
   - Mật khẩu băm bằng `bcryptjs` (cost factor `10`).
2. **Phân quyền & Cô lập dữ liệu (AuthZ):**
   - Mọi route trừ `/api/v1/health` và `/api/v1/auth/{register,login}` bắt buộc đi qua `requireAuth` middleware.
   - Mọi câu truy vấn Drizzle ORM đều lọc cứng `eq(table.userId, user.id)`. Khi tạo/sửa `task` hoặc `section` gắn vào `projectId`/`sectionId`, server bắt buộc xác minh `project`/`section` đó thuộc về `user.id` hiện tại.
3. **Validation 2 lớp & Chống tấn công cơ bản:**
   - Validate input bằng Zod schema dùng chung từ `@solva/shared`.
   - Rate limit nhẹ trong bộ nhớ cho `/api/v1/auth/login` và `/api/v1/auth/register`.
   - Thiết lập các HTTP security headers cơ bản trên Hono (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
4. **Triển khai & Vận hành trên VPS (`ZCloudViet`):**
   - Dùng chung `infra-postgres` (tạo database `solva_db` và user riêng) trên mạng Docker `web_net`.
   - Service `solva-web` (`container_name: app-solva-web`, port nội bộ `3200`) khai báo trong `/opt/apps/docker-compose.yml`, tệp biến môi trường riêng `/opt/apps/solva-web/.env` (`chmod 600`).
   - Định tuyến trên `/opt/infra/Caddyfile`: `solva.lethanhkha.id.vn` → `reverse_proxy app-solva-web:3200`.
   - Tích hợp vào `T:\VPS_Backups\deploy_to_vps.ps1` (deploy 1-click) và `/opt/scripts/backup.sh` (sao lưu `solva_db` hằng ngày).
   - **Lưu ý VPS 1 GB RAM:** Build Docker đơn lẻ từng service, sau build dọn cache bằng `docker builder prune -f`.

---

## 6. Cấu trúc Thư mục Dự án (Monorepo Structure)

```text
t:\Projects\web\Solva\
├── docs/                          # PRD, Kiến trúc, DESIGN.md, Wireframes, Plan, QA, Ops
├── shared/                        # @solva/shared: Zod schemas, domain types, error codes
├── server/                        # @solva/server: Hono API, Auth middleware, Drizzle ORM & migrations
│   ├── drizzle/                   # File SQL migration sinh bởi drizzle-kit (lưu trên Git)
│   └── src/
│       ├── db/                    # schema.ts, index.ts, migrate.ts
│       ├── middleware/            # requireAuth, rateLimit, errorHandler
│       ├── routes/                # auth, projects, sections, tasks, search, health
│       └── index.ts
├── client/                        # @solva/client: React 19 + Vite + Tailwind v4
│   └── src/
│       ├── app/                   # Router, QueryClient, AppShell, ProtectedRoute
│       ├── components/ui/         # Primitives (Button, Input, Modal, Toast, Skeleton)
│       ├── features/              # auth, projects, tasks, search
│       └── lib/                   # apiClient, queryKeys, dateUtils
├── tests/
│   └── e2e/                       # Playwright E2E & Visual QA specs
├── Dockerfile                     # Multi-stage build (prod < 80 MiB RAM)
├── docker-compose.dev.yml         # PostgreSQL 16 local cho phát triển & test
├── .env.example
├── .gitignore
└── package.json                   # npm workspaces root
```
