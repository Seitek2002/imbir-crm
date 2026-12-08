import { useEffect, useRef } from "react";

import { sendTyping } from "@/shared/api";

/** Пока печатаем, напоминаем о себе — у собеседника индикатор гаснет сам */
const REPEAT_MS = 3000;
/** Перестали нажимать клавиши — «печатает» снимаем */
const IDLE_MS = 4000;

/**
 * «Печатает…» для собеседников: реагирует только на ввод пользователя,
 * а не на черновик, подставленный при открытии чата.
 */
export function useTypingSignal(chatId: string, text: string) {
  const draft = useRef(text);
  const touched = useRef(false);
  const state = useRef({ on: false, sentAt: 0, idle: 0 });

  useEffect(() => {
    const s = state.current;
    const stop = () => {
      window.clearTimeout(s.idle);
      if (!s.on) return;
      s.on = false;
      sendTyping(chatId, false);
    };
    if (!touched.current && text === draft.current) return;
    touched.current = true;
    if (!text.trim()) return stop();
    const now = Date.now();
    if (!s.on || now - s.sentAt > REPEAT_MS) {
      s.on = true;
      s.sentAt = now;
      sendTyping(chatId, true);
    }
    window.clearTimeout(s.idle);
    s.idle = window.setTimeout(stop, IDLE_MS);
  }, [chatId, text]);

  // Ушли из чата или отправили сообщение — больше не печатаем
  useEffect(() => {
    const s = state.current;
    return () => {
      window.clearTimeout(s.idle);
      if (s.on) sendTyping(chatId, false);
      s.on = false;
    };
  }, [chatId]);
}
