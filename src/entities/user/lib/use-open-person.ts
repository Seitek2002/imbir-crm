import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router";

import { useSession } from "@/shared/model";

import { useUserMap } from "../api/queries";
import { findMentioned } from "./names";

/** Разделы, внутри которых открывается профиль коллеги (список слева остаётся) */
const SECTIONS = ["chats", "tasks"] as const;

/**
 * Открыть профиль человека по id. Профиль открывается в текущем разделе
 * (/tasks/people/7 из задачи, /chats/people/7 из чата), свой — «Профиль».
 */
export function useOpenPerson() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const meId = useSession((s) => s.userId);
  return useCallback(
    (userId: null | string | undefined) => {
      if (!userId) return;
      if (userId === meId) return navigate("/profile");
      const top = pathname.split("/")[1];
      const section = SECTIONS.find((s) => s === top) ?? "chats";
      navigate(`/${section}/people/${userId}`);
    },
    [navigate, pathname, meId],
  );
}

/** То же по «@упоминанию» в тексте; неизвестное имя — ничего не делаем */
export function useOpenMention() {
  const users = useUserMap();
  const openPerson = useOpenPerson();
  return useCallback(
    (token: string) => openPerson(findMentioned(users.values(), token)?.id),
    [users, openPerson],
  );
}
