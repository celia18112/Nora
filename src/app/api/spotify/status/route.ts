import { NextResponse } from "next/server";
import {
  COOKIE_ACCESS,
  getCookieOptions,
  getSpotifyServerConfig,
  getValidSpotifyAccessToken,
} from "@/lib/spotifyServer";
import type { SpotifyTrackState } from "@/lib/types";

export async function GET() {
  const cfg = getSpotifyServerConfig();
  if (!cfg.configured) {
    return NextResponse.json({
      configured: false,
      connected: false,
      mode: "preview",
      track: null,
    });
  }

  const { token, refreshedToken, expiresIn } =
    await getValidSpotifyAccessToken();
  if (!token) {
    return NextResponse.json({
      configured: true,
      connected: false,
      mode: "preview",
      track: null,
    });
  }

  try {
    const playerRes = await fetch("https://api.spotify.com/v1/me/player", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    let track: SpotifyTrackState | null = null;
    if (playerRes.status === 200) {
      const data = (await playerRes.json()) as {
        is_playing?: boolean;
        progress_ms?: number;
        item?: {
          name?: string;
          duration_ms?: number;
          artists?: Array<{ name?: string }>;
          album?: {
            name?: string;
            images?: Array<{ url?: string }>;
          };
        };
      };
      if (data.item?.name) {
        track = {
          title: data.item.name,
          artist:
            data.item.artists
              ?.map((a) => a.name)
              .filter(Boolean)
              .join(", ") || "Artiste",
          album: data.item.album?.name || "Spotify",
          isPlaying: Boolean(data.is_playing),
          progressMs: data.progress_ms ?? 0,
          durationMs: data.item.duration_ms ?? 180000,
          coverUrl: data.item.album?.images?.[0]?.url,
        };
      }
    }

    const res = NextResponse.json({
      configured: true,
      connected: true,
      mode: "live",
      track,
    });
    if (refreshedToken) {
      res.cookies.set(
        COOKIE_ACCESS,
        refreshedToken,
        getCookieOptions(expiresIn ?? 3600)
      );
    }
    return res;
  } catch {
    return NextResponse.json({
      configured: true,
      connected: true,
      mode: "live",
      track: null,
    });
  }
}
