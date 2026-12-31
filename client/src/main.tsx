/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.js';
import { ErrorBoundary } from './components/ui/ErrorBoundary.js';
import './index.css';

if (import.meta.env.PROD) {
  console.warn(
    '%cDỪNG LẠI! Đây là tính năng dành cho nhà phát triển.\n%cNếu ai đó bảo bạn sao chép và dán mã vào đây, đó là hành vi lừa đảo có thể đánh cắp tài khoản Solva của bạn.',
    'color: #dc2626; font-size: 18px; font-weight: bold;',
    'color: #52525b; font-size: 13px;',
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore service worker registration errors
    });
  });
}
