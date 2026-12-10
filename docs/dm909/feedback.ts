export const errorMessage = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);
