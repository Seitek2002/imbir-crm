/**
 * Откуда берутся данные:
 * - VITE_API_MODE=demo — мок-сервер в браузере (данные в localStorage),
 *   бэкенд не нужен. Так собирается публичное демо;
 * - VITE_API_MODE=api — настоящий API по адресу VITE_API_URL.
 * Без VITE_API_MODE режим выбирается по наличию VITE_API_URL.
 * Настройки — в .env.development.local (в git не попадает), см. .env.example.
 */
const apiOrigin = (import.meta.env.VITE_API_URL as string | undefined)
  ?.trim()
  .replace(/\/+$/, "");

const mode = (import.meta.env.VITE_API_MODE as string | undefined)
  ?.trim()
  .toLowerCase();

if (mode && mode !== "demo" && mode !== "api")
  console.warn(`[env] VITE_API_MODE="${mode}": ожидается demo или api`);
if (mode === "api" && !apiOrigin)
  console.warn("[env] VITE_API_MODE=api без VITE_API_URL — работаю в демо");

export const IS_MOCK = mode === "demo" || !apiOrigin;

/** База REST: `${API_URL}/me` → https://host/api/keeper/me */
export const API_URL = !IS_MOCK ? `${apiOrigin}/api/keeper` : "";

/** WebSocket: по умолчанию тот же хост, что и API (https → wss) */
export const WS_URL = (
  (import.meta.env.VITE_WS_URL as string | undefined)?.trim() ||
  (apiOrigin ?? "").replace(/^http/, "ws")
).replace(/\/+$/, "");
