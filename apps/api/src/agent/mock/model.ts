import type { LanguageModelV4, LanguageModelV4StreamPart, LanguageModelV4Usage } from '@ai-sdk/provider';
import { planStep, type StepPlan } from './script.ts';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function slices(text: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

function usage(inputChars: number, outputChars: number): LanguageModelV4Usage {
  const input = Math.ceil(inputChars / 4);
  const output = Math.ceil(outputChars / 4);
  return {
    inputTokens: { total: input, noCache: input, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: output, text: output, reasoning: undefined },
  };
}

function* partsOf(plan: StepPlan, stepId: string): Generator<LanguageModelV4StreamPart> {
  if (plan.reasoning) {
    yield { type: 'reasoning-start', id: `${stepId}-r` };
    for (const delta of slices(plan.reasoning, 12)) yield { type: 'reasoning-delta', id: `${stepId}-r`, delta };
    yield { type: 'reasoning-end', id: `${stepId}-r` };
  }
  if (plan.fail) {
    yield { type: 'error', error: new Error(plan.fail) };
    return;
  }
  if (plan.text) {
    yield { type: 'text-start', id: `${stepId}-t` };
    for (const delta of slices(plan.text, 6)) yield { type: 'text-delta', id: `${stepId}-t`, delta };
    yield { type: 'text-end', id: `${stepId}-t` };
  }
  for (const [i, call] of (plan.toolCalls ?? []).entries()) {
    const id = `${stepId}-call-${i}`;
    const input = JSON.stringify(call.input);
    yield { type: 'tool-input-start', id, toolName: call.toolName };
    for (const delta of slices(input, 48)) yield { type: 'tool-input-delta', id, delta };
    yield { type: 'tool-input-end', id };
    yield { type: 'tool-call', toolCallId: id, toolName: call.toolName, input };
  }
}

/**
 * A language model with no provider behind it. It streams reasoning, text and
 * tool calls in the same V4 stream parts a real provider emits, so every layer
 * above it (the tool loop, the UI message stream, the browser) runs for real,
 * for free, and the same way on every run.
 */
export function createMockModel(delayMs: number): LanguageModelV4 {
  let stepCounter = 0;

  return {
    specificationVersion: 'v4',
    provider: 'zuesly-mock',
    modelId: 'mock-builder-1',
    supportedUrls: {},

    async doGenerate() {
      throw new Error('The mock model only streams');
    },

    async doStream({ prompt, abortSignal }) {
      const plan = planStep(prompt);
      const stepId = `mock-${Date.now().toString(36)}-${stepCounter++}`;
      const promptChars = JSON.stringify(prompt).length;
      let outputChars = 0;

      const stream = new ReadableStream<LanguageModelV4StreamPart>({
        async start(controller) {
          controller.enqueue({ type: 'stream-start', warnings: [] });
          controller.enqueue({
            type: 'response-metadata',
            id: stepId,
            modelId: 'mock-builder-1',
            timestamp: new Date(),
          });
          for (const part of partsOf(plan, stepId)) {
            if (abortSignal?.aborted) break;
            if ('delta' in part) outputChars += part.delta.length;
            controller.enqueue(part);
            if (delayMs > 0) await sleep(delayMs);
          }
          controller.enqueue({
            type: 'finish',
            finishReason: {
              unified: plan.toolCalls?.length ? 'tool-calls' : plan.fail ? 'error' : 'stop',
              raw: undefined,
            },
            usage: usage(promptChars, outputChars),
          });
          controller.close();
        },
      });
      return { stream };
    },
  };
}
