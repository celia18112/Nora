import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  COOKIE_STATE,
  getCookieOptions,
  getSpotifyServerConfig,
  resolveSpotifyRedirectUri,
} from "@/lib/spotifyServer";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const cfg = getSpotifyServerConfig();

  if (!cfg.configured) {
    return NextResponse.redirect(`${url.origin}/?spotify=unconfigured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = resolveSpotifyRedirectUri(url.origin);
  const scope = [
    "user-read-playback-state",
    "user-modify-playback-state",
    "user-read-currently-playing",
  ].join(" ");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: cfg.clientId,
    scope,
    redirect_uri: redirectUri,
    state,
  });

  const response = NextResponse.redirect(
    `https://accounts.spotify.com/authorize?${params.toString()}`
  );
  response.cookies.set(COOKIE_STATE, state, getCookieOptions(600));
  return response;
}
