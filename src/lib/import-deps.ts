import type { RealStore } from './real-stores';
import type { LlmClient, ReadRules } from './types';

// Test seam for POST /api/import (a route file may only export handlers).
export const importDeps: { llm?: LlmClient; readRules?: (s: RealStore, llm: LlmClient) => Promise<ReadRules | null> } = {};
export const setImportDepsForTests = (d: typeof importDeps | null) => {
  delete importDeps.llm;
  delete importDeps.readRules;
  Object.assign(importDeps, d);
};
