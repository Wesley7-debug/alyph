# Alyph backend

The API and background workers live here. Start with the [backend code tour](../docs/backend-code-tour.md) before changing a feature; it explains startup, request handling, Autopilot, integrations, and the recommended reading order.

## Useful commands

Run these from the repository root unless noted otherwise:

```bash
npm run dev:server
npm run typecheck -w @alyph/server
npm run build -w @alyph/server
npm run test:agent-autonomy -w @alyph/server
```

The server reads configuration from `server/.env`. Do not commit that file or copy secrets into logs or documentation. `server/.env.example` describes the available settings.

## Backend map

| Path | Purpose |
| --- | --- |
| `src/index.ts`, `src/app.ts` | Process startup, Express middleware, worker lifecycle, and shutdown |
| `src/routes/`, `src/features/` | HTTP endpoints and product logic |
| `src/agent/`, `src/workers/` | Durable agent task loop and recurring publishing/listening loops |
| `src/integrations/` | AI providers and social platform adapters |
| `src/infrastructure/`, `src/middleware/` | Prisma, logging, monitoring, security, request handling, and shared errors |
| `prisma/` | Prisma schema fragments and ordered database migrations |
| `scripts/` | Local provider checks and focused verification scripts |

