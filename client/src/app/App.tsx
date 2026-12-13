import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage.js';
import { ProtectedRoute } from '../features/auth/ProtectedRoute.js';
import { RegisterPage } from '../features/auth/RegisterPage.js';
import { formatTodayHeading } from '../lib/dateUtils.js';
import { AppShell } from './AppShell.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function PlaceholderView({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <AppShell pageTitle={title}>
      <div className="space-y-2">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="text-[14px] text-[var(--text-muted)]">{subtitle}</p>
      </div>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/today"
            element={
              <ProtectedRoute>
                <PlaceholderView title="Hôm nay" subtitle={formatTodayHeading()} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inbox"
            element={
              <ProtectedRoute>
                <PlaceholderView title="Inbox" subtitle="Nơi ghi nhanh mọi đầu việc mới" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/upcoming"
            element={
              <ProtectedRoute>
                <PlaceholderView title="Sắp tới" subtitle="Công việc theo hạn chót" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/completed"
            element={
              <ProtectedRoute>
                <PlaceholderView title="Đã hoàn thành" subtitle="Lịch sử công việc đã xong" />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
