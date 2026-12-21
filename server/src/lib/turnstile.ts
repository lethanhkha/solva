export function getTurnstileSiteKey(): string | null {
  const key = process.env.TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!key || !secret) return null;
  return key;
}

export async function verifyTurnstileToken(params: {
  token?: string;
  ip?: string;
  enforceInTest?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;

  if (process.env.NODE_ENV === 'test' && !params.enforceInTest) {
    return true;
  }

  const token = params.token?.trim();
  if (!token) return false;

  const body = new URLSearchParams({
    secret,
    response: token,
    ...(params.ip && params.ip !== 'local' ? { remoteip: params.ip } : {}),
  });

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch (err) {
    console.error('[turnstile] Verification failed:', err);
    return false;
  }
}
