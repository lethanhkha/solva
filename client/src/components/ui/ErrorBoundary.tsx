import { AlertTriangle } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button.js';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('Solva ErrorBoundary:', error, errorInfo);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4 text-[var(--text-primary)]">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-[var(--shadow-float)]">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--status-danger)]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Đã có lỗi không mong muốn xảy ra
            </h1>
            <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
              Giao diện vừa gặp sự cố tạm thời. Dữ liệu công việc của bạn vẫn an toàn trên hệ thống.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.location.assign('/today')}
              >
                Về trang Hôm nay
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => window.location.reload()}
              >
                Tải lại trang
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
