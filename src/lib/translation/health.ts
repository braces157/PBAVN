export const REQUEST_TIMEOUT_MS = 6_000;
const COOLDOWN_MS = 120_000; // 2 minutes on 429/quota
const TRANSIENT_COOLDOWN_MS = 30_000; // 30 seconds after repeated timeouts/errors
const TRANSIENT_FAILURE_THRESHOLD = 2;

type ProviderHealth = { blockedUntil: number; failures: number };

export function newHealth(): ProviderHealth {
  return { blockedUntil: 0, failures: 0 };
}

export function providerBlocked(health: ProviderHealth): boolean {
  return Date.now() < health.blockedUntil;
}

export function recordProviderSuccess(health: ProviderHealth): void {
  health.failures = 0;
}

export function recordProviderFailure(health: ProviderHealth, hard = false): void {
  if (hard) {
    health.failures = 0;
    health.blockedUntil = Date.now() + COOLDOWN_MS;
    return;
  }
  health.failures += 1;
  if (health.failures >= TRANSIENT_FAILURE_THRESHOLD) {
    health.failures = 0;
    health.blockedUntil = Date.now() + TRANSIENT_COOLDOWN_MS;
  }
}

export function remainingTimeout(deadline?: number): number | null {
  if (deadline === undefined) return REQUEST_TIMEOUT_MS;
  const remaining = deadline - Date.now();
  return remaining > 0 ? Math.min(REQUEST_TIMEOUT_MS, remaining) : null;
}
