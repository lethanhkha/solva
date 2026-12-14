import { registerSchema } from '@solva/shared';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.js';
import { useAuth } from './useAuth.js';

export function RegisterPage() {
  const navigate = useNavigate();
  const { registerMutation } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = registerSchema.safeParse({ fullName, email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Vui lòng kiểm tra lại thông tin.');
      return;
    }

    try {
      await registerMutation.mutateAsync(parsed.data);
      navigate('/today', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Đăng ký thất bại.');
    }
  };

  return (
    <AuthLayout title="Tạo tài khoản Solva" subtitle="Bắt đầu quản lý việc & dự án gọn gàng">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="register-name"
          label="Họ và tên"
          type="text"
          autoComplete="name"
          placeholder="Nguyễn Văn A"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
        <Input
          id="register-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="ban@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          id="register-password"
          label="Mật khẩu (tối thiểu 6 ký tự)"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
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
          disabled={registerMutation.isPending}
        >
          {registerMutation.isPending ? 'Đang tạo tài khoản...' : 'Đăng ký'}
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
