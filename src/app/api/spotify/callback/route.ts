import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  COOKIE_ACCESS,
  COOKIE_REFRESH,
  COOKIE_STATE,
  getCookieOptions,
  getSpotifyServerConfig,
  resolveSpotifyRedirectUri,
} from "@/lib/spotifyServer";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const err = url.searchParams.get("error");

  if (err || !code || !state) {
    return NextResponse.redirect(`${url.origin}/?spotify=denied`);
  }

  const store = await cookies();
  const savedState = store.get(COOKIE_STATE)?.value;
  if (!savedState || savedState !== state) {
    return NextResponse.redirect(`${url.origin}/?spotify=state_error`);
  }

  const cfg = getSpotifyServerConfig();
  if (!cfg.configured) {
    return NextResponse.redirect(`${url.origin}/?spotify=unconfigured`);
  }

  const redirectUri = resolveSpotifyRedirectUri(url.origin);
  const basicAuth = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString(
    "base64"
  );

  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basicAuth}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }).toString(),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${url.origin}/?spotify=token_error`);
  }

  const data = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!data.access_token) {
    return NextResponse.redirect(`${url.origin}/?spotify=token_error`);
  }

  const res = NextResponse.redirect(`${url.origin}/?spotify=connected`);
  res.cookies.delete(COOKIE_STATE);
  res.cookies.set(
    COOKIE_ACCESS,
    data.access_token,
    getCookieOptions(data.expires_in ?? 3600)
  );
  if (data.refresh_token) {
    res.cookies.set(
      COOKIE_REFRESH,
      data.refresh_token,
      getCookieOptions(60 * 60 * 24 * 30)
    );
  }
  return res;
}
