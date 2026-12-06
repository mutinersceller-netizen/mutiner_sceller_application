import 'server-only';
import { BaseError, ContractFunctionRevertedError } from 'viem';
import type { L10n } from '@/lib/types';
import { ConfigError } from './env';

/** Error carrying a bilingual, plain-language message for the UI. */
export class UserError extends Error {
  constructor(
    public msg: L10n,
    public detail?: string,
    public status = 400,
  ) {
    super(msg.en);
  }
}

export function technicalDetail(err: unknown): string {
  if (err instanceof BaseError) {
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName ?? revert.reason ?? 'reverted';
      return `Contract reverted: ${name}`;
    }
    return err.shortMessage;
  }
  if (err instanceof Error) return err.message.slice(0, 300);
  return String(err).slice(0, 300);
}

export function toUserError(err: unknown, fallback?: L10n): UserError {
  if (err instanceof UserError) return err;
  if (err instanceof ConfigError) {
    return new UserError(
      {
        es: `La app no está configurada: falta ${err.variable}. No se movió dinero.`,
        en: `The app is not configured: ${err.variable} is missing. No money moved.`,
      },
      err.message,
      503,
    );
  }
  return new UserError(
    fallback ?? {
      es: 'Ocurrió un error inesperado. No se movió dinero adicional; puedes reintentar.',
      en: 'An unexpected error occurred. No additional money moved; you can retry.',
    },
    technicalDetail(err),
    500,
  );
}

export function jsonError(err: unknown, fallback?: L10n): Response {
  const u = toUserError(err, fallback);
  return Response.json({ error: { message: u.msg, detail: u.detail } }, { status: u.status });
}
