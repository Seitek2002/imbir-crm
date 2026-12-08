import { WS_URL } from "../config/env";
import { useSession } from "../model/session";
import { type RealtimeEvent, realtime } from "./realtime";

/**
 * WebSocket Keeper: сервер присылает события в формате RealtimeEvent, мы
 * кладём их в тот же realtime-хаб, что и мок, — realtime-bridge не знает,
 * откуда они пришли.
 */

const PING_MS = 25_000;
const MAX_BACKOFF_MS = 30_000;

let ws: null | WebSocket = null;
let token: null | string = null;
let attempt = 0;
/** Соединение уже было открыто: после обрыва нужно перечитать пропущенное */
let wasOpen = false;
let reconnectTimer: null | number = null;
let pingTimer: null | number = null;

function clearTimers() {
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  if (pingTimer) window.clearInterval(pingTimer);
  reconnectTimer = pingTimer = null;
}

function send(data: object) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function scheduleReconnect() {
  if (!token || reconnectTimer) return;
  const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
  attempt += 1;
  // Разброс, чтобы клиенты не ломились на сервер все разом после его рестарта
  reconnectTimer = window.setTimeout(
    () => {
      reconnectTimer = null;
      open();
    },
    delay * (0.75 + Math.random() * 0.5),
  );
}

function open() {
  if (!token || ws) return;
  const socket = new WebSocket(
    `${WS_URL}/ws/keeper/?token=${encodeURIComponent(token)}`,
  );
  ws = socket;

  socket.onopen = () => {
    attempt = 0;
    pingTimer = window.setInterval(() => send({ type: "ping" }), PING_MS);
    // События за время обрыва потеряны — пусть экран перечитает данные
    if (wasOpen) realtime.emit({ type: "reset" });
    wasOpen = true;
  };

  socket.onmessage = (e) => {
    let event: { type?: unknown } | null = null;
    try {
      event = JSON.parse(String(e.data));
    } catch {
      return;
    }
    if (!event || typeof event.type !== "string") return;
    if (event.type === "pong" || event.type === "error") return;
    realtime.emit(event as RealtimeEvent);
  };

  socket.onclose = (e) => {
    if (ws !== socket) return;
    ws = null;
    clearTimers();
    if (e.code === 4401) {
      // Токен отозван или просрочен — на экран входа
      token = null;
      useSession.getState().clear();
      return;
    }
    if (e.code === 4403) {
      // Нет доступа к организации — переподключение не поможет
      token = null;
      return;
    }
    scheduleReconnect();
  };
}

/** Сеть вернулась или вкладку открыли снова — не ждём конца паузы */
function reconnectNow() {
  if (!token || ws || document.visibilityState === "hidden") return;
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  reconnectTimer = null;
  attempt = 0;
  open();
}

let listening = false;
function listenNetwork() {
  if (listening) return;
  listening = true;
  window.addEventListener("online", reconnectNow);
  document.addEventListener("visibilitychange", reconnectNow);
}

export function connectSocket(nextToken: string) {
  if (token === nextToken && (ws || reconnectTimer)) return;
  disconnectSocket();
  token = nextToken;
  wasOpen = false;
  attempt = 0;
  listenNetwork();
  open();
}

export function disconnectSocket() {
  token = null;
  clearTimers();
  const socket = ws;
  ws = null;
  socket?.close(1000);
}

export function sendSocketTyping(chatId: string, typing: boolean) {
  send({ type: "chat:typing", chatId, typing });
}
