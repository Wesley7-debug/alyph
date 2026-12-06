import type { AiProvider } from "../ai.types";

const providers = new Map<string, AiProvider>();

export function registerAiProvider(provider: AiProvider): void {
  providers.set(provider.id, provider);
}

export function getAiProvider(id?: string): AiProvider | null {
  if (id) return providers.get(id) ?? null;

  return providers.values().next().value ?? null;
}

export function listAiProviders(): string[] {
  return [...providers.keys()];
}
