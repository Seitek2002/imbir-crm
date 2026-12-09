import { Navigate, useLocation, useNavigate, useParams } from "react-router";

import { Mail, MessageCircle, UserRound } from "lucide-react";

import { useCreateChat } from "@/entities/chat";
import { UserAvatar, useDepartments, useUsers } from "@/entities/user";

import { cn, formatLastSeen, haptic, useT } from "@/shared/lib";
import { useSession } from "@/shared/model";
import {
  BackButton,
  EmptyState,
  ListGroup,
  ListRow,
  NavBar,
  Screen,
  ScrollArea,
  Spinner,
} from "@/shared/ui";

function RoundAction({
  icon,
  label,
  onClick,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="pressable flex w-24 flex-col items-center gap-1.5"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary shadow-soft [&_svg]:size-[1.35rem]">
        {loading ? <Spinner className="size-5" /> : icon}
      </span>
      <span className="text-[0.75rem] font-medium text-primary">{label}</span>
    </button>
  );
}

/** Профиль коллеги: открывается по имени, аватарке или @упоминанию в чате */
export function PersonPage() {
  const t = useT();
  const navigate = useNavigate();
  const { userId = "" } = useParams();
  // Профиль открыт внутри раздела (чаты или задачи) — туда и «назад»
  const section = `/${useLocation().pathname.split("/")[1] || "chats"}`;
  const meId = useSession((s) => s.userId);
  const { data: users, isLoading } = useUsers();
  const { data: departments } = useDepartments();
  const createChat = useCreateChat();

  // Свой профиль — это раздел «Профиль» с настройками
  if (userId === meId) return <Navigate to="/profile" replace />;

  const user = users?.find((u) => u.id === userId);
  const nav = (
    <NavBar title={t.person.title} left={<BackButton fallback={section} />} />
  );

  if (!user) {
    return (
      <Screen>
        {nav}
        {!isLoading && (
          <EmptyState icon={<UserRound />} title={t.person.notFound} />
        )}
      </Screen>
    );
  }

  const department = departments?.find((d) => d.id === user.departmentId);
  const status =
    user.presence === "online"
      ? t.chats.online
      : user.presence === "dnd"
        ? t.profile.statuses.dnd
        : formatLastSeen(user.lastSeenAt);

  // Личный чат: сервер вернёт существующий, если он уже есть
  const write = () =>
    createChat.mutate(
      { kind: "direct", memberIds: [user.id] },
      { onSuccess: (c) => navigate(`/chats/${c.id}`) },
    );

  return (
    <Screen>
      {nav}
      <ScrollArea className="pb-10">
        <div className="mx-auto max-w-lg">
          <div className="flex animate-fade-up flex-col items-center px-6 pb-5 pt-3 text-center">
            <UserAvatar user={user} size={6.5} withPresence />
            <h2 className="mt-3 text-[1.625rem] font-bold leading-tight">
              {user.name}
            </h2>
            <p
              className={cn(
                "mt-0.5 text-[0.9375rem]",
                user.presence === "online" ? "text-primary" : "text-fg-2",
              )}
            >
              {status}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <RoundAction
                icon={<MessageCircle />}
                label={t.chatInfo.message}
                loading={createChat.isPending}
                onClick={write}
              />
              <RoundAction
                icon={<Mail />}
                label={t.person.mail}
                onClick={() => {
                  haptic("light");
                  window.location.href = `mailto:${user.email}`;
                }}
              />
            </div>
          </div>

          <ListGroup className="mb-4">
            <ListRow title={`@${user.handle}`} subtitle={t.person.handle} />
            <ListRow title={user.email} subtitle={t.chatInfo.email} />
            {user.position && (
              <ListRow title={user.position} subtitle={t.chatInfo.position} />
            )}
            {department && (
              <ListRow title={department.name} subtitle={t.person.department} />
            )}
            <ListRow
              title={t.profile.roles[user.role]}
              subtitle={t.person.role}
            />
          </ListGroup>
        </div>
      </ScrollArea>
    </Screen>
  );
}
