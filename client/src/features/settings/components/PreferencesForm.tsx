import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type {
  AccountPreferences,
  AccountPreferencesUpdateInput,
} from "@alyph/shared";
import { Save } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import {
  settingsCardClass,
  settingsHelperClass,
  settingsInputClass,
  settingsLabelClass,
} from "../settings-ui";

const timezones = [
  "UTC",
  "Africa/Lagos",
  "Africa/Nairobi",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const weekStartOptions = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function PreferencesForm({
  preferences,
  saving,
  error,
  onSave,
}: {
  preferences: AccountPreferences;
  saving: boolean;
  error: string | null;
  onSave: (input: AccountPreferencesUpdateInput) => void;
}) {
  const [form, setForm] = useState<AccountPreferences>(preferences);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setForm(preferences);
    setLocalError(null);
  }, [preferences]);

  function update<K extends keyof AccountPreferences>(
    key: K,
    value: AccountPreferences[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setLocalError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.publishingWindowStart >= form.publishingWindowEnd) {
      setLocalError("Publishing window must end after it starts.");
      return;
    }

    setLocalError(null);
    onSave(form);
  }

  const timezoneOptions = timezones.includes(form.timezone)
    ? timezones
    : [form.timezone, ...timezones];

  const message = localError ?? error;

  return (
    <section className={settingsCardClass}>
      <div>
        <h2 className="font-display text-xl font-bold tracking-[-0.03em]">
          Preferences
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-950/50">
          Defaults for your account. Brands can override autonomy later.
        </p>
      </div>

      <form className="mt-6 space-y-7" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-timezone" className={settingsLabelClass}>
              Timezone
            </label>
            <input
              id="settings-timezone"
              type="text"
              list="settings-timezones"
              value={form.timezone}
              onChange={(event) => update("timezone", event.target.value)}
              autoComplete="off"
              className={settingsInputClass}
            />
            <datalist id="settings-timezones">
              {timezoneOptions.map((timezone) => (
                <option key={timezone} value={timezone} />
              ))}
            </datalist>
            <p className={settingsHelperClass}>
              Used for scheduling and the publishing window.
            </p>
          </div>

          <div>
            <label htmlFor="settings-week-start" className={settingsLabelClass}>
              Week starts on
            </label>
            <select
              id="settings-week-start"
              value={form.weekStartsOn}
              onChange={(event) =>
                update("weekStartsOn", Number(event.target.value))
              }
              className={settingsInputClass}
            >
              {weekStartOptions.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
            <p className={settingsHelperClass}>
              Controls the weekly strategy and calendar layout.
            </p>
          </div>
        </div>

        <div>
          <span className={settingsLabelClass}>Publishing window</span>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-window-start"
                className="mb-1 block text-[11px] text-ink-950/40"
              >
                Start
              </label>
              <input
                id="settings-window-start"
                type="time"
                value={form.publishingWindowStart}
                onChange={(event) =>
                  update("publishingWindowStart", event.target.value)
                }
                required
                className={settingsInputClass}
              />
            </div>
            <div>
              <label
                htmlFor="settings-window-end"
                className="mb-1 block text-[11px] text-ink-950/40"
              >
                End
              </label>
              <input
                id="settings-window-end"
                type="time"
                value={form.publishingWindowEnd}
                onChange={(event) =>
                  update("publishingWindowEnd", event.target.value)
                }
                required
                className={settingsInputClass}
              />
            </div>
          </div>
          <p className={settingsHelperClass}>
            Alyph only publishes inside this window in your timezone.
          </p>
        </div>

        <div>
          <span className={settingsLabelClass}>Notifications</span>
          <div className="divide-y divide-cream-200 rounded-xl border border-cream-300">
            <NotificationRow
              title="Approval requests"
              description="Tell me when a post or reply needs my approval."
              checked={form.notifyApprovals}
              onChange={(value) => update("notifyApprovals", value)}
            />
            <NotificationRow
              title="Publishing failures"
              description="Tell me when a scheduled post fails to publish."
              checked={form.notifyFailures}
              onChange={(value) => update("notifyFailures", value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-5">
          <p className="text-xs leading-relaxed text-red-600">
            {message ?? ""}
          </p>
          <Button
            type="submit"
            loading={saving}
            className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Save className="h-4 w-4" />
            Save preferences
          </Button>
        </div>
      </form>
    </section>
  );
}

function NotificationRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-4">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-950/45">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2",
          checked ? "bg-brand-600" : "bg-cream-300",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform",
            checked && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}
