import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import { config } from '../config.ts';
import { createMockModel } from './mock/model.ts';

export type ResolvedModel = { model: LanguageModel; label: string };

/**
 * Turns `ZUESLY_MODEL` into a model. A missing key is a boot-time error naming
 * the variable, never a silent fall back to the mock: an owner who configured
 * a provider must not get scripted answers that look real.
 */
export function resolveModel(spec: string = config.ZUESLY_MODEL): ResolvedModel {
  if (spec === 'mock') return { model: createMockModel(config.ZUESLY_MOCK_DELAY_MS), label: 'mock' };

  const [provider, ...rest] = spec.split(':');
  const modelId = rest.join(':');
  if (!modelId) throw new Error(`ZUESLY_MODEL must be "mock" or "<provider>:<model>", got "${spec}"`);

  switch (provider) {
    case 'anthropic':
      if (!config.ANTHROPIC_API_KEY) throw new Error('ZUESLY_MODEL uses anthropic, so ANTHROPIC_API_KEY must be set');
      return { model: createAnthropic({ apiKey: config.ANTHROPIC_API_KEY })(modelId), label: spec };
    case 'openai':
      if (!config.OPENAI_API_KEY) throw new Error('ZUESLY_MODEL uses openai, so OPENAI_API_KEY must be set');
      return { model: createOpenAI({ apiKey: config.OPENAI_API_KEY })(modelId), label: spec };
    case 'gateway':
      if (!config.AI_GATEWAY_API_KEY) throw new Error('ZUESLY_MODEL uses gateway, so AI_GATEWAY_API_KEY must be set');
      return { model: modelId, label: spec };
    default:
      throw new Error(`Unknown model provider "${provider}" in ZUESLY_MODEL`);
  }
}
