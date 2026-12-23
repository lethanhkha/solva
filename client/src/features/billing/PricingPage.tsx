import {
  PLAN_CONFIGS,
  getPlanConfig,
  type AiQuotaDto,
  type PlanConfigDto,
  type PlanTier,
  type UserDto,
} from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, CheckCircle2, Crown, Sparkles, Zap } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { apiRequest, getErrorMessage } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { queryKeys } from '../../lib/queryKeys.js';
import { useAuth } from '../auth/useAuth.js';

function UsageBar({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const isNearLimit = pct >= 85;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
          {used}/{limit} lượt
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-sidebar)]">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            isNearLimit ? 'bg-[var(--status-danger)]' : 'bg-[var(--accent-primary)]',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function PricingPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { showToast } = useWorkspace();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const plansQuery = useQuery({
    queryKey: queryKeys.billingPlans,
    queryFn: () => apiRequest<{ plans: PlanConfigDto[] }>('/billing/plans'),
    staleTime: 5 * 60_000,
  });

  const quotaQuery = useQuery({
    queryKey: queryKeys.billingQuota,
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await apiRequest<{ quota: AiQuotaDto }>('/billing/quota');
      return res.quota;
    },
  });

  const switchPlanMutation = useMutation({
    mutationFn: (plan: PlanTier) =>
      apiRequest<{ user: UserDto; quota: AiQuotaDto; mode: string }>('/billing/plan', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(queryKeys.me, res.user);
      queryClient.setQueryData(queryKeys.billingQuota, res.quota);
      queryClient.invalidateQueries({ queryKey: queryKeys.aiStatus });
      const cfg = getPlanConfig(res.user.plan);
      showToast({
        message: `Đã chuyển sang gói ${cfg.name} (${cfg.aiDailyLimit} lượt/ngày · ${cfg.aiMonthlyLimit} lượt/tháng).`,
      });
    },
    onError: (err) => {
      showToast({
        message: getErrorMessage(err, 'Không thể đổi gói dịch vụ lúc này.'),
        variant: 'error',
      });
    },
  });

  const plans = plansQuery.data?.plans ?? PLAN_CONFIGS;
  const currentPlan: PlanTier = user?.plan ?? 'free';
  const quota = quotaQuery.data;

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Bảng giá &amp; Hạn mức Solva AI
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Nâng cấp gói để mở rộng hạn mức tách công việc thông minh và hỏi đáp kế hoạch mỗi ngày.
          </p>
        </div>
        {user && (
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/today')}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại công việc
          </Button>
        )}
      </div>

      {user && (
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Mức sử dụng Solva AI hiện tại
              </h2>
            </div>
            <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--accent-primary)]">
              Gói {getPlanConfig(currentPlan).name}
            </span>
          </div>

          {quota ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <UsageBar
                label="Hôm nay (UTC)"
                used={quota.usedToday}
                limit={quota.dailyLimit}
              />
              <UsageBar
                label="Tháng này"
                used={quota.usedThisMonth}
                limit={quota.monthlyLimit}
              />
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-[var(--text-muted)]">Đang tải hạn mức AI...</p>
          )}

          <p className="mt-3 text-[11.5px] text-[var(--text-muted)]">
            Chế độ dùng thử: bạn có thể chuyển gói trực tiếp để trải nghiệm hạn mức AI; cổng thanh toán tự động sẽ được tích hợp ở giai đoạn tiếp theo.
          </p>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = Boolean(user) && currentPlan === plan.id;
          const Icon = plan.id === 'max' ? Crown : plan.id === 'pro' ? Zap : Sparkles;

          return (
            <div
              key={plan.id}
              className={cn(
                'relative flex flex-col justify-between rounded-xl border bg-[var(--bg-surface)] p-5 shadow-xs transition-colors',
                plan.highlighted
                  ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/20'
                  : 'border-[var(--border-subtle)]',
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
                      {plan.name}
                    </h3>
                  </div>
                  {plan.badge && (
                    <span className="rounded-full bg-[var(--accent-primary)] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                      {plan.badge}
                    </span>
                  )}
                </div>

                <div className="mt-4">
                  <span className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
                    {plan.priceLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-5 text-[var(--text-muted)]">
                  {plan.description}
                </p>

                <ul className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2 text-[12.5px] text-[var(--text-secondary)]"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-success)]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6">
                {user ? (
                  <Button
                    type="button"
                    variant={isCurrent ? 'secondary' : plan.highlighted ? 'primary' : 'secondary'}
                    className="w-full"
                    disabled={isCurrent || switchPlanMutation.isPending}
                    onClick={() => switchPlanMutation.mutate(plan.id)}
                  >
                    {isCurrent
                      ? 'Gói hiện tại'
                      : switchPlanMutation.isPending
                        ? 'Đang chuyển gói...'
                        : `Chọn gói ${plan.name}`}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant={plan.highlighted ? 'primary' : 'secondary'}
                    className="w-full"
                    onClick={() => navigate('/register')}
                  >
                    Bắt đầu với {plan.name}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[14px] text-[var(--text-muted)]">
        Đang tải bảng giá...
      </div>
    );
  }

  if (user) {
    return <AppShell pageTitle="Bảng giá & Gói AI">{content}</AppShell>;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-[920px] items-center justify-between px-4">
          <Link to="/login" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent-primary)] text-white">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <span className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
              Solva
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Đăng nhập
            </Link>
            <Button type="button" variant="primary" size="sm" onClick={() => navigate('/register')}>
              Đăng ký miễn phí
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[920px] px-4 py-10">{content}</main>
    </div>
  );
}
