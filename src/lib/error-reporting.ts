export function reportAppError(error: unknown, context: Record<string, unknown> = {}) {
  console.error("[R&M Motors Manager]", context, error);
}
