import { create } from "zustand";

/** Чаты, история которых загружена до самого первого сообщения */
type HistoryState = {
  complete: Record<string, boolean>;
  setComplete: (chatId: string, complete: boolean) => void;
};

export const useHistory = create<HistoryState>()((set) => ({
  complete: {},
  setComplete: (chatId, complete) =>
    set((s) =>
      s.complete[chatId] === complete
        ? s
        : { complete: { ...s.complete, [chatId]: complete } },
    ),
}));
