/** Plugin configuration schema mirror (see Config in lib/index.js). */
export interface JevVerifyAutoGuardConfig {
  enabled?: boolean;
  safetyCheck?: boolean;
  loopCheck?: boolean;
  tools?: string[];
  determinismFirst?: boolean;
  denyThreshold?: number;
  maxJevCallsPerSession?: number;
  loopConsecutive?: number;
  loopCooldownMs?: number;
  loopMinChars?: number;
  statusTool?: boolean;
}
export interface JevVerifyProviderConfig {
  baseURL?: string;
  apiKey?: string;
  apiKeyEnv?: string;
  model?: string;
  path?: string;
  stateField?: string;
  jsonMode?: string;
  concurrency?: number;
  timeoutMs?: number;
}
export interface JevVerifyConfig {
  enabled?: boolean;
  apiKey?: string;
  apiKeyEnv?: string;
  baseURL?: string;
  model?: string;
  provider?: string;
  cascade?: string[];
  providers?: Record<string, JevVerifyProviderConfig>;
  timeoutMs?: number;
  maxQuestionsPerCall?: number;
  verifyEnabled?: boolean;
  autoGuard?: JevVerifyAutoGuardConfig;
}
export function apply(ctx: unknown, config: JevVerifyConfig): void;
export const name: string;
export const inject: string[];
export const Config: unknown;
export function verifyAgainstLiveApi(options: unknown): Promise<unknown>;
