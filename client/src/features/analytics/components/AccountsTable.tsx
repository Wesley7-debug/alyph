import type { AnalyticsAccountBreakdown } from "@alyph/shared";
import {
  formatNumber,
  formatRate,
  platformLabel,
  relativeTime,
} from "../analytics-ui";

function AccountAccess({ account }: { account: AnalyticsAccountBreakdown }) {
  if (!account.connected) {
    return (
      <span className="rounded-full border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700">
        Disconnected
      </span>
    );
  }

  if (account.canReadPostMetrics) {
    return (
      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
        Analytics on
      </span>
    );
  }

  return (
    <span
      className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800"
      title={account.reason ?? undefined}
    >
      Analytics off
    </span>
  );
}

interface AccountsTableProps {
  accounts: AnalyticsAccountBreakdown[];
  lastSyncedAt: string | null;
}

export function AccountsTable({
  accounts,
  lastSyncedAt,
}: AccountsTableProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.03em]">
            Accounts
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
            Follower counts and post performance by connected account.
          </p>
        </div>
        <p className="text-[10px] text-ink-950/35">
          Last synced {relativeTime(lastSyncedAt)}
        </p>
      </div>

      <div className="mt-4 overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-cream-200 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/35">
              <th className="pb-2 pr-4 font-semibold">Account</th>
              <th className="px-3 pb-2 text-right font-semibold">Followers</th>
              <th className="px-3 pb-2 text-right font-semibold">Posts</th>
              <th className="px-3 pb-2 text-right font-semibold">Impressions</th>
              <th className="px-3 pb-2 text-right font-semibold">Engagements</th>
              <th className="px-3 pb-2 text-right font-semibold">Rate</th>
              <th className="pb-2 pl-3 font-semibold">Access</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr
                key={`${account.socialAccountId ?? "unlinked"}:${account.platform}:${account.handle}`}
                className="border-b border-cream-100 last:border-0"
              >
                <td className="py-3 pr-4">
                  <p className="font-medium text-ink-950">@{account.handle}</p>
                  <p className="mt-0.5 text-[11px] text-ink-950/40">
                    {platformLabel(account.platform)}
                  </p>
                </td>
                <td className="px-3 py-3 text-right text-xs font-semibold text-ink-950">
                  {formatNumber(account.followers)}
                </td>
                <td className="px-3 py-3 text-right text-xs text-ink-950/60">
                  {formatNumber(account.postsPublished)}
                </td>
                <td className="px-3 py-3 text-right text-xs font-semibold text-ink-950">
                  {formatNumber(account.impressions)}
                </td>
                <td className="px-3 py-3 text-right text-xs font-semibold text-ink-950">
                  {formatNumber(account.engagements)}
                </td>
                <td className="px-3 py-3 text-right text-xs font-semibold text-ink-950">
                  {formatRate(account.engagementRate)}
                </td>
                <td className="py-3 pl-3">
                  <AccountAccess account={account} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
