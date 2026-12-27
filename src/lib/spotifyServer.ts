import { cookies } from "next/headers";

export const COOKIE_ACCESS = "hse_sp_access";
export const COOKIE_REFRESH = "hse_sp_refresh";
export const COOKIE_STATE = "hse_sp_state";

export interface SpotifyConfig {
  configured: boolean;
  clientId: string;
  clientSecret: string;
}

export function getSpotifyServerConfig(): SpotifyConfig {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim() || "";
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

export function resolveSpotifyRedirectUri(requestOrigin: string): string {
  const explicit = process.env.SPOTIFY_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${requestOrigin}/api/spotify/callback`;
}

export function getCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function getValidSpotifyAccessToken(): Promise<{
  token: string | null;
  refreshedToken?: string;
  expiresIn?: number;
}> {
  const cfg = getSpotifyServerConfig();
  if (!cfg.configured) return { token: null };

  const store = await cookies();
  const access = store.get(COOKIE_ACCESS)?.value;
  if (access) return { token: access };

  const refresh = store.get(COOKIE_REFRESH)?.value;
  if (!refresh) return { token: null };

  const basicAuth = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString(
    "base64"
  );
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
  });

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basicAuth}`,
    },
    body: body.toString(),
  });

  if (!res.ok) return { token: null };
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return { token: null };

  return {
    token: data.access_token,
    refreshedToken: data.access_token,
    expiresIn: data.expires_in ?? 3600,
  };
}
