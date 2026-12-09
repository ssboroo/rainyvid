export type ProviderCapability = {
  id: string;
  label: string;
  kind: "text" | "video" | "speech" | "audio";
  requiresApiKey: boolean;
  freeTier: "unknown" | "quota-limited" | "self-hosted";
  remoteCompute: true;
  paidByDefault: false;
};

/**
 * RAINYVID never assumes a provider is free or silently invokes a paid endpoint.
 * Provider adapters must declare quota/cost before being enabled.
 */
export function paidInferenceAllowed(): boolean {
  return process.env.VIDEO_PROVIDER_ALLOW_PAID === "true";
}

export function providerConfigured(kind: "text" | "video"): boolean {
  const name = kind === "text" ? process.env.TEXT_PROVIDER : process.env.VIDEO_PROVIDER;
  return Boolean(name && name !== "none");
}

export function assertProviderMayRun(input: { estimatedCostUsd?: number; provider: string }): void {
  const cost = input.estimatedCostUsd ?? 0;
  if (cost > 0 && !paidInferenceAllowed()) {
    throw new Error(`Paid inference blocked for ${input.provider}; explicit opt-in is required.`);
  }
}
