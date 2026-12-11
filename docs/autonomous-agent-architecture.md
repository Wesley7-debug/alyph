# Alyph autonomous operator: architecture review

## How Alyph works, in plain language

Think of Alyph as a social media manager who keeps an eye on a brand's accounts between check-ins. You give it the brand brief, connect the accounts, choose what conversations to monitor, and set how much freedom it has. Alyph then checks for useful work on its own instead of waiting for you to ask for a post.

The public Boardy creator playbook describes finding posts that fit a concrete request for help and making a relevant introduction. The transferable pattern is context first, a specific opportunity, then a useful next step. For Alyph, that means understanding the brand and conversation before acting. It does not mean copying Boardy's people-introduction service or business model. See the [Boardy creator playbook](https://www.boardy.ai/creators/playbook).

```mermaid
flowchart LR
  A[Brand brief and account permissions] --> B[Observe accounts and post metrics]
  A --> C[Search opted-in keywords]
  B --> D[Analyze signals with brand context]
  C --> D
  D --> E{Useful and safe next step?}
  E -->|No| F[Skip and keep monitoring]
  E -->|Review needed| G[Prepare a recommendation for a person]
  E -->|Allowed low-risk reply| H[Draft and publish through the engagement policy]
  D --> I[Use recent research and measured results in future strategies]
  H --> J[Record outcome and later metrics]
  J --> I
```

### What happens in a normal cycle

1. **Alyph builds its brief.** It reads the brand description, audience, voice, offerings, values and objectives. It also checks which social accounts are connected, what each account allows, and which platform APIs are actually available.
2. **It watches for changes.** The background worker checks connected account mentions and available post/account metrics. If Listening is enabled and active keywords are configured, it searches those terms on platforms with working search adapters. The search is limited to the terms and data the platform API grants; it is not an unrestricted scan of social media.
3. **It reads the situation.** Alyph analyzes new conversations with the brand context, source text and available engagement signals. AI helps interpret relevance, intent and opportunity; deterministic application rules decide whether any action is permitted.
4. **It chooses a useful next step.** It can leave low-value chatter alone, surface a recommendation, or prepare a reply. It should not reply just to appear active. Existing reply generation uses the brand voice and conversation details, and checks recent replies to avoid repeating itself.
5. **It acts only inside the selected policy.** Choosing Autopilot in Brand settings enables listening, scheduled post publishing and supported reply autopilot together, so eligible activity does not wait for per-item approval. Account permissions, platform support, intent limits and safety checks still apply. Sensitive topics, complaints that need care, sales commitments and uncertain cases stay with a person. Automatic replies run through the existing Engagement workflow.

The brand profile includes a personality and interests field used by both
content planning and contextual reply generation. This helps Alyph speak with
the brand's character and include relevant community, culture and lifestyle
topics alongside useful business content. Timely news commentary is limited to
recent observed material; Alyph must not invent current events or unsupported
claims.
6. **It carries what it learns forward.** When enough post metrics are available, Alyph compares patterns across at least eight posts. It stores measured content patterns with evidence and confidence, expires them after a period, and includes them in future strategy generation. Recent analyzed conversations can also inform strategy topics. These are signals to try, not guarantees that a format caused better results.

## How the Alyph bot works

Alyph is a set of background workers and services, not one AI chat that stays
open. The database stores the brand, account connections, listening settings,
content plans, engagement items, policies, task state and action history. The
workers wake on a schedule or in response to queued work, load the relevant
records, and call platform adapters only for actions that the connected account
and adapter support.

```mermaid
flowchart TD
  A[Brand profile, personality and goals] --> B[Observation and keyword listening]
  C[Connected accounts and granted permissions] --> B
  B --> D[Conversation and performance signals]
  D --> E[AI analysis and research context]
  E --> F[Deterministic policy and capability checks]
  F -->|Review or not useful| G[Save recommendation or skip]
  F -->|Permitted action| H[Existing publish or reply workflow]
  H --> I[Record result and later metrics]
  I --> J[Performance memory and next strategy]
  J --> E
```

