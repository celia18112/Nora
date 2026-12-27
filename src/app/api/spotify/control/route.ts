import { NextResponse } from "next/server";
import { getValidSpotifyAccessToken } from "@/lib/spotifyServer";

export async function POST(request: Request) {
  const { token } = await getValidSpotifyAccessToken();
  if (!token) {
    return NextResponse.json(
      { error: "Spotify non connecté" },
      { status: 401 }
    );
  }

  let action = "";
  try {
    const body = (await request.json()) as { action?: string };
    action = String(body.action ?? "");
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const endpointMap: Record<string, { method: "PUT" | "POST"; path: string }> = {
    play: { method: "PUT", path: "/me/player/play" },
    pause: { method: "PUT", path: "/me/player/pause" },
    next: { method: "POST", path: "/me/player/next" },
    previous: { method: "POST", path: "/me/player/previous" },
  };

  const target = endpointMap[action];
  if (!target) {
    return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  }

  const spotifyRes = await fetch(
    `https://api.spotify.com/v1${target.path}`,
    {
      method: target.method,
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!spotifyRes.ok && spotifyRes.status !== 204) {
    return NextResponse.json(
      {
        error:
          "Aucun appareil Spotify actif détecté (ouvre Spotify sur PC ou téléphone).",
      },
      { status: spotifyRes.status }
    );
  }

  return NextResponse.json({ ok: true });
}
