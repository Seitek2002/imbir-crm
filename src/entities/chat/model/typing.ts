import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Кто сейчас печатает: chatId → userIds. Наполняется realtime-событиями */
type TypingState = {
  setTyping: (chatId: string, userId: string, on: boolean) => void;
  typing: Record<string, string[]>;
};

/**
 * Собеседник мог закрыть вкладку, не сняв «печатает» (обрыв сети, сон
 * ноутбука). Пока он печатает, событие приходит заново каждые ~3 с, так что
 * без обновления индикатор гаснет сам.
 */
const TYPING_TTL_MS = 6000;
const expiry = new Map<string, number>();

export const useTyping = create<TypingState>()((set, get) => ({
  typing: {},
  setTyping: (chatId, userId, on) => {
    const key = `${chatId}:${userId}`;
    window.clearTimeout(expiry.get(key));
    expiry.delete(key);
    if (on)
      expiry.set(
        key,
        window.setTimeout(
          () => get().setTyping(chatId, userId, false),
          TYPING_TTL_MS,
        ),
      );
    set((s) => {
      const cur = s.typing[chatId] ?? [];
      if (on === cur.includes(userId)) return s;
      const next = on ? [...cur, userId] : cur.filter((id) => id !== userId);
      return { typing: { ...s.typing, [chatId]: next } };
    });
  },
}));

/** Черновики сообщений по чатам — переживают перезагрузку, как в Telegram */
type DraftsState = {
  drafts: Record<string, string>;
  setDraft: (chatId: string, text: string) => void;
};

export const useDrafts = create<DraftsState>()(
  persist(
    (set) => ({
      drafts: {},
      setDraft: (chatId, text) =>
        set((s) => {
          const drafts = { ...s.drafts };
          if (text.trim()) drafts[chatId] = text;
          else delete drafts[chatId];
          return { drafts };
        }),
    }),
    { name: "imbir.drafts" },
  ),
);
