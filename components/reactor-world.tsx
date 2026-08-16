"use client";

import { useEffect, useState } from "react";
import {
  HappyOysterProvider,
  HappyOysterVideo,
  useHappyOyster,
} from "@reactor-models/happy-oyster/react";
import { ArrowUpRight, LoaderCircle, Play, Radio, RefreshCw, X } from "lucide-react";

type ReactorWorldProps = {
  prompt: string;
  onClose: () => void;
};

async function fetchReactorToken(): Promise<string> {
  const response = await fetch("/api/reactor-token", { method: "POST" });
  const payload = (await response.json()) as { jwt?: string; error?: string };

  if (!response.ok || !payload.jwt) {
    throw new Error(payload.error ?? "Reactor did not return a session token.");
  }

  return payload.jwt;
}

function WorldController({ prompt, onClose }: ReactorWorldProps) {
  const { createWorld, disconnect, startTravel, phase, worldState, connect } = useHappyOyster();
  const [internalStatus, setInternalStatus] = useState<"building" | "traveling" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (phase === "failed") {
      setError("Reactor connection failed. Please check your network or API key.");
      setInternalStatus(null);
    }
  }, [phase]);

  async function launchWorld() {
    setInternalStatus("building");
    setError("");

    try {
      await createWorld({
        prompt,
        resolution: "480p",
        layout: "Stable",
        narrative: "Dramatic",
      });
      await startTravel();
      setInternalStatus("traveling");
    } catch (reason) {
      setInternalStatus(null);
      setError(reason instanceof Error ? reason.message : "Reactor could not build this world.");
    }
  }

  function closeWorld() {
    void disconnect();
    onClose();
  }

  const isConnecting = phase === "idle" || phase === "connecting";
  const isBuilding =
    worldState?.phase === "creating" ||
    worldState?.phase === "building" ||
    internalStatus === "building";
  const isTraveling =
    phase === "streaming" ||
    phase === "starting_stream" ||
    worldState?.phase === "traveling" ||
    internalStatus === "traveling";
  const isFailed = phase === "failed" || worldState?.phase === "failed";

  return (
    <div className="reactor-stream">
      <div className="reactor-stream-header">
        <div>
          <span className="eyebrow">REACTOR × HAPPY OYSTER</span>
          <strong>LIVE GENERATED WORLD</strong>
        </div>
        <button type="button" className="reactor-close" onClick={closeWorld} aria-label="Close live world">
          <X size={17} />
        </button>
      </div>

      <div className="reactor-video-wrap">
        <HappyOysterVideo className="reactor-video" />
        {!isTraveling ? (
          <div className="reactor-launch-layer">
            <Radio size={22} aria-hidden="true" />

            {isConnecting ? (
              <>
                <strong>CONNECTING TO REACTOR</strong>
                <p>Establishing real-time session with Reactor world model…</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  CONNECTING SESSION
                </button>
              </>
            ) : isBuilding ? (
              <>
                <strong>GENERATING THE MUSEUM</strong>
                <p>Happy Oyster is building a new reactive world based on your current heist state…</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  BUILDING WORLD
                </button>
              </>
            ) : isFailed ? (
              <>
                <strong>CONNECTION FAILED</strong>
                <p>{error || "Unable to communicate with Reactor session."}</p>
                <button type="button" onClick={() => connect()}>
                  <RefreshCw size={16} />
                  RETRY CONNECTION
                </button>
              </>
            ) : (
              <>
                <strong>READY TO GENERATE</strong>
                <p>Create a cinematic version of this heist state in real time.</p>
                <button type="button" onClick={launchWorld}>
                  <Play size={16} />
                  GENERATE LIVE WORLD
                  <ArrowUpRight size={16} />
                </button>
                {error ? <small className="reactor-error">{error}</small> : null}
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ReactorWorld({ prompt, onClose }: ReactorWorldProps) {
  return (
    <HappyOysterProvider mode="directing" jwt={fetchReactorToken} autoConnect>
      <WorldController prompt={prompt} onClose={onClose} />
    </HappyOysterProvider>
  );
}
