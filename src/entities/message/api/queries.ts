import { useCallback, useRef, useState } from "react";

import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  type ChatDTO,
  type MessageDTO,
  type SendMessageInput,
  api,
  qk,
} from "@/shared/api";
import { uid } from "@/shared/lib";

import { useHistory } from "../model/history";

/** Сообщение в кэше клиента: может быть ещё «в пути» */
export type UiMessage = MessageDTO & { pending?: boolean };

/** Сервер отдаёт последние 100 сообщений, более старые — страницами по `before` */
const PAGE = 100;

/**
 * Свежая страница истории. Более старые сообщения, подгруженные прокруткой
 * вверх, сохраняем: иначе каждое новое сообщение (инвалидация кэша)
 * обрезало бы ленту до последних 100.
 */
async function fetchLatest(qc: QueryClient, chatId: string) {
  const latest = await api.get<UiMessage[]>(`/chats/${chatId}/messages`, {
    limit: PAGE,
  });
  const { setComplete } = useHistory.getState();
  if (latest.length < PAGE) {
    setComplete(chatId, true);
    return latest;
  }
  const cached = qc.getQueryData<UiMessage[]>(qk.messages(chatId)) ?? [];
  const boundary = latest[0].createdAt;
  const older = cached.filter((m) => !m.pending && m.createdAt < boundary);
  if (!older.length) setComplete(chatId, false);
  return [...older, ...latest];
}

export function useMessages(chatId: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.messages(chatId ?? ""),
    queryFn: () => fetchLatest(qc, chatId!),
    enabled: Boolean(chatId),
  });
}

export function prefetchMessages(qc: QueryClient, chatId: string) {
  return qc.prefetchQuery({
    queryKey: qk.messages(chatId),
    queryFn: () => fetchLatest(qc, chatId),
    staleTime: 30_000,
  });
}

/**
 * Подгрузка истории при прокрутке вверх. Возвращает число полученных
 * сообщений или null, если запрос не делался (уже идёт или история вся).
 */
export function useOlderMessages(chatId: string) {
  const qc = useQueryClient();
  const complete = useHistory((s) => s.complete[chatId] ?? false);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  const loadOlder = useCallback(async () => {
    const { complete, setComplete } = useHistory.getState();
    if (busy.current || complete[chatId]) return null;
    const oldest = qc
      .getQueryData<UiMessage[]>(qk.messages(chatId))
      ?.find((m) => !m.pending);
    if (!oldest) return null;
    busy.current = true;
    setLoading(true);
    try {
      const page = await api.get<UiMessage[]>(`/chats/${chatId}/messages`, {
        before: oldest.id,
        limit: PAGE,
      });
      if (page.length < PAGE) setComplete(chatId, true);
      if (page.length)
        qc.setQueryData<UiMessage[]>(qk.messages(chatId), (list) => {
          const ids = new Set(list?.map((m) => m.id));
          return [...page.filter((m) => !ids.has(m.id)), ...(list ?? [])];
        });
      return page.length;
    } catch {
      return 0;
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [qc, chatId]);

  return { hasOlder: !complete, loading, loadOlder };
}

/**
 * Отправка с оптимистичным обновлением: сообщение появляется сразу
 * (с часиками), после ответа сервера заменяется настоящим.
 */
export function useSendMessage(chatId: string, meId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SendMessageInput) =>
      api.post<MessageDTO>(`/chats/${chatId}/messages`, input),
    onMutate: async (input) => {
      const clientId = input.clientId ?? uid("tmp");
      input.clientId = clientId;
      await qc.cancelQueries({ queryKey: qk.messages(chatId) });
      const temp: UiMessage = {
        id: clientId,
        chatId,
        authorId: meId,
        kind: input.kind ?? (input.attachment ? "file" : "text"),
        text: input.text,
        createdAt: new Date().toISOString(),
        replyTo: null,
        attachment: input.attachment ?? null,
        call: null,
        taskEvent: null,
        status: "sent",
        pinned: false,
        clientId,
        pending: true,
      };
      if (input.replyToId) {
        const src = qc
          .getQueryData<UiMessage[]>(qk.messages(chatId))
          ?.find((m) => m.id === input.replyToId);
        if (src)
          temp.replyTo = {
            id: src.id,
            authorId: src.authorId,
            kind: src.kind,
            text: src.text || src.attachment?.name || "",
          };
      }
      qc.setQueryData<UiMessage[]>(qk.messages(chatId), (list) => [
        ...(list ?? []),
        temp,
      ]);
      const touch = (c: ChatDTO): ChatDTO => ({
        ...c,
        lastMessage: temp,
        activityAt: temp.createdAt,
        unreadCount: 0,
      });
      qc.setQueryData<ChatDTO[]>(qk.chats, (list) => {
        if (!list) return list;
        const updated = list.map((c) => (c.id === chatId ? touch(c) : c));
        return updated.sort((a, b) =>
          a.pinned !== b.pinned
            ? a.pinned
              ? -1
              : 1
            : b.activityAt.localeCompare(a.activityAt),
        );
      });
      return { clientId };
    },
    onSuccess: (msg, _input, ctx) => {
      qc.setQueryData<UiMessage[]>(qk.messages(chatId), (list) => {
        const rest = (list ?? []).filter(
          (m) => m.id !== ctx?.clientId && m.id !== msg.id,
        );
        return [...rest, msg].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt),
        );
      });
      qc.invalidateQueries({ queryKey: qk.chats });
    },
    onError: (_e, _input, ctx) => {
      qc.setQueryData<UiMessage[]>(qk.messages(chatId), (list) =>
        (list ?? []).filter((m) => m.id !== ctx?.clientId),
      );
    },
  });
}

export function useDeleteMessage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/messages/${id}`),
    onMutate: (id) => {
      const prev = qc.getQueryData<UiMessage[]>(qk.messages(chatId));
      qc.setQueryData<UiMessage[]>(qk.messages(chatId), (list) =>
        list?.filter((m) => m.id !== id),
      );
      return { prev };
    },
    onError: (_e, _id, ctx) =>
      ctx?.prev && qc.setQueryData(qk.messages(chatId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.chats }),
  });
}

export function usePinMessage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      api.post<MessageDTO>(`/messages/${id}/pin`, { pinned }),
    onMutate: ({ id, pinned }) => {
      qc.setQueryData<UiMessage[]>(qk.messages(chatId), (list) =>
        list?.map((m) => (m.id === id ? { ...m, pinned } : m)),
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.chats }),
  });
}
