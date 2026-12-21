import { resetPasswordSchema } from '@solva/shared';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { getErrorMessage } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.js';
import { useAuth } from './useAuth.js';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const { resetPasswordMutation } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});

    if (password !== confirmPassword) {
      setFieldErrors({ confirm: 'Mật khẩu xác nhận không khớp.' });
      return;
    }

    const parsed = resetPasswordSchema.safeParse({ token, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      if (flat.password?.[0]) {
        setFieldErrors({ password: flat.password[0] });
      } else {
        setErrorMsg(parsed.error.issues[0]?.message ?? 'Liên kết đặt lại mật khẩu không hợp lệ.');
      }
      return;
    }

    try {
      await resetPasswordMutation.mutateAsync(parsed.data);
      setCompleted(true);
    } catch (err) {
      setErrorMsg(
        getErrorMessage(err, 'Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại.'),
      );
    }
  };

  if (!token) {
    return (
      <AuthLayout title="Đặt lại mật khẩu" subtitle="Liên kết không hợp lệ hoặc đã hết hạn">
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2.5 text-[13px] text-[var(--danger-text)]"
          >
            Liên kết đặt lại mật khẩu bị thiếu hoặc không hợp lệ. Vui lòng yêu cầu liên kết mới.
          </div>
          <Link to="/forgot-password" className="block">
            <Button type="button" variant="primary" className="w-full">
              Yêu cầu liên kết mới
            </Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Đặt lại mật khẩu" subtitle="Nhập mật khẩu mới cho tài khoản Solva của bạn">
      {completed ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-3 text-[13px] text-[var(--text-primary)]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]" />
            <p className="leading-5">
              Mật khẩu của bạn đã được cập nhật thành công. Vui lòng đăng nhập lại bằng mật khẩu
              mới.
            </p>
          </div>
          <Link to="/login" className="block">
            <Button type="button" variant="primary" className="w-full">
              Đăng nhập ngay
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            id="reset-password"
            label="Mật khẩu mới (tối thiểu 6 ký tự)"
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

          <Input
            id="reset-confirm-password"
            label="Xác nhận mật khẩu mới"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            value={confirmPassword}
            error={fieldErrors.confirm}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirm) setFieldErrors((prev) => ({ ...prev, confirm: undefined }));
            }}
            required
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]"
            >
              {errorMsg}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={resetPasswordMutation.isPending}
          >
            {resetPasswordMutation.isPending ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
