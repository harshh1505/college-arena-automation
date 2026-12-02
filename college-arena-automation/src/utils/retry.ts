import { logger } from './logger.js';

export class PermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentError';
  }
}

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  stage: string;
  shouldRetry?: (error: unknown) => boolean;
}

export function isPermanentAuthOrQuotaError(error: unknown): boolean {
  if (error instanceof PermanentError) {
    return true;
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const status = (error as { status?: number; code?: number })?.status ??
    (error as { code?: number })?.code;

  if (status === 401 || status === 403) {
    return true;
  }
  if (
    msg.includes('invalid_grant') ||
    msg.includes('invalid_client') ||
    msg.includes('unauthorized') ||
    msg.includes('api key not valid') ||
    msg.includes('quotaexceeded') ||
    msg.includes('channel_mismatch')
  ) {
    return true;
  }
  return false;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const {
    maxAttempts,
    baseDelayMs = 1500,
    maxDelayMs = 20000,
    stage,
    shouldRetry = (err) => !isPermanentAuthOrQuotaError(err),
  } = options;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const canRetry = attempt < maxAttempts && shouldRetry(error);

      if (!canRetry) {
        logger.error(stage, `Failed permanently on attempt ${attempt}/${maxAttempts}`, error);
        throw error;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = Math.floor(Math.random() * Math.min(1000, expDelay * 0.3));
      const delayMs = expDelay + jitter;

      logger.warn(
        stage,
        `Attempt ${attempt}/${maxAttempts} failed; retrying in ${delayMs}ms`,
        error instanceof Error ? error.message : String(error)
      );

      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}
