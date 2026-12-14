import { env } from '@/config/env';
import { ResponseShapeError } from '../validation/schema';
import { ApiError } from './ApiError';
import { errorFromNetwork, errorFromResponse } from './errorMapper';

type HttpMethod = 'GET' | 'POST' | 'PATCH';
type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions<T> {
  /** Valida y tipa el cuerpo de la respuesta. */
  parse: (data: unknown) => T;
  query?: Record<string, QueryValue>;
  body?: unknown;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(`${env.apiUrl}${path.startsWith('/') ? path : `/${path}`}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * Hace una petición a la API y devuelve el cuerpo ya validado.
 * Cualquier fallo (red, tiempo agotado, HTTP 4xx/5xx o respuesta con forma
 * inesperada) se lanza como ApiError.
 */
export async function request<T>(method: HttpMethod, path: string, options: RequestOptions<T>): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, env.apiTimeoutMs);
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (cause) {
    throw errorFromNetwork(cause, timedOut);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  const body = await readBody(response);

  if (!response.ok) {
    throw errorFromResponse(response.status, body);
  }

  try {
    return options.parse(body);
  } catch (cause) {
    if (cause instanceof ResponseShapeError) {
      console.error('[api]', method, path, cause.message);
      throw new ApiError({
        code: 'RESPUESTA_INVALIDA',
        status: response.status,
        message: 'La API devolvió datos con un formato inesperado.',
        details: cause.message,
      });
    }
    throw cause;
  }
}

export const http = {
  get: <T>(path: string, options: RequestOptions<T>) => request('GET', path, options),
  post: <T>(path: string, options: RequestOptions<T>) => request('POST', path, options),
  patch: <T>(path: string, options: RequestOptions<T>) => request('PATCH', path, options),
};

/** Tamaño máximo de página que acepta la API. */
export const MAX_PAGE_SIZE = 100;

/**
 * Recorre todas las páginas de un listado paginado de la API.
 * El catálogo tiene como máximo 500 productos, así que son pocas peticiones.
 */
export async function fetchAllPages<T>(
  fetchPage: (pagina: number, tamano: number) => Promise<{ items: T[]; total: number }>,
): Promise<{ items: T[]; total: number }> {
  const items: T[] = [];
  let pagina = 1;
  let total = 0;
  // Límite de seguridad para no quedar en un bucle si la API cambia el total.
  while (pagina <= 1000) {
    const page = await fetchPage(pagina, MAX_PAGE_SIZE);
    total = page.total;
    items.push(...page.items);
    if (page.items.length < MAX_PAGE_SIZE || items.length >= total) break;
    pagina += 1;
  }
  return { items, total };
}
