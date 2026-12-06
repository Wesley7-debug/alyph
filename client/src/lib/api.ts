import type { ApiErrorBody } from "@alyph/shared";

const API_BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

let authToken: string | null = null;
let tokenProvider: (() => Promise<string | null>) | null = null;

const NETWORK_ERROR_MESSAGE =
  "We couldn't reach the Alyph server. Check your connection and try again.";

const SERVER_BUSY_MESSAGE =
  "Alyph is restarting or briefly unavailable. Please try again in a moment.";

function statusFallbackMessage(status: number): string {
  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }

  if (status === 403) {
    return "You don't have permission to do that.";
  }

  if (status === 404) {
    return "We couldn't find what you were looking for.";
  }

  if (status === 408) {
    return "That took too long. Please try again.";
  }

  if (status === 429) {
    return "That's a lot of requests. Please wait a moment and try again.";
  }

  if (status >= 500) {
    return SERVER_BUSY_MESSAGE;
  }

  return "Something went wrong. Please try again.";
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function setAuthTokenProvider(
  provider: (() => Promise<string | null>) | null,
): void {
  tokenProvider = provider;
}

async function resolveToken(): Promise<string | null> {
  if (authToken) return authToken;
  if (!tokenProvider) return null;

  authToken = await tokenProvider();
  return authToken;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(init.headers);

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = await resolveToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    throw new ApiError(0, NETWORK_ERROR_MESSAGE, "NETWORK_ERROR");
  }

  if (response.status === 401 && retry && tokenProvider) {
    authToken = null;
    const refreshed = await tokenProvider();

    if (refreshed) {
      return request<T>(path, init, false);
    }
  }

  if (!response.ok) {
    let body: ApiErrorBody | null = null;

    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      body = null;
    }

    throw new ApiError(
      response.status,
      body?.error?.message?.trim() ||
        statusFallbackMessage(response.status),
      body?.error?.code,
      body?.error?.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(
      response.status,
      "We couldn't read the server response. Please try again.",
      "INVALID_RESPONSE",
    );
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  putRaw: <T>(path: string, body: Blob, contentType: string) =>
    request<T>(path, {
      method: "PUT",
      body,
      headers: { "Content-Type": contentType },
    }),
  postRaw: <T>(path: string, body: Blob, contentType: string) =>
    request<T>(path, {
      method: "POST",
      body,
      headers: { "Content-Type": contentType },
    }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PATCH",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
