import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AiAssistantDrawer } from '../features/ai/AiAssistantDrawer.js';
import { AnalyticsPage } from '../features/analytics/AnalyticsPage.js';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage.js';
import { LoginPage } from '../features/auth/LoginPage.js';
import { ProtectedRoute } from '../features/auth/ProtectedRoute.js';
import { RegisterPage } from '../features/auth/RegisterPage.js';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage.js';
import { PricingPage } from '../features/billing/PricingPage.js';
import { CalendarPage } from '../features/calendar/CalendarPage.js';
import { FocusProvider } from '../features/focus/FocusContext.js';
import { FocusTimerBar } from '../features/focus/FocusTimerBar.js';
import { LandingPage } from '../features/landing/LandingPage.js';
import { ProjectDetailPage } from '../features/projects/ProjectDetailPage.js';
import { SettingsPage } from '../features/settings/SettingsPage.js';
import { TagViewPage } from '../features/tags/TagViewPage.js';
import { SmartViewPage } from '../features/tasks/SmartViewPage.js';
import { UNAUTHORIZED_EVENT } from '../lib/apiClient.js';
import { queryKeys } from '../lib/queryKeys.js';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

const PUBLIC_ROUTES = [
  '/',
  '/pricing',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
];

function SessionExpiredListener() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useWorkspace();
  const handlingRef = useRef(false);

  useEffect(() => {
    const onUnauthorized = () => {
      if (handlingRef.current || PUBLIC_ROUTES.includes(location.pathname)) {
        return;
      }
      handlingRef.current = true;
      window.setTimeout(() => {
        handlingRef.current = false;
      }, 2000);

      try {
        for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith('solva_ai_draft_')) {
            sessionStorage.removeItem(k);
          }
        }
      } catch {
        // ignore
      }

      queryClient.clear();
      queryClient.setQueryData(queryKeys.me, null);
      showToast({
        message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        variant: 'error',
      });
      navigate('/login', {
        replace: true,
        state: { from: location.pathname + location.search },
      });
    };

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [location.pathname, location.search, navigate, queryClient, showToast]);

  return null;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <WorkspaceProvider>
          <BrowserRouter>
            <SessionExpiredListener />
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <FocusProvider>
                      <Outlet />
                      <AiAssistantDrawer />
                      <FocusTimerBar />
                    </FocusProvider>
                  </ProtectedRoute>
                }
              >
                <Route path="/today" element={<SmartViewPage view="today" />} />
                <Route path="/inbox" element={<SmartViewPage view="inbox" />} />
                <Route path="/upcoming" element={<SmartViewPage view="upcoming" />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/completed" element={<SmartViewPage view="completed" />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
                <Route path="/tags/:tagId" element={<TagViewPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </WorkspaceProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
