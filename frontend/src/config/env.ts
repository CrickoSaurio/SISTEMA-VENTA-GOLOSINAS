const DEFAULT_API_URL = 'http://127.0.0.1:8000/api/v1';
const DEFAULT_TIMEOUT_MS = 10_000;

function readTimeout(raw: string | undefined): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_MS;
}

export const env = {
  /** URL base de la API, sin barra final. */
  apiUrl: (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, ''),
  apiTimeoutMs: readTimeout(import.meta.env.VITE_API_TIMEOUT_MS),
} as const;
