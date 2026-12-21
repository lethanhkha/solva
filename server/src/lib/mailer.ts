import { AppHttpError } from '../middleware/security.js';

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  resetUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<{ sent: boolean; mode: 'resend' | 'dev-log' }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || 'Solva <noreply@solva.lethanhkha.id.vn>';

  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppHttpError(
        503,
        'UNKNOWN_ERROR',
        'Tính năng gửi email đặt lại mật khẩu hiện tạm thời chưa sẵn sàng. Vui lòng thử lại sau.',
      );
    }
    console.info(`[solva-mailer] Dev reset link for ${params.to}: ${params.resetUrl}`);
    return { sent: true, mode: 'dev-log' };
  }

  const displayName = escapeHtml(params.fullName.trim() || 'bạn');
  const safeUrl = escapeHtml(params.resetUrl);

  const html = `<!doctype html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#fafafa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;padding:28px;">
    <tr>
      <td>
        <p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#18181b;">Solva</p>
        <h1 style="margin:0 0 12px;font-size:16px;font-weight:600;color:#18181b;">Đặt lại mật khẩu tài khoản</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#52525b;">
          Xin chào ${displayName}, chúng tôi vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản Solva của bạn.
        </p>
        <p style="margin:0 0 20px;">
          <a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
            Đặt lại mật khẩu
          </a>
        </p>
        <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#71717a;">
          Liên kết này chỉ sử dụng được 1 lần và sẽ hết hạn sau <strong>30 phút</strong>. Nếu bạn không yêu cầu thao tác này, vui lòng bỏ qua email này.
        </p>
        <p style="margin:0;font-size:12px;color:#a1a1aa;word-break:break-all;">
          Nếu nút không hoạt động, sao chép liên kết sau vào trình duyệt:<br />${safeUrl}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const fetchFn = params.fetchImpl ?? fetch;
  const res = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: '[Solva] Đặt lại mật khẩu tài khoản của bạn',
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error('[solva-mailer] Resend error:', res.status, errText.slice(0, 300));
    throw new AppHttpError(
      502,
      'UNKNOWN_ERROR',
      'Không thể gửi email đặt lại mật khẩu lúc này. Vui lòng thử lại sau.',
    );
  }

  return { sent: true, mode: 'resend' };
}
