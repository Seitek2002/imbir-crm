import { IS_MOCK } from "../config/env";
import { connectSocket, disconnectSocket, sendSocketTyping } from "./socket";

/**
 * Жизненный цикл «живого» канала сессии. С настоящим API — WebSocket,
 * с моком — симуляция коллег. Вызывающему коду всё равно, что внутри.
 */

const loadMock = () => import("./mock");

export function startRealtime(userId: string, token: string) {
  if (IS_MOCK) void loadMock().then((m) => m.startSimulation(userId));
  else connectSocket(token);
}

export function stopRealtime() {
  if (IS_MOCK) void loadMock().then((m) => m.stopSimulation());
  else disconnectSocket();
}

/** «Печатает…» для собеседников. Мок сам за пользователя не печатает */
export function sendTyping(chatId: string, typing: boolean) {
  if (!IS_MOCK) sendSocketTyping(chatId, typing);
}

/**
 * Мок хранит «базу» в localStorage: если её поменяла другая вкладка,
 * перечитываем. Настоящему API это не нужно — у него есть WebSocket.
 */
export function watchMockStorage(onChange: () => void) {
  if (!IS_MOCK) return () => undefined;
  const onStorage = (e: StorageEvent) => {
    void loadMock().then((m) => {
      if (e.key !== m.DB_STORAGE_KEY) return;
      m.reloadFromStorage();
      onChange();
    });
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
