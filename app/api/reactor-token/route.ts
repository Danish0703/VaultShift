import { NextResponse } from "next/server";

export async function POST() {
  const apiKey = process.env.REACTOR_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "REACTOR_API_KEY is not configured on the server." },
      { status: 503 },
    );
  }

  try {
    const response = await fetch("https://api.reactor.inc/tokens", {
      method: "POST",
      headers: {
        "Reactor-API-Key": apiKey,
      },
      cache: "no-store",
    });

    const body = (await response.json()) as { jwt?: string; error?: string; message?: string };

    if (!response.ok || !body.jwt) {
      return NextResponse.json(
        { error: body.error ?? body.message ?? "Reactor could not mint a session token." },
        { status: response.status || 502 },
      );
    }

    return NextResponse.json(
      { jwt: body.jwt },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to reach Reactor's token service." },
      { status: 502 },
    );
  }
}
