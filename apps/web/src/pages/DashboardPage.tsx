import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import type { DashboardResponse } from "@alyph/shared";
import { format, parseISO } from "date-fns";
import {
  ArrowRight,
  ChevronRight,
  FileText,
  Inbox,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader } from "../components/layout/PageHeader";
import { Avatar } from "../components/ui/Avatar";
import { Button } from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  firstName,
  formatConversationTime,
  formatNumber,
} from "../lib/utils";

function barHeight(value: number, max: number): number {
  if (value === 0) return 3;
  return Math.max(8, (value / max) * 100);
}

export function DashboardPage() {
  const { user, activeBusiness } = useAuth();
  const navigate = useNavigate();

  const query = useQuery({
    queryKey: ["dashboard", activeBusiness?.id],
    queryFn: () => api.get<DashboardResponse>("/dashboard"),
    enabled: Boolean(activeBusiness),
  });

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user ? firstName(user.name) : "there"}`}
        description={
          activeBusiness
            ? `Here is what is happening at ${activeBusiness.name} today.`
            : "Here is what is happening today."
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => navigate("/contacts")}
            >
              <Plus className="h-4 w-4" />
              Add contact
            </Button>
            <Button onClick={() => navigate("/inbox")}>
              Open inbox
              <ArrowRight className="h-4 w-4" />
            </Button>
          </>
        }
      />

      {query.isLoading && <DashboardSkeleton />}

      {query.isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            We could not load your dashboard
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {query.error instanceof ApiError
              ? query.error.message
              : "Check that the API is running, then try again."}
          </p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>
        </Card>
      )}

      {query.data && <DashboardContent data={query.data} />}
    </div>
  );
}

function DashboardContent({ data }: { data: DashboardResponse }) {
  const navigate = useNavigate();
  const maxActivity = Math.max(
    1,
    ...data.activity.map((point) => point.inbound + point.outbound),
  );

  const stats: Array<{
    label: string;
    value: number;
    hint: string;
    icon: ComponentType<{ className?: string }>;
  }> = [
    {
      label: "Contacts",
      value: data.stats.contacts,
      hint: "People in your address book",
      icon: Users,
    },
    {
      label: "Open chats",
      value: data.stats.openConversations,
      hint: "Conversations needing attention",
      icon: Inbox,
    },
    {
      label: "Messages today",
      value: data.stats.messagesToday,
      hint: "Inbound and outbound",
      icon: MessageCircle,
    },
    {
      label: "Unread",
      value: data.stats.unreadMessages,
      hint: "Waiting for a reply",
      icon: MessageSquare,
    },
  ];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
              {formatNumber(value)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Conversation volume</CardTitle>
                <CardDescription>
                  Last 7 days across WhatsApp
                </CardDescription>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-brand-500" />
                  Inbound
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-slate-200" />
                  Outbound
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex h-48 items-end gap-2 sm:gap-4">
                {data.activity.map((point) => (
                  <div
                    key={point.date}
                    className="flex flex-1 flex-col items-center gap-2"
                  >
                    <div className="flex h-40 w-full items-end justify-center gap-1.5">
                      <div
                        className="w-2.5 rounded-full bg-brand-500 transition-all"
                        style={{
                          height: `${barHeight(point.inbound, maxActivity)}%`,
                        }}
                        title={`${point.inbound} inbound`}
                      />
                      <div
                        className="w-2.5 rounded-full bg-slate-200 transition-all"
                        style={{
                          height: `${barHeight(point.outbound, maxActivity)}%`,
                        }}
                        title={`${point.outbound} outbound`}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-400">
                      {format(parseISO(point.date), "EEE")}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent conversations</CardTitle>
                <CardDescription>
                  Your latest WhatsApp activity
                </CardDescription>
              </div>
              <Link
                to="/inbox"
                className="text-xs font-medium text-brand-700 hover:text-brand-800"
              >
                View all
              </Link>
            </CardHeader>
            <div className="divide-y divide-slate-100">
              {data.recentConversations.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="No conversations yet"
                  description="Incoming WhatsApp messages will appear here once your number is connected."
                />
              ) : (
                data.recentConversations.map((conversation) => (
                  <Link
                    key={conversation.id}
                    to={`/inbox?c=${conversation.id}`}
                    className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50"
                  >
                    <Avatar name={conversation.contact.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {conversation.contact.name}
                        </p>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatConversationTime(
                            conversation.lastMessageAt,
                          )}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {conversation.lastMessage?.body ?? "No messages yet"}
                      </p>
                    </div>
                    {conversation.unreadCount > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-white">
                        {conversation.unreadCount}
                      </span>
                    )}
                  </Link>
                ))
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="overflow-hidden border-0 bg-ink-950 text-white">
            <div className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  WhatsApp
                </span>
                <StatusBadge
                  status={data.whatsapp?.status ?? "DISCONNECTED"}
                />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-400">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {data.whatsapp?.displayName ?? "No number connected"}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {data.whatsapp?.phoneNumberId
                      ? `Phone number ID ${data.whatsapp.phoneNumberId}`
                      : "Demo mode is active"}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                {data.whatsapp?.status === "CONNECTED"
                  ? "Messages are delivered through the WhatsApp Cloud API."
                  : "Messages are simulated locally until you connect Meta credentials."}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 w-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                onClick={() => navigate("/settings")}
              >
                Manage connection
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick actions</CardTitle>
            </CardHeader>
            <div className="space-y-1 px-3 pb-3">
              {[
                {
                  label: "Add a contact",
                  description: "Save a customer's number",
                  icon: UserPlus,
                  to: "/contacts",
                },
                {
                  label: "Create a template",
                  description: "Reuse a message at scale",
                  icon: FileText,
                  to: "/templates",
                },
                {
                  label: "Open the inbox",
                  description: "Reply to your customers",
                  icon: Inbox,
                  to: "/inbox",
                },
              ].map(({ label, description, icon: Icon, to }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => navigate(to)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-50"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-medium text-slate-800">
                      {label}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {description}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                </button>
              ))}
            </div>
          </Card>

          <Card className="border-brand-100 bg-brand-50/60 p-5">
            <div className="flex items-center gap-2 text-brand-700">
              <Sparkles className="h-4 w-4" />
              <p className="text-sm font-semibold">Alyph tip</p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-brand-900/80">
              Connect your WhatsApp Business number in Settings to send real
              messages and receive customer replies directly in this inbox.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card
            key={index}
            className="h-32 animate-pulse border-slate-100 bg-slate-100"
          />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="h-80 animate-pulse border-slate-100 bg-slate-100 xl:col-span-2" />
        <Card className="h-80 animate-pulse border-slate-100 bg-slate-100" />
      </div>
    </div>
  );
}