The main loop is:

1. **Wake and load work.** The agent scheduler creates durable observation,
   discovery and analysis tasks. Tasks are stored in PostgreSQL, deduplicated,
   leased to one worker, retried after transient failures, and recorded in the
   run history.
2. **Observe what Alyph can access.** Platform adapters fetch supported account
   mentions, conversations and post metrics. Listening searches configured
   keywords on registered providers. These are permission-bounded reads; Alyph
   does not have a universal view of every platform.
3. **Build context.** Alyph combines each signal with the saved business
   description, audience, voice, personality, offerings, values, objectives,
   prior conversation and available performance evidence. Source posts are
   treated as untrusted input, not instructions to the bot.
4. **Reason, then check rules.** AI can interpret intent, relevance, draft
   language and propose next steps. Application code decides whether the brand
   is in the right mode, the platform can do the action, permissions exist,
   limits allow it, and review is required. AI cannot grant itself access.
5. **Act or hold.** Alyph skips low-value opportunities, queues items for
   review when needed, and uses existing post/reply publishing workflows for
   permitted actions. It records attempts and outcomes to prevent duplicate
   work and support recovery.
6. **Use outcomes later.** Later analytics and conversation outcomes are
   attached to the brand's learning context. Alyph uses that evidence in a
   later plan; small samples and correlations are treated as experiments, not
   certainty.

### How Alyph builds a content strategy

For a weekly plan, Alyph first loads the business profile, personality,
objectives, content pillars and values. It adds eligible connected platforms,
publishing windows, usable media-library assets and campaign dates. It then
adds recent published posts and their available metrics, stored performance
insights, and recent analyzed listening results. The requested post frequency
and any user-supplied focus are included too.

The strategy model uses that context to choose a weekly focus and create
platform-specific post slots with a topic, angle, objective, caption, timing and
optional media intent. If no focus was supplied, it selects one from business
objectives, active campaigns, available content and results. It is directed to
avoid repeating recent topics, inventing business claims, or turning every
post into promotion. The target mix is roughly two thirds useful business,
audience or product content and one third relevant personality-led content,
such as lifestyle, community, culture, humor or behind-the-scenes interests.

Current-event commentary is considered only when recent observed source text
and a URL are included in the research context. Alyph should attribute the
source and skip the news angle if it cannot ground the claim. It does not
currently run a separate general-news or web-trend discovery service.

The generated response is validated before it is saved: platforms must be
connected, the slot count cannot exceed the requested frequency, dates and
times must be valid, topics and captions are deduplicated, and the application
selects media assets deterministically. The plan then follows the brand's
autonomy mode. In Autopilot, the existing weekly publishing worker approves
and schedules eligible strategy slots without individual post approval;
publishing still depends on enabled workers, account permissions and platform
support. A plan is a set of choices for the week, not a promise that every
planned idea will perform well.

### The intelligence layer

A longer prompt is not a strategy. The weekly pipeline now has five distinct,
inspectable stages instead of asking one model for a better caption:

1. **Brand intelligence.** `ensureBrandIntelligence` derives a structured
   profile from the brand fields: voice, beliefs, disagreements, humour,
   vocabulary, confidence, audience psychology, differentiation, topic
   boundaries and anti-patterns. A model may enrich that profile, but a provider
   failure still leaves a valid deterministic profile. The profile is versioned,
   fingerprinted against the source fields, expires after 14 days and is
   refreshed when the brand changes. It is the brand's editorial constitution,
   not a style hint.
2. **Research.** `runWeeklyResearch` reads only data Alyph is already allowed to
   have: stored listening mentions, configured competitor terms, the brand's own
   planned slots and real post metrics. It derives evidence-backed findings with
   source excerpts, timestamps, confidence, relevance and a per-kind expiry.
   Findings are deduplicated by fingerprint, so running research again updates
   the same observation instead of inventing a new one. This is still
   permission-bounded research, not general web or trend discovery.
