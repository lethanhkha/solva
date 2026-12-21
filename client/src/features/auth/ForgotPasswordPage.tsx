import { forgotPasswordSchema } from '@solva/shared';
import { CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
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

export function ForgotPasswordPage() {
  const { forgotPasswordMutation } = useAuth();
  const { data: authConfig } = useAuthConfig();
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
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
    setEmailError(undefined);
    const parsed = forgotPasswordSchema.safeParse({
      email,
      website,
      ...(turnstileToken ? { turnstileToken } : {}),
    });
    if (!parsed.success) {
      setEmailError(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    if (authConfig?.turnstileSiteKey && !turnstileToken) {
      setErrorMsg('Vui lòng hoàn tất xác minh bảo mật trước khi tiếp tục.');
      return;
    }

    try {
      const res = await forgotPasswordMutation.mutateAsync(parsed.data);
      setSentMessage(res.message);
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
      setErrorMsg(
        getErrorMessage(err, 'Không thể gửi yêu cầu đặt lại mật khẩu lúc này. Vui lòng thử lại.'),
      );
    }
  };

  return (
    <AuthLayout
      title="Quên mật khẩu"
      subtitle="Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu"
    >
      {sentMessage ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-3 text-[13px] text-[var(--text-primary)]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]" />
            <p className="leading-5">{sentMessage}</p>
          </div>
          <Link to="/login" className="block">
            <Button type="button" variant="primary" className="w-full">
              Quay lại đăng nhập
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            id="forgot-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="ban@example.com"
            value={email}
            error={emailError}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(undefined);
            }}
            required
          />

          <div className="sr-only" aria-hidden="true">
            <input
              id="solva-forgot-hp"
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
                <p>{errorMsg ?? 'Bạn đã gửi quá nhiều yêu cầu.'}</p>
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
            disabled={forgotPasswordMutation.isPending || cooldownSeconds > 0}
          >
            {cooldownSeconds > 0
              ? `Thử lại sau ${formatCountdown(cooldownSeconds)}`
              : forgotPasswordMutation.isPending
                ? 'Đang gửi hướng dẫn...'
                : 'Gửi liên kết đặt lại mật khẩu'}
          </Button>
        </form>
      )}

      <p className="mt-5 text-center text-[13px] text-[var(--text-secondary)]">
        Đã nhớ mật khẩu?{' '}
        <Link to="/login" className="font-medium text-[var(--accent-primary)] hover:underline">
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
}
