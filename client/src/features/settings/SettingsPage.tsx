import {
  changePasswordSchema,
  deleteAccountSchema,
  getPlanConfig,
  updateProfileSchema,
} from '@solva/shared';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Database,
  KeyRound,
  Laptop,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { getErrorMessage } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { useAccountMutations, useAuth, useSessions } from '../auth/useAuth.js';
import { DataPortabilityPanel } from './DataPortabilityPanel.js';

type SettingsTab = 'profile' | 'security' | 'data';

function parseUserAgent(ua: string): { label: string; isMobile: boolean } {
  const lower = ua.toLowerCase();
  const isMobile = /android|iphone|ipad|ipod|mobile/.test(lower);

  let browser = 'Trình duyệt web';
  if (lower.includes('edg/')) browser = 'Microsoft Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('firefox/')) browser = 'Firefox';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Google Chrome';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';

  let os = '';
  if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('iphone') || lower.includes('ipad')) os = 'iOS';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('mac os')) os = 'macOS';
  else if (lower.includes('linux')) os = 'Linux';

  if (!ua.trim()) return { label: 'Phiên không rõ thiết bị', isMobile: false };
  return {
    label: os ? `${browser} trên ${os}` : browser,
    isMobile,
  };
}

function formatViDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SettingsPage() {
  const { user } = useAuth();
  const { showToast } = useWorkspace();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  const {
    updateProfileMutation,
    changePasswordMutation,
    revokeSessionMutation,
    deleteAccountMutation,
  } = useAccountMutations();

  const sessionsQuery = useSessions();

  // Profile state
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [profileError, setProfileError] = useState<string | undefined>();

  useEffect(() => {
    if (user?.fullName) {
      setFullName(user.fullName);
    }
  }, [user?.fullName]);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [pwError, setPwError] = useState<string | null>(null);

  // Delete account state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(undefined);
    const parsed = updateProfileSchema.safeParse({ fullName });
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? 'Họ và tên không hợp lệ.');
      return;
    }

    try {
      await updateProfileMutation.mutateAsync(parsed.data);
      showToast({ message: 'Đã cập nhật hồ sơ thành công.' });
    } catch (err) {
      setProfileError(getErrorMessage(err, 'Không thể cập nhật hồ sơ. Vui lòng thử lại.'));
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      revokeOtherSessions,
    });
    if (!parsed.success) {
      setPwError(parsed.error.issues[0]?.message ?? 'Dữ liệu đổi mật khẩu không hợp lệ.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPwError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    try {
      const res = await changePasswordMutation.mutateAsync(parsed.data);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const extra =
        res.revokedOtherSessions > 0
          ? ` Đã đăng xuất ${res.revokedOtherSessions} thiết bị khác.`
          : '';
      showToast({ message: `Đổi mật khẩu thành công.${extra}` });
    } catch (err) {
      setPwError(getErrorMessage(err, 'Không thể đổi mật khẩu. Vui lòng thử lại.'));
    }
  };

  const handleRevokeSession = async (sessionId: string, isCurrent: boolean) => {
    try {
      await revokeSessionMutation.mutateAsync(sessionId);
      if (isCurrent) {
        showToast({ message: 'Đã đăng xuất khỏi thiết bị hiện tại.' });
        navigate('/login', { replace: true });
      } else {
        showToast({ message: 'Đã thu hồi phiên đăng nhập.' });
      }
    } catch (err) {
      showToast({
        message: getErrorMessage(err, 'Không thể thu hồi phiên đăng nhập.'),
        variant: 'error',
      });
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    const parsed = deleteAccountSchema.safeParse({ password: deletePassword });
    if (!parsed.success) {
      setDeleteError(parsed.error.issues[0]?.message ?? 'Vui lòng nhập mật khẩu.');
      return;
    }

    try {
      await deleteAccountMutation.mutateAsync(parsed.data);
      showToast({ message: 'Tài khoản của bạn đã được xóa vĩnh viễn.' });
      navigate('/login', { replace: true });
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Không thể xóa tài khoản. Vui lòng thử lại.'));
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Hồ sơ', icon: User },
    { id: 'security', label: 'Bảo mật & Phiên đăng nhập', icon: ShieldCheck },
    { id: 'data', label: 'Dữ liệu & Sao lưu', icon: Database },
  ];

  return (
    <AppShell pageTitle="Cài đặt tài khoản">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
              Cài đặt tài khoản
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
              Quản lý thông tin cá nhân, mật khẩu và các thiết bị đang đăng nhập.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Mục cài đặt"
          className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-0.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="settings-tab-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-xs"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'profile' && (
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Thông tin cá nhân
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Tên hiển thị sẽ xuất hiện ở thanh bên và trong email đặt lại mật khẩu.
            </p>

            <form onSubmit={handleProfileSubmit} className="mt-4 max-w-md space-y-4">
              <Input
                id="settings-fullname"
                label="Họ và tên"
                value={fullName}
                error={profileError}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (profileError) setProfileError(undefined);
                }}
              />

              <div>
                <label className="mb-1 block text-[13px] font-medium text-[var(--text-secondary)]">
                  Email
                </label>
                <div className="flex h-9 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 text-[13px] text-[var(--text-muted)]">
                  {user?.email}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-[var(--text-secondary)]">
                  Gói dịch vụ AI
                </label>
                <div className="flex items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-2 text-[13px]">
                  <span className="font-medium text-[var(--text-primary)]">
                    Gói {getPlanConfig(user?.plan ?? 'free').name} (
                    {getPlanConfig(user?.plan ?? 'free').aiDailyLimit} lượt/ngày ·{' '}
                    {getPlanConfig(user?.plan ?? 'free').aiMonthlyLimit} lượt/tháng)
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/pricing')}
                    className="font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Nâng gói
                  </button>
                </div>
              </div>

              {user?.createdAt && (
                <p className="text-[12px] text-[var(--text-muted)]">
                  Tham gia Solva từ {formatViDateTime(user.createdAt)}
                </p>
              )}

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={updateProfileMutation.isPending}
              >
                {updateProfileMutation.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </form>
          </section>
        )}

        {activeTab === 'security' && (
          <div className="space-y-6">
            {/* Đổi mật khẩu */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--accent-primary)]" />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Đổi mật khẩu
                </h2>
              </div>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Nên sử dụng mật khẩu mạnh, tối thiểu 6 ký tự và khác với mật khẩu ở các dịch vụ khác.
              </p>

              <form onSubmit={handleChangePassword} className="mt-4 max-w-md space-y-3.5">
                <Input
                  id="settings-current-pw"
                  label="Mật khẩu hiện tại"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (pwError) setPwError(null);
                  }}
                />
                <Input
                  id="settings-new-pw"
                  label="Mật khẩu mới"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (pwError) setPwError(null);
                  }}
                />
                <Input
                  id="settings-confirm-pw"
                  label="Xác nhận mật khẩu mới"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (pwError) setPwError(null);
                  }}
                />

                <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={revokeOtherSessions}
                    onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-primary)]"
                  />
                  <span>Đăng xuất khỏi tất cả các thiết bị khác</span>
                </label>

                {pwError && (
                  <p className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
                    {pwError}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={changePasswordMutation.isPending}
                >
                  {changePasswordMutation.isPending ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </Button>
              </form>
            </section>

            {/* Phiên đăng nhập */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Phiên đăng nhập đang hoạt động
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Kiểm tra và thu hồi quyền truy cập nếu thấy thiết bị lạ.
              </p>

              <div className="mt-4 space-y-2.5">
                {sessionsQuery.isLoading && (
                  <p className="text-[13px] text-[var(--text-muted)]">Đang tải danh sách phiên...</p>
                )}

                {sessionsQuery.isError && (
                  <p className="text-[13px] text-[var(--status-danger)]">
                    Không thể tải danh sách phiên đăng nhập.
                  </p>
                )}

                {sessionsQuery.data?.map((session) => {
                  const ua = parseUserAgent(session.userAgent);
                  const DeviceIcon = ua.isMobile ? Smartphone : Laptop;
                  return (
                    <div
                      key={session.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--bg-sidebar)] text-[var(--text-secondary)]">
                          <DeviceIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {ua.label}
                            </span>
                            {session.isCurrent && (
                              <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)]">
                                Thiết bị này
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Hoạt động: {formatViDateTime(session.lastActiveAt)} · Đăng nhập:{' '}
                            {formatViDateTime(session.createdAt)}
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={revokeSessionMutation.isPending}
                        onClick={() => handleRevokeSession(session.id, session.isCurrent)}
                      >
                        {session.isCurrent ? 'Đăng xuất' : 'Thu hồi'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Vùng nguy hiểm */}
            <section className="rounded-xl border border-[var(--danger-border)] bg-[var(--bg-surface)] p-5 shadow-xs">
              <div className="flex items-center gap-2 text-[var(--status-danger)]">
                <AlertTriangle className="h-4 w-4" />
                <h2 className="text-[15px] font-semibold">Vùng nguy hiểm</h2>
              </div>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                Xóa tài khoản sẽ xóa vĩnh viễn toàn bộ dự án, công việc và phiên đăng nhập của bạn.
                Hành động này không thể hoàn tác.
              </p>

              {!showDeleteConfirm ? (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  className="mt-4"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa tài khoản
                </Button>
              ) : (
                <form onSubmit={handleDeleteAccount} className="mt-4 max-w-md space-y-3">
                  <Input
                    id="settings-delete-pw"
                    label="Nhập mật khẩu để xác nhận xóa vĩnh viễn"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => {
                      setDeletePassword(e.target.value);
                      if (deleteError) setDeleteError(null);
                    }}
                  />

                  {deleteError && (
                    <p className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
                      {deleteError}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <Button
                      type="submit"
                      variant="danger"
                      size="sm"
                      disabled={deleteAccountMutation.isPending}
                    >
                      {deleteAccountMutation.isPending
                        ? 'Đang xóa...'
                        : 'Xác nhận xóa vĩnh viễn'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeletePassword('');
                        setDeleteError(null);
                      }}
                    >
                      Hủy
                    </Button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {activeTab === 'data' && <DataPortabilityPanel />}
      </div>
    </AppShell>
  );
}