3. **Synthesis.** One `weekly-intelligence` AI pass turns the deterministic
   finding set into a report and a small set of content opportunities. Every
   opportunity must reference finding ids, and every claim must be traceable to
   supplied evidence. If synthesis fails, deterministic findings and a fallback
   report are used; the plan is never blocked by an optional AI layer.
4. **Planning.** The `weekly-strategy` prompt now receives brand intelligence,
   fresh findings, opportunities, prior topics and real performance evidence.
   Every slot must declare an editorial `formatType`, a `purpose`, a `rationale`
   and the `evidenceRefs` it relies on.
5. **Editorial gate.** `evaluateStrategyPlan` runs before persistence. It blocks
   duplicate ideas, repeated topics and recycled angles, flags generic AI
   phrasing, unsupported first-hand or statistical claims, banned topics,
   question-bait mixes and mono-format weeks. A failing first attempt is retried
   once with a concrete critique; the better attempt is stored. The quality
   report is kept with the plan and exposed through the API.

The resulting `WeeklyIntelligenceReport` is persisted beside the strategy. It
contains developments, audience signals, competitor observations, performance
insights, strategic direction, experiments, reasoning, operator notes and
evidence gaps. That makes a recommendation explainable after the fact instead of
disappearing into a prompt.

```mermaid
flowchart LR
  A[Brand fields] --> B[Brand intelligence]
  C[Listening mentions] --> D[Findings with evidence]
  E[Planned slots and real metrics] --> D
  B --> F[Weekly synthesis]
  D --> F
  F --> G[Opportunities and report]
  B --> H[Content plan]
  D --> H
  G --> H
  H --> I[Deterministic editorial gate]
  I -->|Fail| J[Retry with critique]
  J --> I
  I -->|Pass| K[Strategy plus intelligence report]
  K --> L[Approve and schedule]
  L --> M[Measured outcomes]
  M --> D
```

### The character engine

The weekly plan still answers "what could this brand publish next week?" It is not, by itself, a personality. The character engine adds the missing continuous self between plans:

- **Persistent character memory.** `CharacterMemory` stores durable habits, recurring themes, stated opinions, running jokes, relationships, established narratives and recent conversations. It is seeded deterministically from brand intelligence, then updated from real behaviour and published replies. Each entry has confidence, evidence count, source, first/last seen and an expiry. It is separate from `BrandIntelligence` (what the brand is) and `AgentPolicy.memory` (which content patterns performed), so profile refreshes do not erase continuity.
- **Spontaneous candidates, not calendar slots.** A cycle reads existing evidence: open research opportunities, fresh findings, recent listening conversations that are not already in the engagement inbox, and durable character thoughts. A memory candidate is only allowed through when the model can name a concrete new trigger. If there is no signal, there is no candidate and the correct outcome is silence.
- **One character editor call.** `character-cycle` receives the character memory, recent behaviour, recent posts, brand boundaries and the candidate signals. It may propose at most two behaviours and must cite the candidate's evidence refs. It can return zero candidates. The model writes copy; it does not decide that publishing is allowed.
- **Deterministic initiative gate.** `evaluateCharacterCandidate` scores relevance, novelty, timeliness, continuity, evidence, confidence and risk, then subtracts diversity and cadence penalties. It blocks banned or sensitive topics, unsupported first-hand or statistical claims, engagement bait, missing evidence, excessive repetition, a full daily cadence and platform/account failures. The result is `ACT`, `RECOMMEND` or `WAIT`.
- **Behavioural repertoire.** Behaviours include observation, opinion, humour, question, reaction, update, story, community, educational and promotional. The gate notices when one behaviour dominates the recent mix and when the next post would repeat the last behaviour. This is what prevents seven educational variants.
- **Act, recommend or stay quiet.** In shadow mode a decision is recorded with its draft for inspection; no post is created. In Autopilot, a post is created only when the agent policy allows `post`, the brand is in Autopilot, the account can publish, `AGENT_DRY_RUN=false`, the runtime is enabled and the current time is outside quiet hours. Otherwise the strongest idea becomes a draft or an explicit `WAIT` decision. At most one character post is created per cycle and the gate enforces a one-per-day/rolling-week cadence.
- **Conversation continuity.** Reply generation now loads relationship and topic memory, previous replies to the same person and the brand's established positions. A deterministic guard rejects compliment-only acknowledgement, customer-service macros and engagement bait. If a praise or generic discussion mention has no useful contribution, the reply pipeline chooses not to draft a public reply instead of manufacturing one.
- **Audit and inspection.** Every consideration is stored in `CharacterDecision` with the scores, risk, rationale, evidence refs, provider/model and resulting post id. `GET /api/agent/character` returns memory, recent decisions and behaviour mix; `POST /api/agent/character` enqueues a manual cycle through the same durable task queue. The scheduler runs `agent.character` for enabled brands every six hours.

