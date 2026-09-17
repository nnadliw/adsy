export type ErrorDetails = Readonly<Record<string, unknown>>;

export class ApplicationError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: ErrorDetails;

  constructor(options: {
    code: string;
    message: string;
    status?: number;
    details?: ErrorDetails;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "ApplicationError";
    this.code = options.code;
    this.status = options.status ?? 400;
    this.details = options.details;
  }
}

export function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApplicationError) {
    return error.message;
  }

  return "Terjadi kesalahan. Silakan coba lagi atau hubungi administrator.";
}
