# X API budget guide

X is the only connected platform with a metered read API. Since X moved to
pay-per-use credits, every search result and every expanded author can cost
money. Alyph therefore treats X as **Pro-only** and runs it on a deliberately
slower schedule than Bluesky.

Official rates used here (X API pricing, December 2026):

| Operation | Rate |
| --- | --- |
| Post read (search, lookup) | $0.005 per post |
| User read (author expansion, profile) | $0.010 per user |
| Owned read (your own posts/mentions) | $0.001 per post |
| Create post | $0.015 per request |
| Create post containing a URL | $0.200 per request |

Purchased credits do not expire. One-time promotional credits do expire three
months after they are granted.

## What $5 buys

A keyword search asks X for up to 10 posts and expands their authors. Worst
case that is 10 post reads plus 10 user reads:

```
10 × $0.005 + 10 × $0.010 = $0.15 per keyword search
```

A full X observation (5 mentions, their authors, 5 own-post metrics and one
account metric) is approximately:

```
5 × $0.001 + 5 × $0.010 + 5 × $0.005 + 1 × $0.010 = $0.095
```

## Default: a small $5/month pilot

The defaults in `server/.env.example` target one brand at about **$4/month**:

| Setting | Default | Meaning |
| --- | --- | --- |
| `X_LISTENING_INTERVAL_MINUTES` | `2880` | One keyword search every 48 hours |
| `X_LISTENING_MAX_KEYWORDS` | `1` | One keyword per sweep |
| `X_LISTENING_MAX_RESULTS` | `10` | X's minimum search page; 10 posts |
| `X_OBSERVE_INTERVAL_MINUTES` | `2880` | Mentions and metrics every 48 hours |
| `X_OBSERVE_MAX_MENTIONS` | `5` | Five mentions per observation |
| `X_OBSERVE_MAX_POSTS` | `5` | Five own posts for metrics |
| `X_METRICS_MAX_POSTS` | `5` | Analytics reads five posts |

Estimated monthly read cost: **about $3.65**. Two normal posts per week add
about $0.12. One post with a URL per week adds $0.80. That stays under $5 unless
the account posts many URL-bearing posts.

## Stretch: $5 total for six months

If the budget is **$5 total**, not $5/month, use a two-week cadence:

```dotenv
X_LISTENING_INTERVAL_MINUTES="20160"
X_OBSERVE_INTERVAL_MINUTES="20160"
```

At 13 fortnights, the estimated read cost is about **$3.10** for six months.
Up to one normal post per week adds about **$0.39**. Avoid URL-bearing posts:
each one costs $0.20, so 26 of them would consume the whole budget by itself.

## What does not fit in $5

- More than one keyword every 48 hours.
- Daily X listening with author expansion.
- Reading hundreds of posts per keyword.
- Posting links frequently.
- X analytics refreshed on every page load.

If X later needs a daily cadence, the next saving is to stop expanding authors
for keyword search and show the post link instead. That roughly halves the
search cost, but the mention cards lose the author handle and avatar.

## Operational notes

- Non-Pro users cannot connect, listen, observe, publish or reply on X.
- Complimentary Pro access comes from `FREE_ACCESS_EMAILS` and
  `FREE_ACCESS_PLAN` in the server environment.
- X has its own listening cursor (`ListeningKeyword.lastXSyncedAt`) so a fast
  Bluesky sync cannot hide older X posts.
- X observation timestamps are stored in `AgentPolicy.metrics` so the normal
  agent loop does not trigger paid X reads between X observation windows.
