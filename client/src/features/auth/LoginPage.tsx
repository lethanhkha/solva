import { loginSchema } from '@solva/shared';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { getErrorMessage } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.js';
import { useAuth } from './useAuth.js';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginMutation } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [website, setWebsite] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from ?? '/today';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});
    const parsed = loginSchema.safeParse({ email, password, website });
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
      setErrorMsg(getErrorMessage(err, 'Không thể đăng nhập lúc này. Vui lòng thử lại.'));
    }
  };

  return (
    <AuthLayout title="Solva" subtitle="Đăng nhập vào không gian làm việc">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="sr-only" aria-hidden="true">
          <label htmlFor="login-website">Website</label>
          <input
            id="login-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>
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

        {errorMsg && (
          <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
            {errorMsg}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={loginMutation.isPending}
        >
          {loginMutation.isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}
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
