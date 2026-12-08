/** Мок-бэкенд целиком: подключается динамически и только без VITE_API_URL */
export { DB_STORAGE_KEY, StorageFullError, reloadFromStorage } from "./db";
export { HttpError, handleRequest } from "./server";
export { startSimulation, stopSimulation } from "./simulation";
