export interface PrismaErrorInfo {
  code: string;
  meta?: Record<string, unknown>;
  clientVersion?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function getPrismaErrorInfo(error: unknown): PrismaErrorInfo | null {
  if (!isRecord(error)) return null;

  const code = error.code;
  if (typeof code !== "string" || !code.startsWith("P")) return null;

  const meta = isRecord(error.meta) ? error.meta : undefined;
  const clientVersion =
    typeof error.clientVersion === "string" ? error.clientVersion : undefined;

  return { code, meta, clientVersion };
}

export function isUniqueConstraintError(error: unknown): boolean {
  return getPrismaErrorInfo(error)?.code === "P2002";
}

export function isMissingTableError(error: unknown): boolean {
  return getPrismaErrorInfo(error)?.code === "P2021";
}

export function isMissingColumnError(error: unknown): boolean {
  return getPrismaErrorInfo(error)?.code === "P2022";
}

export function isDatabaseConnectionError(error: unknown): boolean {
  const code = getPrismaErrorInfo(error)?.code;
  return code === "P1001" || code === "P1002" || code === "P1008";
}

export function prismaErrorHint(error: unknown): string | undefined {
  const info = getPrismaErrorInfo(error);

  if (!info) return undefined;

  if (info.code === "P2021" || info.code === "P2022") {
    return "The database schema is out of date. Run `npm run db:deploy`.";
  }

  if (isDatabaseConnectionError(error)) {
    return "Check DATABASE_URL and make sure the Neon database is reachable.";
  }

  return undefined;
}
