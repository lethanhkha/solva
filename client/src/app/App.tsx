import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AiAssistantDrawer } from '../features/ai/AiAssistantDrawer.js';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage.js';
import { LoginPage } from '../features/auth/LoginPage.js';
import { ProtectedRoute } from '../features/auth/ProtectedRoute.js';
import { RegisterPage } from '../features/auth/RegisterPage.js';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage.js';
import { ProjectDetailPage } from '../features/projects/ProjectDetailPage.js';
import { SmartViewPage } from '../features/tasks/SmartViewPage.js';
import { WorkspaceProvider } from './WorkspaceContext.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <WorkspaceProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <Outlet />
                    <AiAssistantDrawer />
                  </ProtectedRoute>
                }
              >
                <Route path="/today" element={<SmartViewPage view="today" />} />
                <Route path="/inbox" element={<SmartViewPage view="inbox" />} />
                <Route path="/upcoming" element={<SmartViewPage view="upcoming" />} />
                <Route path="/completed" element={<SmartViewPage view="completed" />} />
                <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/today" replace />} />
            </Routes>
          </BrowserRouter>
        </WorkspaceProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
