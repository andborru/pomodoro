import 'dotenv/config';
import { z } from 'zod';

/**
 * Miljøkonfigurasjon parses med zod – appen starter ikke med ugyldige verdier.
 * Alle verdier kan overstyres (testene bygger appen med egne verdier).
 */

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default('postgres://focusly:focusly@localhost:5432/focusly'),
  /**
   * Direkte (unpooled) tilkobling til samme database. Neon-skillen: migrering
   * skal ALDRI gå via PgBouncer (transaction mode bryter sesjonsbaserte
   * operasjoner) – app-trafikk kan derimot bruke den poolede DATABASE_URL.
   * Uten denne brukes DATABASE_URL til begge deler (f.eks. lokal docker-postgres).
   */
  DATABASE_URL_UNPOOLED: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default('127.0.0.1'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_ORIGINS: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((value) => (value == null || value === '' ? undefined : value === 'true')),
  RESEND_API_KEY: z.string().optional().default(''),
  /** Brevo (gratisplan: kan levere til alle mottakere fra verifisert avsender). */
  BREVO_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('Focusly <onboarding@resend.dev>'),
  REQUEST_CODE_MAX: z.coerce.number().int().min(1).default(5),
  REQUEST_CODE_WINDOW_MIN: z.coerce.number().int().min(1).default(10),
  VERIFY_CODE_MAX: z.coerce.number().int().min(1).default(20),
  VERIFY_CODE_WINDOW_MIN: z.coerce.number().int().min(1).default(15),
  CODES_PER_EMAIL: z.coerce.number().int().min(1).default(3),
  /** Prod/Docker: mappe med bygget frontend som serveren serverer statisk. */
  STATIC_DIR: z.string().default(''),
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
  RUN_MIGRATIONS: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),
});

export interface AppConfig {
  databaseUrl: string;
  port: number;
  host: string;
  isProduction: boolean;
  frontendOrigins: string[];
  cookieSecure: boolean;
  resendApiKey: string;
  brevoApiKey: string;
  emailFrom: string;
  requestCodeMax: number;
  requestCodeWindowMin: number;
  verifyCodeMax: number;
  verifyCodeWindowMin: number;
  codesPerEmail: number;
  trustProxy: boolean;
  runMigrations: boolean;
  /** Prod/Docker: mappen med bygget frontend som serveres statisk. */
  staticDistDir?: string;
  /** Direkte tilkobling for migrering (Neon: utenfor PgBouncer). Utsettes til DATABASE_URL. */
  migrationDatabaseUrl?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const isProduction = parsed.NODE_ENV === 'production';
  return {
    databaseUrl: parsed.DATABASE_URL,
    port: parsed.PORT,
    host: parsed.HOST,
    isProduction,
    frontendOrigins: parsed.FRONTEND_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    cookieSecure: parsed.COOKIE_SECURE ?? isProduction,
    resendApiKey: parsed.RESEND_API_KEY,
    brevoApiKey: parsed.BREVO_API_KEY,
    emailFrom: parsed.EMAIL_FROM,
    requestCodeMax: parsed.REQUEST_CODE_MAX,
    requestCodeWindowMin: parsed.REQUEST_CODE_WINDOW_MIN,
    verifyCodeMax: parsed.VERIFY_CODE_MAX,
    verifyCodeWindowMin: parsed.VERIFY_CODE_WINDOW_MIN,
    codesPerEmail: parsed.CODES_PER_EMAIL,
    trustProxy: parsed.TRUST_PROXY,
    runMigrations: parsed.RUN_MIGRATIONS,
    staticDistDir: parsed.STATIC_DIR,
    migrationDatabaseUrl: parsed.DATABASE_URL_UNPOOLED ?? parsed.DATABASE_URL,
  };
}
