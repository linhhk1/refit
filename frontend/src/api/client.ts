/** Every request goes to the same origin under /api: Caddy proxies it in Docker, Vite in dev. */

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, errorDetail(payload?.detail) ?? response.statusText);
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

/** FastAPI sends `detail` as a string for HTTPException and as a list of `{ msg }` for a 422. */
function errorDetail(detail: unknown): string | undefined {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join(" · ") || undefined;
  return undefined;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};

async function upload(path: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return (await api.post<{ id: string }>(path, form)).id;
}

/** Stores a picture in the database and returns its id for `imageUrl` and `photo_ids`. */
export const uploadImage = (file: File) => upload("/images", file);
/** The same for a return's MP4 or MOV; `imageUrl` serves it too. */
export const uploadVideo = (file: File) => upload("/images/video", file);

export const imageUrl = (id: string | null | undefined) => (id ? `/api/images/${id}` : undefined);
