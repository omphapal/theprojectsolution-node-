/**
 * Server configuration, read once from the environment (Hostinger: Website dashboard → Environment variables).
 *
 * The variable names are the ones the Spring Boot API used (backend/.env.example), so an existing configuration
 * carries over unchanged. Nothing here is ever sent to the browser: this module is imported only by server code
 * (the /backend route handler, the in-process API bridge and the CLI scripts).
 */

function str(name: string, fallback = ""): string {
  const v = process.env[name];
  return v === undefined ? fallback : v.trim();
}

function int(name: string, fallback: number): number {
  const raw = str(name);
  if (raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a whole number.`);
  return n;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = str(name).toLowerCase();
  if (raw === "") return fallback;
  return raw === "true" || raw === "1" || raw === "yes";
}

/** Spring-style durations: 30m, 12h, 45s, 7d, or plain seconds. */
export function durationMs(raw: string, fallbackMs: number): number {
  const s = raw.trim();
  if (s === "") return fallbackMs;
  const m = /^(\d+)\s*(ms|s|m|h|d)?$/i.exec(s);
  if (!m) throw new Error(`Invalid duration "${raw}" (use e.g. 30m, 12h).`);
  const n = Number(m[1]);
  switch ((m[2] ?? "s").toLowerCase()) {
    case "ms": return n;
    case "s": return n * 1000;
    case "m": return n * 60_000;
    case "h": return n * 3_600_000;
    default: return n * 86_400_000;
  }
}

function load() {
  const production = process.env.NODE_ENV === "production";
  const frontendUrl = str("FRONTEND_URL", str("NEXT_PUBLIC_SITE_URL", "http://localhost:3000")).replace(/\/+$/, "");
  return {
    production,
    frontendUrl,
    /** Extra origins allowed to send state-changing requests (comma-separated), besides FRONTEND_URL and its www/apex twin. */
    allowedOrigins: str("ALLOWED_ORIGINS").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean),
    db: {
      host: str("DB_HOST", "127.0.0.1"),
      port: int("DB_PORT", 3306),
      name: str("DB_NAME", "TheProjectSolution"),
      user: str("DB_USERNAME", "project_solution"),
      password: str("DB_PASSWORD"),
      poolMax: int("DB_POOL_MAX", 5),
      /** Schema changes may use a separate DDL-capable account (as Flyway did). */
      migrateUser: str("FLYWAY_USERNAME") || str("DB_MIGRATE_USERNAME") || str("DB_USERNAME", "project_solution"),
      migratePassword: str("FLYWAY_PASSWORD") || str("DB_MIGRATE_PASSWORD") || str("DB_PASSWORD"),
      /** Apply pending migrations on the first request of a process. Off unless asked for. */
      autoMigrate: bool("DB_AUTO_MIGRATE", false),
      ssl: bool("DB_SSL", false),
    },
    session: {
      secureCookie: bool("SESSION_COOKIE_SECURE", production),
      idleMs: durationMs(str("SESSION_TIMEOUT"), 30 * 60_000),
      maxAgeMs: durationMs(str("ADMIN_SESSION_MAX_AGE"), 12 * 3_600_000),
    },
    admin: {
      username: str("ADMIN_USERNAME"),
      password: process.env.ADMIN_PASSWORD ?? "",
      displayName: str("ADMIN_DISPLAY_NAME", "Project Solution Administrator"),
      ownerEmail: str("ADMIN_OWNER_EMAIL").toLowerCase(),
      developerEmail: str("ADMIN_DEVELOPER_EMAIL").toLowerCase(),
      developerEnabled: bool("ADMIN_DEVELOPER_ENABLED", false),
      passwordLogin: bool("ADMIN_PASSWORD_LOGIN", true),
    },
    google: {
      clientId: str("GOOGLE_CLIENT_ID"),
      clientSecret: str("GOOGLE_CLIENT_SECRET"),
      redirectUri: str("GOOGLE_REDIRECT_URI") || `${frontendUrl}/backend/auth/google/callback`,
      authorizationUri: str("GOOGLE_AUTHORIZATION_URI", "https://accounts.google.com/o/oauth2/v2/auth"),
      tokenUri: str("GOOGLE_TOKEN_URI", "https://oauth2.googleapis.com/token"),
      jwksUri: str("GOOGLE_JWKS_URI", "https://www.googleapis.com/oauth2/v3/certs"),
      issuers: ["https://accounts.google.com", "accounts.google.com"],
    },
    analytics: {
      salt: process.env.ANALYTICS_SALT ?? "",
      retentionDays: int("ANALYTICS_RETENTION_DAYS", 395),
      timezoneOffset: str("ANALYTICS_TZ_OFFSET", "+05:30"),
    },
    leads: { retentionDays: int("LEAD_RETENTION_DAYS", 730) },
    notify: { webhookUrl: str("ENQUIRY_WEBHOOK_URL") },
    github: {
      apiBase: str("GITHUB_API_BASE", "https://api.github.com").replace(/\/+$/, ""),
      token: str("GITHUB_TOKEN"),
      timeoutMs: Math.max(1000, int("GITHUB_TIMEOUT_MS", 6000)),
    },
    storage: {
      /** Private uploads and the media library. Must be OUTSIDE the deployed build folder on Hostinger. */
      location: str("STORAGE_LOCATION", "./storage"),
    },
    uploads: {
      maxFiles: Math.max(0, int("UPLOAD_MAX_FILES", 8)),
      maxFileMb: Math.max(1, int("UPLOAD_MAX_FILE_MB", 10)),
      maxRequestMb: Math.max(1, int("UPLOAD_MAX_REQUEST_MB", 90)),
    },
    media: { maxFileMb: Math.max(1, int("MEDIA_MAX_FILE_MB", 8)) },
    rateLimit: {
      enabled: bool("RATE_LIMIT_ENABLED", true),
      overrides: str("RATE_LIMIT_OVERRIDES"),
      trustedProxies: str("TRUSTED_PROXIES", "127.0.0.1,::1"),
    },
    turnstile: { secret: str("TURNSTILE_SECRET_KEY") },
    ops: {
      backupStatusFile: str("BACKUP_STATUS_FILE"),
      backupMaxAgeHours: int("BACKUP_MAX_AGE_HOURS", 26),
      alertRefusedPerHour: int("ALERT_REFUSED_PER_HOUR", 100),
      alertDeniedSignInsPerHour: int("ALERT_DENIED_SIGN_INS_PER_HOUR", 10),
    },
    /** Shared secret for scheduled jobs called by Hostinger cron (X-Cron-Key header). Empty = cron endpoint disabled. */
    cronSecret: process.env.CRON_SECRET ?? "",
  };
}

export type Config = ReturnType<typeof load>;

const KEY = Symbol.for("tps.backend.config");
type G = typeof globalThis & { [KEY]?: Config };

/** The configuration of this process (cached). */
export function config(): Config {
  const g = globalThis as G;
  return (g[KEY] ??= load());
}

/** Tests: re-read the environment. */
export function reloadConfig(): Config {
  const g = globalThis as G;
  g[KEY] = load();
  return g[KEY]!;
}