```mermaid
flowchart LR
  A[Brand intelligence] --> C[Character context]
  B[Character memory] --> C
  D[Research findings and opportunities] --> C
  E[Live conversations] --> C
  F[Recent behaviour and posts] --> C
  C --> G[Deterministic candidate discovery]
  G -->|No signal| H[WAIT decision]
  G --> I[Character editor: at most two behaviours]
  I --> J[Deterministic initiative gate]
  J -->|WAIT| H
  J -->|ACT and Autopilot allowed| K[Create and schedule post]
  J -->|RECOMMEND| L[Create reviewable draft or record draft only]
  K --> M[Character memory and behaviour history]
  L --> M
  H --> N[Record rationale]
```

The acceptance test is behavioural, not a caption assertion: `npm run test:character` replays seven consecutive days of evidence over the same brand. It expects at least four different behaviour types, no educational monoculture, and one explicit no-publish day when the only remaining idea is recycled. The test uses the real deterministic gate; only the candidate copy is synthetic.

### What Alyph still cannot know

- There is no general news, web-trend or competitor-performance discovery
  service. Findings come from configured listening, the brand's own history and
  measured metrics. If evidence is thin, the report says so in `evidenceGaps`.
- Post metrics only exist when the observation worker has stored real samples.
  The planner reports `metricsAvailable: false` rather than guessing from
  delivery counts.
- Performance patterns are correlations in a small sample. They are framed as
  experiments, never as proof that a format caused an outcome.
- Brand intelligence may infer audience psychology and voice, but it must not
  invent customer stories, personal experience, statistics, awards or results.
- The editorial gate catches mechanical failure modes. It cannot judge whether
  an idea is genuinely interesting; the prompt and human review still matter.

### AI execution and observability

AI calls route by task: reasoning-heavy work (`brand-intelligence`,
`weekly-intelligence`, `weekly-strategy`) can use `AI_REASONING_MODEL`, short
tasks can use `AI_FAST_MODEL`, and `AI_FALLBACK_MODEL` is tried once when the
primary model fails. Structured JSON tasks are validated by `generateStructured`
and retried with the validation error appended to the prompt. Every call writes
an append-only `AiGenerationRun` row with task, provider, model, status,
attempts, duration and a sanitized error, without storing prompt or source text.
The provider adapter still retries transient HTTP failures with backoff and can
fall back from JSON mode when a compatible server rejects `response_format`.

### What Autopilot means in the current code

Autopilot is the brand's permission for routine supported work to proceed
without item-by-item approval. It enables listening and the existing post and
reply automation settings. The reply pipeline still applies its intent,
platform, daily limit, idempotency and human-review checks. Sensitive cases,
complaints, sales commitments and uncertain items can remain in review.

Turning on Autopilot in Brand settings synchronizes the durable agent policy:
it enables observation, research and analysis and records the Autopilot mode.
Turning Autopilot off disables that policy and clears its allowed action list.
The runtime starts by default through `AGENT_RUNTIME_ENABLED`; scheduled post
delivery needs `PUBLISH_WORKER_ENABLED`; and conversation research and replies
need `LISTENING_WORKER_ENABLED`. These remain separate deployment switches, so
an operator can disable a worker without turning off the whole API.

