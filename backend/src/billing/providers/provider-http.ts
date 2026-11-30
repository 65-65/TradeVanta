export async function providerRequest(url: string, init: RequestInit, provider: string): Promise<any> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  const text = await response.text();
  let data: any;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!response.ok) throw new Error(`${provider} API ${response.status}: ${JSON.stringify(data).slice(0, 500)}`);
  return data;
}
export const moneyToMinor = (amount: unknown): number => {
  const n = Number(amount); if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round((n + Number.EPSILON) * 100);
};
