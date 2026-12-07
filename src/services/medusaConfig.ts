export type CommerceBackendMode = 'custom' | 'medusa';

export interface MedusaRuntimeConfig {
  mode: CommerceBackendMode;
  backendUrl: string;
  publishableKey: string;
  regionId?: string;
  cashPaymentProviderId?: string;
  snappPayProviderId?: string;
}

type EnvRecord = Record<string, string | boolean | undefined>;

function readImportMetaEnv(): EnvRecord {
  try {
    const meta = import.meta as unknown as { env?: EnvRecord };
    return meta?.env ?? {};
  } catch {
    return {};
  }
}

export function getMedusaRuntimeConfig(envOverride?: EnvRecord): MedusaRuntimeConfig {
  const env = envOverride ?? readImportMetaEnv();
  const rawMode = String(env.VITE_COMMERCE_BACKEND ?? 'custom').trim().toLowerCase();
  const backendUrl = String(env.VITE_MEDUSA_BACKEND_URL ?? '').trim().replace(/\/+$/, '');
  const publishableKey = String(env.VITE_MEDUSA_PUBLISHABLE_KEY ?? '').trim();
  const regionId = String(env.VITE_MEDUSA_REGION_ID ?? '').trim() || undefined;
  const cashPaymentProviderId =
    String(env.VITE_MEDUSA_PAYMENT_PROVIDER_CASH ?? '').trim() || undefined;
  const snappPayProviderId =
    String(env.VITE_MEDUSA_PAYMENT_PROVIDER_SNAPP ?? '').trim() || undefined;

  const mode: CommerceBackendMode =
    rawMode === 'medusa' && backendUrl.length > 0 && publishableKey.length > 0
      ? 'medusa'
      : 'custom';

  return {
    mode,
    backendUrl,
    publishableKey,
    regionId,
    cashPaymentProviderId,
    snappPayProviderId,
  };
}

export function isMedusaBackendEnabled(envOverride?: EnvRecord): boolean {
  return getMedusaRuntimeConfig(envOverride).mode === 'medusa';
}
