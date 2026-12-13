# Solva — Hướng dẫn Vận hành & Bảo trì (Operations & Maintenance)

> **Phiên bản:** v1.0 (MVP 1)  
> **Container Production:** `app-solva-web` (Port nội bộ `:3200`, `mem_limit: 192m`, `NODE_OPTIONS="--max-old-space-size=128"`)  
> **Database:** `solva_db` trên `infra-postgres` (PostgreSQL 16 Alpine)  
> **Reverse Proxy & SSL:** `infra-caddy` (`solva.lethanhkha.id.vn` → `app-solva-web:3200`)

---

## 1. Giám sát & Kiểm tra nhanh trên VPS

```bash
# Trạng thái container & mức tiêu thụ RAM
docker ps --filter "name=app-solva-web" --format "table {{.Names}}\t{{.Status}}"
docker stats --no-stream app-solva-web

# Xem log ứng dụng gần nhất
docker logs --tail 50 app-solva-web

# Kiểm tra health endpoint từ bên trong VPS
docker exec app-solva-web wget -qO- http://127.0.0.1:3200/api/v1/health
```

---

## 2. Sao lưu & Khôi phục Dữ liệu (`solva_db`)

- **Sao lưu tự động:** Script `/opt/scripts/backup.sh` trên VPS đã tích hợp dump `solva_db` (nén `.sql.gz`) vào `/opt/backups/` và tự dọn bản cũ hơn 7 ngày.
- **Khôi phục thủ công khi cần:**
  ```bash
  gunzip -c /opt/backups/solva_db_YYYYMMDD_HHMM.sql.gz | docker exec -i infra-postgres psql -U postgres -d solva_db
  ```

---

## 3. Quy trình Cập nhật & Sửa lỗi (Bugfix & Release Protocol)

1. **Khi có lỗi phát sinh:** Tái hiện lỗi → Tìm nguyên nhân gốc → Viết test chống tái diễn (`server/src/__tests__/` hoặc `tests/e2e/run-qa.mjs`) → Sửa lỗi → Cập nhật tài liệu `docs/` nếu thay đổi hành vi.
2. **Trước khi deploy:** Chạy đầy đủ tại local:
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   npm test
   ```
3. **Deploy đơn lẻ lên VPS (tránh build song song trên VPS 1 GB RAM):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File T:\VPS_Backups\deploy_to_vps.ps1 -Service solva-web
   ```

---

## 4. Nhật ký Phát hành (Release Log)

- **v1.0 (2026-12-13):** Phát hành MVP 1 đầy đủ 4 góc nhìn (`Inbox`, `Hôm nay`, `Sắp tới`, `Đã hoàn thành`), Dự án + Phân mục (`Sections`) + thanh tiến độ, `Quick Add` (`Q`), `Command Palette` (`⌘K`), kéo-thả sắp xếp, Optimistic UI + Undo Toast 5s và triển khai `app-solva-web` lên VPS.
