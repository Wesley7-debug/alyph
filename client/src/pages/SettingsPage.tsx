import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BusinessDetail,
  UpdateBusinessInput,
  UpsertWhatsAppInput,
} from "@alyph/shared";
import {
  Building2,
  Copy,
  KeyRound,
  Link2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "../components/layout/PageHeader";
import { Avatar } from "../components/ui/Avatar";
import { Button } from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Input } from "../components/ui/Input";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import { TIMEZONES } from "../lib/constants";

export function SettingsPage() {
  const { activeBusiness, user, refresh } = useAuth();
  const queryClient = useQueryClient();

  const [businessName, setBusinessName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");

  const businessQuery = useQuery({
    queryKey: ["business", activeBusiness?.id],
    queryFn: () =>
      api.get<{ business: BusinessDetail }>(
        `/businesses/${activeBusiness!.id}`,
      ),
    enabled: Boolean(activeBusiness),
  });

  const business = businessQuery.data?.business;
  const whatsapp = business?.whatsapp;

  useEffect(() => {
    if (!business) return;

    setBusinessName(business.name);
    setTimezone(business.timezone);
  }, [business]);

  useEffect(() => {
    if (!whatsapp) return;

    setPhoneNumberId(whatsapp.phoneNumberId ?? "");
    setWabaId(whatsapp.wabaId ?? "");
    setDisplayName(whatsapp.displayName ?? "");
    setVerifyToken(whatsapp.verifyToken ?? "");
  }, [whatsapp]);

  const saveBusiness = useMutation({
    mutationFn: (input: UpdateBusinessInput) =>
      api.patch<unknown>(`/businesses/${activeBusiness!.id}`, input),
    onSuccess: async () => {
      toast.success("Business profile saved");
      await businessQuery.refetch();
      await refresh();
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not save business profile",
      );
    },
  });

  const saveWhatsApp = useMutation({
    mutationFn: (input: UpsertWhatsAppInput) =>
      api.put<unknown>(
        `/businesses/${activeBusiness!.id}/whatsapp`,
        input,
      ),
    onSuccess: () => {
      toast.success("WhatsApp settings saved");
      setAccessToken("");
      void businessQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not save WhatsApp settings",
      );
    },
  });

  const webhookUrl = `${window.location.origin}/api/webhooks/whatsapp`;

  async function copyWebhook() {
    if (!navigator.clipboard) {
      toast.error("Clipboard is not available in this browser");
      return;
    }

    try {
      await navigator.clipboard.writeText(webhookUrl);
      toast.success("Webhook URL copied");
    } catch {
      toast.error("Could not copy the webhook URL");
    }
  }

  function handleBusinessSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBusiness) return;

    saveBusiness.mutate({
      name: businessName.trim(),
      timezone,
    });
  }

  function handleWhatsAppSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBusiness) return;

    saveWhatsApp.mutate({
      phoneNumberId: phoneNumberId.trim(),
      wabaId: wabaId.trim(),
      displayName: displayName.trim(),
      verifyToken: verifyToken.trim(),
      ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
    });
  }

  if (!activeBusiness) {
    return (
      <Card>
        <EmptyState
          icon={Building2}
          title="No workspace selected"
          description="Create or select a workspace to manage your settings."
        />
      </Card>
    );
  }

  if (businessQuery.isLoading) {
    return (
      <div>
        <PageHeader
          title="Settings"
          description="Manage your workspace and WhatsApp connection."
        />
        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="h-96 animate-pulse border-slate-100 bg-slate-100 xl:col-span-2" />
          <Card className="h-96 animate-pulse border-slate-100 bg-slate-100" />
        </div>
      </div>
    );
  }

  if (businessQuery.isError || !business) {
    return (
      <Card>
        <EmptyState
          icon={Building2}
          title="Could not load settings"
          description={
            businessQuery.error instanceof ApiError
              ? businessQuery.error.message
              : "Check the API connection and try again."
          }
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void businessQuery.refetch();
              }}
            >
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const timezoneOptions = Array.from(
    new Set<string>([timezone, ...TIMEZONES]),
  );

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage your workspace and WhatsApp connection."
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Business profile</CardTitle>
                <CardDescription>
                  Shown across your workspace and customer-facing messages.
                </CardDescription>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Building2 className="h-4 w-4" />
              </span>
            </CardHeader>
            <form onSubmit={handleBusinessSubmit}>
              <CardContent className="space-y-4">
                <Input
                  label="Business name"
                  value={businessName}
                  onChange={(event) =>
                    setBusinessName(event.target.value)
                  }
                  required
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="business-timezone"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Timezone
                  </label>
                  <select
                    id="business-timezone"
                    value={timezone}
                    onChange={(event) => setTimezone(event.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                  >
                    {timezoneOptions.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500">
                    Stored with your workspace for reporting and scheduling.
                  </p>
                </div>
              </CardContent>
              <CardFooter>
                <p className="text-xs text-slate-400">
                  Role: {activeBusiness.role.toLowerCase()}
                </p>
                <Button
                  type="submit"
                  loading={saveBusiness.isPending}
                >
                  Save changes
                </Button>
              </CardFooter>
            </form>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>WhatsApp connection</CardTitle>
                <CardDescription>
                  Connect a WhatsApp Business number through Meta's Cloud
                  API.
                </CardDescription>
              </div>
              <StatusBadge status={whatsapp?.status ?? "DISCONNECTED"} />
            </CardHeader>
            <form onSubmit={handleWhatsAppSubmit}>
              <CardContent className="space-y-4">
                <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5 text-xs leading-relaxed text-sky-800">
                  <span className="font-semibold">Demo mode:</span> leave the
                  credentials blank to simulate messages locally. Add a phone
                  number ID and access token to send for real.
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Phone number ID"
                    value={phoneNumberId}
                    onChange={(event) =>
                      setPhoneNumberId(event.target.value)
                    }
                    placeholder="123456789012345"
                    icon={<Smartphone className="h-4 w-4" />}
                  />
                  <Input
                    label="WhatsApp Business Account ID"
                    value={wabaId}
                    onChange={(event) => setWabaId(event.target.value)}
                    placeholder="987654321098765"
                  />
                </div>

                <Input
                  label="Display name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Acme Coffee"
                />

                <Input
                  label="Access token"
                  type="password"
                  value={accessToken}
                  onChange={(event) => setAccessToken(event.target.value)}
                  placeholder={
                    whatsapp?.hasAccessToken
                      ? "•••••••• (leave blank to keep current)"
                      : "Permanent access token"
                  }
                  icon={<KeyRound className="h-4 w-4" />}
                  hint="Stored on the server. Leave blank to keep the existing token."
                />

                <Input
                  label="Webhook verify token"
                  value={verifyToken}
                  onChange={(event) => setVerifyToken(event.target.value)}
                  placeholder="alyph-dev-verify-token"
                  hint="Meta sends this token when verifying your webhook."
                />
              </CardContent>
              <CardFooter>
                <p className="text-xs text-slate-400">
                  Credentials are stored on the server.
                </p>
                <Button
                  type="submit"
                  loading={saveWhatsApp.isPending}
                >
                  Save connection
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="overflow-hidden border-0 bg-ink-950 text-white">
            <div className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Connection
                </span>
                <StatusBadge
                  status={whatsapp?.status ?? "DISCONNECTED"}
                />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-400">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {displayName || whatsapp?.displayName || "Alyph demo"}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {phoneNumberId
                      ? `ID ${phoneNumberId}`
                      : "No phone number ID"}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                {whatsapp?.status === "CONNECTED"
                  ? "Your WhatsApp Business number is connected."
                  : "Messages are simulated until valid credentials are added."}
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Webhook</CardTitle>
                <CardDescription>
                  Point Meta's webhook here to receive messages.
                </CardDescription>
              </div>
              <Link2 className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <code className="min-w-0 flex-1 truncate text-xs text-slate-600">
                  {webhookUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void copyWebhook();
                  }}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white hover:text-slate-700"
                  aria-label="Copy webhook URL"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Subscribe to the{" "}
                <span className="font-medium text-slate-700">messages</span>{" "}
                field. In development, expose port 4000 with a tunnel such as
                ngrok.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Your account</CardTitle>
                <CardDescription>Signed-in team member</CardDescription>
              </div>
              <ShieldCheck className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={user?.name ?? "Alyph"} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {user?.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {user?.email}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="text-xs text-slate-500">Workspace role</span>
                <StatusBadge status={activeBusiness.role} />
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Need teammates? Multi-agent seats are a natural next step for
                this scaffold.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
