import { AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Button } from '../../components/ui/Button.js';
import { useAuth } from './useAuth.js';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading, isError, refetch } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[14px] text-[var(--text-muted)]">
        Đang tải không gian làm việc...
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
        <div className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-[var(--shadow-float)]">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--status-danger)]">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Không thể kết nối tới máy chủ Solva
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Vui lòng kiểm tra kết nối mạng hoặc thử tải lại.
          </p>
          <Button type="button" variant="primary" size="sm" className="mt-4" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <>{children}</>;
}
