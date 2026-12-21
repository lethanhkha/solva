import { loginSchema } from '@solva/shared';
import { Clock, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { ApiClientError, getErrorMessage } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.js';
import { useAuth } from './useAuth.js';

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginMutation } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const from = (location.state as { from?: string } | null)?.from ?? '/today';

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          setErrorMsg(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (cooldownSeconds > 0) return;

    setErrorMsg(null);
    setFieldErrors({});
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    try {
      await loginMutation.mutateAsync(parsed.data);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        const details = err.details as { retryAfterSeconds?: number } | undefined;
        const retrySec =
          typeof details?.retryAfterSeconds === 'number' && details.retryAfterSeconds > 0
            ? Math.ceil(details.retryAfterSeconds)
            : 60;
        setCooldownSeconds(retrySec);
      }
      setErrorMsg(getErrorMessage(err, 'Không thể đăng nhập lúc này. Vui lòng thử lại.'));
    }
  };

  return (
    <AuthLayout title="Solva" subtitle="Đăng nhập vào không gian làm việc">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="login-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="ban@example.com"
          value={email}
          error={fieldErrors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
          }}
          required
        />

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-[12.5px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>
        <Input
          id="login-password"
          label="Mật khẩu"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          error={fieldErrors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
          }}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          required
        />

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-[12.5px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>

        {cooldownSeconds > 0 ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2.5 text-[13px] text-[var(--warning-text)]"
          >
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-0.5">
              <p>{errorMsg ?? 'Bạn thao tác quá nhanh hoặc nhập sai quá nhiều lần.'}</p>
              <p className="font-semibold">
                Mở khóa lại sau:{' '}
                <span className="font-mono-tabular">{formatCountdown(cooldownSeconds)}</span>
              </p>
            </div>
          </div>
        ) : (
          errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]"
            >
              {errorMsg}
            </div>
          )
        )}

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={loginMutation.isPending || cooldownSeconds > 0}
        >
          {cooldownSeconds > 0
            ? `Thử lại sau ${formatCountdown(cooldownSeconds)}`
            : loginMutation.isPending
              ? 'Đang đăng nhập...'
              : 'Đăng nhập'}
        </Button>
      </form>

      <p className="mt-5 text-center text-[13px] text-[var(--text-secondary)]">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-medium text-[var(--accent-primary)] hover:underline">
          Tạo tài khoản mới
        </Link>
      </p>
    </AuthLayout>
  );
}
