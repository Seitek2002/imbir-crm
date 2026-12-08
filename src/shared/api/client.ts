import { API_URL, IS_MOCK } from "../config/env";
import { getToken, useSession } from "../model/session";

/**
 * HTTP-клиент. Транспорт выбирается при сборке: с VITE_API_URL — fetch к
 * настоящему API, без него — мок-сервер в браузере (localStorage, задержка
 * сети, коды ошибок). Остальной код разницы не видит.
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

type Method = "DELETE" | "GET" | "PATCH" | "POST";
type Options = { body?: unknown; query?: object };

function toQueryString(query?: object) {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v == null || v === "") continue;
    params.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

function log(method: Method, url: string, status: number | string, ms = 0) {
  if (!import.meta.env.DEV) return;
  const ok = typeof status === "number" && status < 400;
  console.debug(
    `%c[api] ${method} ${url} ${status}${ms ? ` · ${Math.round(ms)}ms` : ""}`,
    ok ? "color:#18baba" : "color:#fc302a",
  );
}

/** 401 на обычном запросе — токен больше не действует: на экран входа */
function onUnauthorized(path: string) {
  if (path !== "/auth/login") useSession.getState().clear();
}

// ── Настоящий API ──────────────────────────────────────────────────────────

async function httpTransport<T>(
  method: Method,
  path: string,
  opts: Options,
): Promise<T> {
  const started = performance.now();
  const url = `${path}${toQueryString(opts.query)}`;
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${url}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    // Нет сети, CORS или сервер не ответил
    log(method, url, "network_error");
    throw new ApiError(503, "network_error");
  }
  log(method, url, res.status, performance.now() - started);

  const isJson = res.headers.get("content-type")?.includes("json");
  const data: unknown = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (res.status === 401) onUnauthorized(path);
    const code =
      data && typeof data === "object" && "code" in data
        ? String(data.code)
        : res.status >= 500
          ? "server_error"
          : "http_error";
    throw new ApiError(res.status, code);
  }
  return data as T;
}

// ── Мок-сервер ─────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function latency(method: Method) {
  // Чтение быстрее записи, как у живого API
  return method === "GET"
    ? 140 + Math.random() * 220
    : 220 + Math.random() * 280;
}

async function mockTransport<T>(
  method: Method,
  path: string,
  opts: Options,
): Promise<T> {
  const started = performance.now();
  const [mock] = await Promise.all([import("./mock"), sleep(latency(method))]);
  const url = `${path}${toQueryString(opts.query)}`;
  const body =
    opts.body === undefined ? undefined : JSON.parse(JSON.stringify(opts.body));
  try {
    const result = mock.handleRequest({
      method,
      path,
      query: opts.query as Record<string, unknown>,
      body,
      token: getToken(),
    });
    log(method, url, 200, performance.now() - started);
    // Ответ «прошёл через сеть»: никаких общих ссылок с базой
    return result === undefined
      ? (undefined as T)
      : (JSON.parse(JSON.stringify(result)) as T);
  } catch (e) {
    if (e instanceof mock.HttpError) {
      log(method, url, `${e.status} ${e.message}`);
      if (e.status === 401) onUnauthorized(path);
      throw new ApiError(e.status, e.message);
    }
    if (e instanceof mock.StorageFullError)
      throw new ApiError(507, "storage_full");
    throw new ApiError(500, "server_error");
  }
}

const transport = IS_MOCK ? mockTransport : httpTransport;

export const api = {
  get: <T>(path: string, query?: object) =>
    transport<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown) =>
    transport<T>("POST", path, { body }),
  patch: <T>(path: string, body?: unknown) =>
    transport<T>("PATCH", path, { body }),
  delete: <T>(path: string) => transport<T>("DELETE", path, {}),
};
