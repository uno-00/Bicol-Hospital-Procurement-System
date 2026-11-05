import { API_BASE } from "@/config/env";

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly fieldErrors: Record<string, string[]> = {},
    public readonly status = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** The message plus every field error, for a toast or an inline alert. */
  get detail(): string {
    const fields = Object.values(this.fieldErrors).flat();

    if (fields.length === 0) return this.message;

    // The generic "The given data was invalid." adds nothing; say only what is wrong.
    return this.code === "VALIDATION_FAILED" ? fields.join(" ") : `${this.message} ${fields.join(" ")}`;
  }
}

type ApiEnvelope<T> = {
  data?: T;
  error?: {
    code: string;
    message: string;
    field_errors?: Record<string, string[]>;
    fields?: Record<string, string[]>;
  };
  message?: string;
  errors?: Record<string, string[]>;
};

export interface ApiOptions extends RequestInit {
  /** Record version for optimistic concurrency (sent as If-Match). */
  version?: number;
}

async function send<T>(path: string, options: ApiOptions, body?: BodyInit): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");

  if (options.version !== undefined) {
    headers.set("If-Match", `"${options.version}"`);
  }

  if (body !== undefined && typeof body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    body,
    headers,
    credentials: "include",
  });

  const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<T>;

  if (!response.ok) {
    throw new ApiError(
      payload.error?.code ?? (response.status === 401 ? "UNAUTHENTICATED" : "REQUEST_FAILED"),
      payload.error?.message ?? payload.message ?? "The request failed.",
      payload.error?.field_errors ?? payload.error?.fields ?? payload.errors ?? {},
      response.status,
    );
  }

  return payload.data as T;
}

export function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const body = options.body;

  return send<T>(path, options, body === null ? undefined : (body as BodyInit | undefined));
}

export function apiGet<T>(path: string): Promise<T> {
  return send<T>(path, { method: "GET" });
}

export function apiPost<T>(path: string, data: unknown = {}, version?: number): Promise<T> {
  return send<T>(path, { method: "POST", version }, JSON.stringify(data));
}

export function apiPatch<T>(path: string, data: unknown, version?: number): Promise<T> {
  return send<T>(path, { method: "PATCH", version }, JSON.stringify(data));
}

export function apiPut<T>(path: string, data: unknown, version?: number): Promise<T> {
  return send<T>(path, { method: "PUT", version }, JSON.stringify(data));
}

/** Multipart upload. Plain values are sent as form fields, File values as files. */
export function apiUpload<T>(path: string, fields: Record<string, string | Blob | null | undefined>, version?: number): Promise<T> {
  const form = new FormData();

  for (const [name, value] of Object.entries(fields)) {
    if (value !== null && value !== undefined) {
      form.append(name, value);
    }
  }

  return send<T>(path, { method: "POST", version }, form);
}

/** Downloads a file the backend serves (for example a supplier document); errors come back as the usual JSON envelope. */
export async function apiDownload(path: string): Promise<Blob> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: "application/json" }, credentials: "include" });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<unknown>;

    throw new ApiError(payload.error?.code ?? "REQUEST_FAILED", payload.error?.message ?? payload.message ?? "The file could not be opened.", payload.error?.field_errors ?? {}, response.status);
  }

  return response.blob();
}

/** A readable message from any error thrown by these helpers. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail;
  }

  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
