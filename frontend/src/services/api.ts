type FieldError = { field: string; message: string };
type ApiOptions = Omit<RequestInit, 'body' | 'credentials'> & { body?: unknown; timeoutMs?: number };

export class ApiError extends Error {
  readonly status: number;
  readonly details: FieldError[];
  readonly currentVersion?: number;

  constructor(message: string, status: number, details: FieldError[] = [], currentVersion?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.currentVersion = currentVersion;
  }
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
export const needsConnection = 'Thao tác này cần kết nối mạng. Hãy kết nối lại và thử lại.';

export function isAccessDenied(error: unknown): error is ApiError {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}

export function isConnectionError(error: unknown) {
  return error instanceof ApiError && (error.status === 0 || (isOffline() && [502, 503, 504].includes(error.status)));
}

export const expectedUser = (userId: string) => ({ 'X-Expected-User-Id': userId });

export async function api<T>(path: string, options?: ApiOptions): Promise<T> {
  return (await apiWithHeaders<T>(path, options)).data;
}

export async function apiWithHeaders<T>(path: string, options: ApiOptions = {}): Promise<{ data: T; headers: Headers }> {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('API path must be relative to /api.');
  const { body, timeoutMs = 15_000, signal, ...requestOptions } = options;
  if (isOffline()) {
    throw new ApiError(['GET', 'HEAD'].includes((options.method ?? 'GET').toUpperCase())
      ? 'Thiết bị đang ngoại tuyến.' : needsConnection, 0);
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(abort, timeoutMs);
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (body !== undefined) headers.set('Content-Type', 'application/json');

  try {
    const response = await fetch(`/api${path}`, {
      ...requestOptions, headers, credentials: 'include', cache: 'no-store',
      signal: controller.signal, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data: unknown;
    try { data = text ? JSON.parse(text) : undefined; } catch { data = undefined; }
    if (!response.ok) {
      const error = data && typeof data === 'object' ? data as Record<string, unknown> : {};
      const details = Array.isArray(error.details) ? error.details.filter((item): item is FieldError => (
        typeof item === 'object' && item !== null && typeof item.field === 'string' && typeof item.message === 'string'
      )) : [];
      throw new ApiError(typeof error.error === 'string' ? error.error : 'Chưa thể hoàn tất yêu cầu. Hãy thử lại.', response.status, details, typeof error.currentVersion === 'number' ? error.currentVersion : undefined);
    }
    if (data === undefined && response.status !== 204) throw new ApiError('Phản hồi từ máy chủ chưa hợp lệ. Hãy thử lại.', response.status);
    return { data: data as T, headers: response.headers };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (signal?.aborted) throw error;
    throw new ApiError(controller.signal.aborted ? 'Yêu cầu mất quá lâu. Hãy thử lại.' : 'Chưa kết nối được. Hãy kiểm tra mạng và thử lại.', 0);
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Có lỗi xảy ra. Hãy thử lại.';
}
