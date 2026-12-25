import { createNeonAuth } from "@neon/auth/next/server";

// The public demo builds and runs without a configured auth provider.
export function auth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (
    process.env.DATA_MODE !== "postgres" ||
    !baseUrl?.startsWith("https://") ||
    !secret ||
    secret.length < 32
  )
    return null;
  return createNeonAuth({ baseUrl, cookies: { secret, sessionDataTtl: 60 } });
}
