"use client";

import { useEffect, useState } from "react";
import {
  HappyOysterProvider,
  HappyOysterVideo,
  useHappyOyster,
} from "@reactor-models/happy-oyster/react";
import { ArrowRight, ArrowUpRight, LoaderCircle, Play, Radio, RefreshCw, Sparkles, X } from "lucide-react";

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
  const [internalStatus, setInternalStatus] = useState<"building" | "traveling" | null>(null);
  const [error, setError] = useState("");
  const [worldTurnIndex, setWorldTurnIndex] = useState(1);
  const [isAdvancing, setIsAdvancing] = useState(false);

  useEffect(() => {
    if (phase === "failed") {
      setError("Reactor connection failed. Please check your network or API key.");
      setInternalStatus(null);
      setIsAdvancing(false);
    }
  }, [phase]);

  async function launchWorld() {
    setError("");
    setInternalStatus("building");

    try {
      if (worldState?.phase !== "ready") {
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
    if (isAdvancing) return;
    setIsAdvancing(true);

    const nextTurn = worldTurnIndex + 1;
    setError("");
    setInternalStatus("building");

    try {
      // Safely end current stream
      await endTravelSession();
      setWorldTurnIndex(nextTurn);

      // Brief delay to allow session data channel to stabilize before creating next world
      await new Promise((resolve) => setTimeout(resolve, 300));

      const nextPrompt = `${prompt} [WORLD ${nextTurn}]: Intruder advances deeper into museum vault. Security threat level escalated. Guard units tightening patrol geometry. Cinematic high suspense.`;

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
    } finally {
      setIsAdvancing(false);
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
    internalStatus === "building" ||
    isAdvancing;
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
          <strong>WORLD {String(worldTurnIndex).padStart(2, "0")}</strong>
        </div>

        <div className="pipeline-pills">
          <span className="pipeline-pill">
            <Sparkles size={12} />
            MULTI-WORLD PIPELINE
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
              <strong>WORLD {worldTurnIndex} LIVE STREAM</strong>
              <small>Interactive 3D model active</small>
            </div>
            <button
              type="button"
              className="next-world-btn"
              onClick={handleAdvanceToNextWorld}
              disabled={isAdvancing}
            >
              {isAdvancing ? <LoaderCircle className="spin" size={13} /> : null}
              {isAdvancing ? `BUILDING WORLD ${worldTurnIndex + 1}...` : `ADVANCE TO WORLD ${worldTurnIndex + 1}`}
              {isAdvancing ? null : <ArrowRight size={14} />}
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
                <strong>GENERATING WORLD {worldTurnIndex}</strong>
                <p>Happy Oyster is rendering this world based on your current heist state…</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  GENERATING WORLD {worldTurnIndex}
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
                <strong>WORLD {worldTurnIndex} READY TO GENERATE</strong>
                <p>Click below to generate and stream world {worldTurnIndex} in real time.</p>
                <button type="button" className="launch-ready-btn" onClick={launchWorld}>
                  <Play size={16} />
                  GENERATE & STREAM WORLD {worldTurnIndex}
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
