"use client";

import { useEffect, useState } from "react";
import {
  HappyOysterProvider,
  HappyOysterVideo,
  useHappyOyster,
} from "@reactor-models/happy-oyster/react";
import { ArrowRight, ArrowUpRight, CheckCircle2, LoaderCircle, Play, Radio, RefreshCw, Sparkles, X } from "lucide-react";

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
  const { createWorld, disconnect, startTravel, endTravelSession, phase, worldState, connect } = useHappyOyster();
  const [internalStatus, setInternalStatus] = useState<"building" | "ready" | "traveling" | null>(null);
  const [error, setError] = useState("");
  const [worldTurnIndex, setWorldTurnIndex] = useState(1);
  const [isPreGenAttempted, setIsPreGenAttempted] = useState(false);

  useEffect(() => {
    if (phase === "failed") {
      setError("Reactor connection failed. Please check your network or API key.");
      setInternalStatus(null);
    }
  }, [phase]);

  // 1. Auto Pre-Build World 1 in the background as soon as session connects!
  useEffect(() => {
    if (
      (phase === "connected" || worldState?.phase === "no_world") &&
      !isPreGenAttempted &&
      internalStatus === null
    ) {
      setIsPreGenAttempted(true);
      void preBuildInitialWorld();
    }
  }, [phase, worldState?.phase, isPreGenAttempted, internalStatus]);

  async function preBuildInitialWorld() {
    setInternalStatus("building");
    setError("");

    try {
      await createWorld({
        prompt,
        resolution: "480p",
        layout: "Stable",
        narrative: "Dramatic",
      });
      setInternalStatus("ready");
    } catch (reason) {
      setInternalStatus(null);
      // If pre-build fails, user can manually click launch
    }
  }

  async function launchWorld() {
    setError("");

    try {
      // If not already ready, build it now
      if (worldState?.phase !== "ready" && internalStatus !== "ready") {
        setInternalStatus("building");
        await createWorld({
          prompt,
          resolution: "480p",
          layout: "Stable",
          narrative: "Dramatic",
        });
      }
      await startTravel();
      setInternalStatus("traveling");
    } catch (reason) {
      setInternalStatus(null);
      setError(reason instanceof Error ? reason.message : "Reactor could not build this world.");
    }
  }

  async function handleAdvanceToNextWorld() {
    const nextTurn = worldTurnIndex + 1;
    setError("");
    setInternalStatus("building");

    try {
      await endTravelSession();
      setWorldTurnIndex(nextTurn);

      const nextPrompt = `${prompt} [PHASE ${nextTurn}]: Intruder advances deeper into museum vault. Security threat level escalated. Guard units tightening patrol geometry. Cinematic high suspense.`;

      await createWorld({
        prompt: nextPrompt,
        resolution: "480p",
        layout: "Stable",
        narrative: "Dramatic",
      });

      await startTravel();
      setInternalStatus("traveling");
    } catch (reason) {
      setInternalStatus(null);
      setError(reason instanceof Error ? reason.message : `Could not generate World ${nextTurn}.`);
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
  const isReady = worldState?.phase === "ready" || internalStatus === "ready";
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
          <span className="eyebrow">REACTOR × HAPPY OYSTER PIPELINE</span>
          <strong>WORLD {String(worldTurnIndex).padStart(2, "0")} STREAMING</strong>
        </div>

        <div className="pipeline-pills">
          <span className="pipeline-pill">
            <Sparkles size={12} />
            PRE-FETCH PIPELINE ACTIVE
          </span>
          <button type="button" className="reactor-close" onClick={closeWorld} aria-label="Close live world">
            <X size={17} />
          </button>
        </div>
      </div>

      <div className="reactor-video-wrap">
        <HappyOysterVideo className="reactor-video" />

        {isTraveling ? (
          <div className="traveling-hud-bar">
            <div className="hud-status">
              <span className="live-dot pulse" />
              <strong>WORLD {worldTurnIndex} LIVE</strong>
              <small>Streaming 3D world model</small>
            </div>
            <button type="button" className="next-world-btn" onClick={handleAdvanceToNextWorld}>
              ADVANCE TO WORLD {worldTurnIndex + 1}
              <ArrowRight size={14} />
            </button>
          </div>
        ) : null}

        {!isTraveling ? (
          <div className="reactor-launch-layer">
            <Radio size={24} aria-hidden="true" />

            {isConnecting ? (
              <>
                <strong>CONNECTING REACTOR SESSION</strong>
                <p>Opening multi-world pipeline stream with server key…</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  CONNECTING PIPELINE
                </button>
              </>
            ) : isBuilding ? (
              <>
                <strong>PRE-BUILDING WORLD {worldTurnIndex} IN BACKGROUND</strong>
                <p>Happy Oyster is rendering this world ahead of time for instant playback…</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  PRE-GENERATING WORLD {worldTurnIndex}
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
            ) : isReady ? (
              <>
                <div className="ready-badge">
                  <CheckCircle2 size={15} />
                  <span>WORLD {worldTurnIndex} PRE-WARMED & READY</span>
                </div>
                <strong>WORLD {worldTurnIndex} IS READY FOR INSTANT PLAY</strong>
                <p>The background pipeline has pre-generated this museum state.</p>
                <button type="button" className="launch-ready-btn" onClick={launchWorld}>
                  <Play size={16} />
                  START WORLD {worldTurnIndex} STREAM
                  <ArrowUpRight size={16} />
                </button>
              </>
            ) : (
              <>
                <strong>WORLD {worldTurnIndex} PIPELINE READY</strong>
                <p>Generate world model for this heist turn.</p>
                <button type="button" onClick={launchWorld}>
                  <Play size={16} />
                  GENERATE LIVE WORLD {worldTurnIndex}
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