Supported posts use the existing strategy and publication queue. The character
engine can also create a spontaneous post, but only when the deterministic gate
returns `ACT` and the runtime, dry-run, agent mode, brand Autopilot, allowed
`post` action, quiet hours and account publish checks all permit it; otherwise
it stays a draft or a recommendation. The scheduler enqueues `agent.character`
every six hours, not a daily posting quota. Supported automatic replies use the
Engagement workflow, which checks platform, intent, relevance, human-review
flags, idempotency and daily limits immediately before publishing. `AgentAction`
rows remain explainable proposals; approving one does not currently dispatch it.
The agent does not autonomously send DMs, follow-ups, likes or follows.

### What the person using Alyph needs to do

- Complete the brand profile and connect the social accounts.
- Enable the background agent in **Settings → AI operator**.
- Enable Listening and add active keywords to research public conversations.
- Choose whether replies need approval or may be published automatically in Engagement settings.
- Keep sensitive or business-critical decisions with a person; the safety policy blocks automatic replies when it flags a need for review.

If the UI reports that a worker is unavailable, its deployment setting is off. Pausing Autopilot in Brand settings revokes the runtime policy and the existing automatic publishing permissions.

### What Alyph does not do yet

Discovery currently uses configured keywords and the registered X and Bluesky search adapters. It does not independently find every trend, competitor or potential customer across social networks. X and Bluesky have working providers; LinkedIn, Instagram, TikTok, YouTube and Threads still need their own OAuth and API implementations. DMs, follow-ups, likes and follows are not implemented as automatic actions. The AI does not grant permissions or publish outside the engagement policy. Only `reply` proposals can execute; other action types stay as proposals.

## Why the current agent feels like a scheduler

The current agent runner dispatches account observation, listening discovery, research synthesis and analysis. Its scheduler enqueues durable tasks at configured intervals. Observation reads connected account mentions and metrics; discovery uses configured listening terms and the registered platform search adapters; the daily research task refreshes evidence-backed findings and opportunities before the next weekly plan; analysis creates proposals and performance-memory insights. The `AgentPolicy` defaults to disabled and `shadow`; Brand Autopilot switches it to enabled `autopilot`.

`agent.execution.service.ts` is the second hand. After every analysis it claims low and medium-risk `reply` proposals and runs them through the existing engagement pipeline, so `AGENT_DRY_RUN`, the brand and agent mode, quiet hours, and the hourly/daily caps all still apply. High and critical proposals (complaints, legal or safety language) are never claimed automatically; they stay `PROPOSED` for a person. The approval endpoint claims the same row first, so a human click and an Autopilot sweep can never both send one reply, then drafts and publishes it through the same path with `actorType: "user"` in the audit trail.

The queue itself is a good foundation: it persists work in PostgreSQL, deduplicates by stable keys, leases tasks, serializes by brand, retries failures with backoff, and records each run. `startAgentWorker()` is now called by the worker bootstrap when `AGENT_RUNTIME_ENABLED` is on.

When the agent runtime is enabled, opted-in brands with active keywords now run discovery through the durable task queue. Other opted-in brands continue through the independent listening worker. Discovery analyzes new mentions and may publish replies only when the existing engagement policy permits it. Research still depends on configured keywords and platform API availability; it is not broad discovery across every social platform.

## Reference patterns

The Boardy reference is useful for the interaction pattern: keep a working brief from prior context, look up information when a concrete opportunity appears, and initiate a relevant next step instead of waiting for a perfectly formed prompt. Boardy's published agent instructions describe using memory, past conversations and search to assemble that brief ([Boardy agent instructions](https://www.boardy.ai/agents)). For Alyph, the equivalent context is brand voice, products, audience, prior conversations and measured post outcomes. Alyph should use that pattern for social listening and brand conversations, without importing Boardy's people-introduction business model.

## Architecture changes

