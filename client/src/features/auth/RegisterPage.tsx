import { registerSchema } from '@solva/shared';
import { Clock, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { ApiClientError, getErrorMessage } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.js';
import { TurnstileWidget } from './TurnstileWidget.js';
import { useAuth, useAuthConfig } from './useAuth.js';

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { registerMutation } = useAuth();
  const { data: authConfig } = useAuthConfig();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [website, setWebsite] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
  }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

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
    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      website,
      ...(turnstileToken ? { turnstileToken } : {}),
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flat.fullName?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    if (authConfig?.turnstileSiteKey && !turnstileToken) {
      setErrorMsg('Vui lòng hoàn tất xác minh bảo mật trước khi đăng ký.');
      return;
    }

    try {
      await registerMutation.mutateAsync(parsed.data);
      navigate('/today', { replace: true });
    } catch (err) {
      if (authConfig?.turnstileSiteKey) {
        setTurnstileResetKey((k) => k + 1);
      }
      if (err instanceof ApiClientError && err.status === 429) {
        const details = err.details as { retryAfterSeconds?: number } | undefined;
        const retrySec =
          typeof details?.retryAfterSeconds === 'number' && details.retryAfterSeconds > 0
            ? Math.ceil(details.retryAfterSeconds)
            : 60;
        setCooldownSeconds(retrySec);
      }
      setErrorMsg(getErrorMessage(err, 'Không thể đăng ký tài khoản lúc này. Vui lòng thử lại.'));
    }
  };

  return (
    <AuthLayout title="Tạo tài khoản Solva" subtitle="Bắt đầu quản lý việc & dự án gọn gàng">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="register-name"
          label="Họ và tên"
          type="text"
          autoComplete="name"
          placeholder="Nguyễn Văn A"
          value={fullName}
          error={fieldErrors.fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (fieldErrors.fullName) setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
          }}
          required
        />
        <Input
          id="register-email"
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
        <Input
          id="register-password"
          label="Mật khẩu (tối thiểu 6 ký tự)"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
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

        {/* Anti-bot honeypot placed after password with one-time-code to avoid browser autofill */}
        <div className="sr-only" aria-hidden="true">
          <input
            id="solva-hp-ref"
            name="solva_hp_ref"
            type="text"
            tabIndex={-1}
            autoComplete="one-time-code"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <TurnstileWidget
          siteKey={authConfig?.turnstileSiteKey}
          onToken={setTurnstileToken}
          resetKey={turnstileResetKey}
        />

        {cooldownSeconds > 0 ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2.5 text-[13px] text-[var(--warning-text)]"
          >
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-0.5">
              <p>{errorMsg ?? 'Bạn thao tác quá nhanh.'}</p>
              <p className="font-semibold">
                Thử lại sau:{' '}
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
          disabled={registerMutation.isPending || cooldownSeconds > 0}
        >
          {cooldownSeconds > 0
            ? `Thử lại sau ${formatCountdown(cooldownSeconds)}`
            : registerMutation.isPending
              ? 'Đang tạo tài khoản...'
              : 'Đăng ký'}
        </Button>
      </form>

      <p className="mt-5 text-center text-[13px] text-[var(--text-secondary)]">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-medium text-[var(--accent-primary)] hover:underline">
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
}
