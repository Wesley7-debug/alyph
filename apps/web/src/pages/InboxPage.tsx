import {
  Fragment,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ConversationDetail,
  ConversationStatus,
  ConversationSummary,
  Message,
} from "@alyph/shared";
import { CONVERSATION_STATUSES } from "@alyph/shared";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Inbox as InboxIcon,
  MessageSquare,
  Search,
  Send,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Avatar } from "../components/ui/Avatar";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { Input } from "../components/ui/Input";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  cn,
  formatConversationTime,
  formatDayLabel,
  formatMessageTime,
  formatPhone,
} from "../lib/utils";

const statusLabels: Record<ConversationStatus, string> = {
  OPEN: "Open",
  PENDING: "Pending",
  CLOSED: "Closed",
};

const statusTabs: Array<{
  value: ConversationStatus | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "PENDING", label: "Pending" },
  { value: "CLOSED", label: "Closed" },
];

export function InboxPage() {
  const { activeBusiness } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get("c");

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [status, setStatus] = useState<ConversationStatus | "ALL">("ALL");
  const [draft, setDraft] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const params = new URLSearchParams();
  if (status !== "ALL") params.set("status", status);
  if (deferredSearch.trim()) params.set("search", deferredSearch.trim());
  const listPath = `/conversations${params.size > 0 ? `?${params.toString()}` : ""}`;

  const conversationsQuery = useQuery({
    queryKey: [
      "conversations",
      activeBusiness?.id,
      status,
      deferredSearch.trim(),
    ],
    queryFn: () =>
      api.get<{ conversations: ConversationSummary[] }>(listPath),
    enabled: Boolean(activeBusiness),
    refetchInterval: 15_000,
  });

  const detailQuery = useQuery({
    queryKey: ["conversation", activeBusiness?.id, selectedId],
    queryFn: () =>
      api.get<{ conversation: ConversationDetail }>(
        `/conversations/${selectedId}`,
      ),
    enabled: Boolean(activeBusiness && selectedId),
    refetchInterval: 10_000,
  });

  const detail = detailQuery.data?.conversation;
  const conversations = conversationsQuery.data?.conversations ?? [];

  useEffect(() => {
    setDraft("");
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;

    let cancelled = false;

    api
      .post(`/conversations/${selectedId}/read`)
      .then(() => {
        if (!cancelled) {
          void queryClient.invalidateQueries({
            queryKey: ["conversations"],
          });
        }
      })
      .catch(() => {
        // Marking as read is best effort.
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, queryClient]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [detail?.messages.length, selectedId]);

  const sendMessage = useMutation({
    mutationFn: (body: string) =>
      api.post<{ message: Message; simulated: boolean }>(
        `/conversations/${selectedId}/messages`,
        { body },
      ),
    onSuccess: (result) => {
      setDraft("");

      if (result.simulated) {
        toast.info(
          "Sent in demo mode — connect WhatsApp in Settings for real delivery.",
        );
      }

      void queryClient.invalidateQueries({
        queryKey: ["conversation", activeBusiness?.id, selectedId],
      });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not send that message",
      );
    },
  });

  const updateStatus = useMutation({
    mutationFn: (nextStatus: ConversationStatus) =>
      api.patch<{ conversation: ConversationSummary }>(
        `/conversations/${selectedId}`,
        { status: nextStatus },
      ),
    onSuccess: () => {
      toast.success("Conversation updated");
      void queryClient.invalidateQueries({
        queryKey: ["conversation", activeBusiness?.id, selectedId],
      });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not update that conversation",
      );
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();

    if (!body || !selectedId || sendMessage.isPending) return;

    sendMessage.mutate(body);
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[560px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <aside
        className={cn(
          "w-full flex-col border-r border-slate-100 md:w-[340px] md:shrink-0",
          selectedId ? "hidden md:flex" : "flex",
        )}
      >
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Inbox
            </h1>
            <Badge tone="brand">{conversations.length}</Badge>
          </div>

          <Input
            placeholder="Search conversations"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            icon={<Search className="h-4 w-4" />}
            aria-label="Search conversations"
          />

          <div className="flex flex-wrap gap-1">
            {statusTabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatus(tab.value)}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                  status === tab.value
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-700",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto p-2">
          {conversationsQuery.isLoading ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 rounded-xl p-2"
                >
                  <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : conversationsQuery.isError ? (
            <EmptyState
              icon={AlertCircle}
              title="Could not load conversations"
              description={
                conversationsQuery.error instanceof ApiError
                  ? conversationsQuery.error.message
                  : "Check the API connection and try again."
              }
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void conversationsQuery.refetch();
                  }}
                >
                  Try again
                </Button>
              }
            />
          ) : conversations.length === 0 ? (
            <EmptyState
              icon={InboxIcon}
              title="No conversations"
              description="When customers message your WhatsApp number, their chats will show up here."
              className="py-10"
            />
          ) : (
            conversations.map((conversation) => (
              <ConversationRow
                key={conversation.id}
                conversation={conversation}
                selected={conversation.id === selectedId}
                onSelect={() => setSearchParams({ c: conversation.id })}
              />
            ))
          )}
        </div>
      </aside>

      <section
        className={cn(
          "min-w-0 flex-1 flex-col bg-slate-50/50",
          selectedId ? "flex" : "hidden md:flex",
        )}
      >
        {!selectedId ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <MessageSquare className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Select a conversation
            </h2>
            <p className="mt-1 max-w-xs text-sm text-slate-500">
              Choose a chat on the left to read the history and reply.
            </p>
          </div>
        ) : detailQuery.isLoading ? (
          <ChatSkeleton />
        ) : detailQuery.isError || !detail ? (
          <EmptyState
            icon={AlertCircle}
            title="Conversation unavailable"
            description={
              detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : "This conversation may have been deleted."
            }
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchParams({})}
              >
                Back to inbox
              </Button>
            }
          />
        ) : (
          <>
            <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-100 bg-white px-4">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                onClick={() => setSearchParams({})}
                aria-label="Back to conversations"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <Avatar name={detail.contact.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {detail.contact.name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {formatPhone(detail.contact.waId)}
                  {detail.contact.company
                    ? ` · ${detail.contact.company}`
                    : ""}
                </p>
              </div>
              <select
                value={detail.status}
                onChange={(event) =>
                  updateStatus.mutate(
                    event.target.value as ConversationStatus,
                  )
                }
                disabled={updateStatus.isPending}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-500/10"
                aria-label="Conversation status"
              >
                {CONVERSATION_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value]}
                  </option>
                ))}
              </select>
            </div>

            <div className="scrollbar-thin flex-1 overflow-y-auto p-4">
              <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
                {detail.messages.length === 0 ? (
                  <p className="py-16 text-center text-sm text-slate-500">
                    No messages yet. Say hello 👋
                  </p>
                ) : (
                  detail.messages.map((message, index) => {
                    const previous = detail.messages[index - 1];
                    const showDay =
                      !previous ||
                      previous.createdAt.slice(0, 10) !==
                        message.createdAt.slice(0, 10);

                    return (
                      <Fragment key={message.id}>
                        {showDay && (
                          <div className="my-3 flex justify-center">
                            <span className="rounded-full bg-white px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-400 ring-1 ring-slate-200">
                              {formatDayLabel(message.createdAt)}
                            </span>
                          </div>
                        )}
                        <MessageBubble message={message} />
                      </Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="shrink-0 border-t border-slate-100 bg-white p-3"
            >
              <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm transition focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-500/10">
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      const body = draft.trim();
                      if (body && selectedId && !sendMessage.isPending) {
                        sendMessage.mutate(body);
                      }
                    }
                  }}
                  placeholder="Type a message..."
                  className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
                <Button
                  type="submit"
                  size="icon"
                  loading={sendMessage.isPending}
                  disabled={!draft.trim()}
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="mx-auto mt-2 max-w-3xl px-1 text-[11px] text-slate-400">
                Enter to send · Shift + Enter for a new line
              </p>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function ConversationRow({
  conversation,
  selected,
  onSelect,
}: {
  conversation: ConversationSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition",
        selected
          ? "bg-brand-50 ring-1 ring-brand-100"
          : "hover:bg-slate-50",
      )}
    >
      <Avatar name={conversation.contact.name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-slate-900">
            {conversation.contact.name}
          </p>
          <span className="shrink-0 text-[11px] text-slate-400">
            {formatConversationTime(conversation.lastMessageAt)}
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          <p className="truncate text-xs text-slate-500">
            {conversation.lastMessage?.body ?? "No messages yet"}
          </p>
          {conversation.unreadCount > 0 && (
            <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-white">
              {conversation.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const outbound = message.direction === "OUTBOUND";

  return (
    <div className={cn("flex", outbound ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
          outbound
            ? "rounded-br-md bg-brand-600 text-white"
            : "rounded-bl-md border border-slate-200 bg-white text-slate-800",
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <div
          className={cn(
            "mt-1 flex items-center justify-end gap-1 text-[10px]",
            outbound ? "text-brand-100/80" : "text-slate-400",
          )}
        >
          <span>{formatMessageTime(message.createdAt)}</span>
          {outbound &&
            (message.status === "READ" ? (
              <CheckCheck className="h-3 w-3" />
            ) : message.status === "DELIVERED" ? (
              <CheckCheck className="h-3 w-3 opacity-70" />
            ) : message.status === "FAILED" ? (
              <AlertCircle className="h-3 w-3 text-red-200" />
            ) : (
              <Check className="h-3 w-3" />
            ))}
        </div>
      </div>
    </div>
  );
}

function ChatSkeleton() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 bg-white px-4">
        <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
        <div className="space-y-2">
          <div className="h-3 w-32 animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
      <div className="flex-1 space-y-4 p-6">
        <div className="h-16 w-2/3 animate-pulse rounded-2xl bg-slate-100" />
        <div className="ml-auto h-12 w-1/2 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-20 w-3/5 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    </div>
  );
}