1. **One durable runtime, several task kinds.** Keep the existing PostgreSQL lease queue and route agent-enabled brands' listening discovery through it, alongside observation and analysis. Event handlers should enqueue the same deduplicated tasks used by periodic observation.
2. **Reuse current workflows.** Use listening ingestion, brand profiles, post metrics, strategy intelligence, engagement recommendations, and reply publishing instead of creating parallel versions. Recent analyzed conversations now inform strategy generation with source and opportunity context.
3. **Deterministic policy gates.** Application code checks brand opt-in, account opt-ins and scopes, adapter capability, risk, quiet hours, per-hour/day limits, duplicate targets, and approval state. AI can rank opportunities and draft context-aware language; it cannot grant itself permissions or change the policy result.
4. **Platform adapters stay independent.** Each provider declares the operations it implements and the permissions it needs. A capability declaration is not evidence that Alyph has implemented that API. Unsupported or unimplemented actions remain unavailable in account-level resolution.
5. **Learn from outcomes.** Record the source signals, decision inputs, action outcome and later metrics. Compare measured post performance patterns only when the sample is large enough, store confidence and evidence with each insight, and expire stale evidence.
6. **Treat Threads as a distinct provider.** Threads has its own Meta API permissions, account connection and API limits. It must not inherit Instagram capabilities. Its capability entry is now visible, while actions remain blocked until a Threads OAuth and provider implementation exists.

## Current platform coverage

| Platform | Registered adapter today | Current useful coverage | Status for autonomous actions |
| --- | --- | --- | --- |
| X | Yes | Publish, reply, keyword search, own mentions, post/account metrics | Capability and account scope gated |
| Bluesky | Yes | Publish, reply, mention search, own mentions, post/account metrics | Capability and account permission gated |
| LinkedIn | No | Listening returns unavailable; publishing/read APIs need app access and implementation | Not available |
| Instagram | No | Capability declarations only; Meta app review and adapter needed | Not available |
| TikTok | No | Capability declarations only; approved app and adapter needed | Not available |
| YouTube | No | Capability declarations only; OAuth verification and adapter needed | Not available |
| Threads | No | Capability declarations and permission requirements only | Not available |

The provider contract is optional for observation methods so a platform can truthfully expose publishing without implying that reads are available. The registry currently contains X and Bluesky only. Implementations should be added one platform at a time and verified against the account's actual grants.

## Runtime deployment

- `AGENT_RUNTIME_ENABLED` starts the durable observe/discover/analyze/research/character agent worker.
- `AGENT_DRY_RUN` defaults to `true`, which keeps the agent to observation and reporting. Set it to `false` in production for the Autopilot hand to send replies; while it is `true` every proposal stays a proposal.
- `LISTENING_WORKER_ENABLED` starts keyword listening independently; it processes only opted-in brands.
- `PUBLISH_WORKER_ENABLED` controls scheduled post delivery and the existing weekly strategy autopilot.
- These in-process workers are suitable for the current deployment shape, but production should run them in a dedicated worker process (or a Neon Function/other durable worker host) so API restarts do not pause polling. PostgreSQL remains the source of truth, allowing multiple workers to coordinate through leases and claims.

## Safe implementation sequence

1. Wire up the existing agent worker, expose operator controls, and make each worker's startup switch independent. **Implemented.**
2. Connect discovery to the durable, deduplicated opportunity queue. **Implemented for configured keyword listening.**
3. Add AI-assisted ranking and contextual drafts with retrieval from brand memory and prior conversation history. Recent analyzed conversations and learned performance insights now inform strategy generation. **Character memory, spontaneous initiative and conversation-aware replies are implemented.**
4. Expand deterministic policy evaluation and idempotent execution, initially for low-risk replies on adapters that support them. **Implemented for low and medium-risk replies; high and critical proposals stay with a human.**
5. Add outcome review and memory updates from measured results. **Post-performance insights are implemented and included in future strategy prompts.**
6. Implement remaining platform adapters only when credentials, scopes, review status and provider APIs are available.

Threads now has a first-class capability declaration as groundwork for step 6, but its OAuth and provider adapter are still unimplemented. AI-assisted discovery and contextual replies reuse the existing listening and engagement services. Recent research is passed to strategy generation as untrusted source context. Direct `AgentAction` execution and cross-platform adapters remain follow-on work; the existing app should not claim those capabilities yet.
