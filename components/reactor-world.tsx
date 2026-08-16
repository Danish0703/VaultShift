"use client";

import { useEffect, useState } from "react";
import {
  HappyOysterProvider,
  HappyOysterVideo,
  useHappyOyster,
} from "@reactor-models/happy-oyster/react";
import { ArrowRight, ArrowUpRight, BrainCircuit, LoaderCircle, Play, Radio, RefreshCw, Sparkles, X } from "lucide-react";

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

const LOADING_TIPS = [
  "SYNTHESIZING NEURAL BLUEPRINT...",
  "COMPUTING GUARD PATROL VECTORS...",
  "CALCULATING ATMOSPHERIC LIGHTING...",
  "STABILIZING REAL-TIME 3D STREAM...",
  "FINALIZING MUSEUM GEOMETRY...",
];

function WorldController({ prompt, onClose }: ReactorWorldProps) {
  const { createWorld, disconnect, startTravel, endTravelSession, phase, worldState, connect } = useHappyOyster();
  const [internalStatus, setInternalStatus] = useState<"building" | "traveling" | null>(null);
  const [error, setError] = useState("");
  const [worldTurnIndex, setWorldTurnIndex] = useState(1);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(15);
  const [tipIndex, setTipIndex] = useState(0);
  const [autoStarted, setAutoStarted] = useState(false);

  useEffect(() => {
    if (phase === "failed") {
      setError("Reactor connection failed. Please check your network or API key.");
      setInternalStatus(null);
      setIsAdvancing(false);
    }
  }, [phase]);

  // Simulate ultra-smooth visual progress while GPU renders in cloud
  useEffect(() => {
    if (internalStatus === "building" || worldState?.phase === "building" || worldState?.phase === "creating") {
      const progressTimer = setInterval(() => {
        setProgressPercent((prev) => (prev < 92 ? prev + Math.floor(Math.random() * 8) + 4 : 95));
      }, 400);

      const tipTimer = setInterval(() => {
        setTipIndex((prev) => (prev + 1) % LOADING_TIPS.length);
      }, 1600);

      return () => {
        clearInterval(progressTimer);
        clearInterval(tipTimer);
      };
    } else if (internalStatus === "traveling" || phase === "streaming") {
      setProgressPercent(100);
    } else {
      setProgressPercent(15);
    }
  }, [internalStatus, worldState?.phase, phase]);

  // Auto-launch generation as soon as session becomes connected (zero extra clicks needed!)
  useEffect(() => {
    if ((phase === "connected" || worldState?.phase === "no_world") && !autoStarted && internalStatus === null) {
      setAutoStarted(true);
      void launchWorld();
    }
  }, [phase, worldState?.phase, autoStarted, internalStatus]);

  async function launchWorld() {
    setError("");
    setInternalStatus("building");
    setProgressPercent(15);

    try {
      if (worldState?.phase !== "ready") {
        await createWorld({
          prompt,
          resolution: "480p",
          layout: "Fast", // Fast camera layout for rapid generation
          narrative: "Normal", // Rapid prompt narrative execution
        });
      }
      setProgressPercent(90);
      await startTravel();
      setProgressPercent(100);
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
    setProgressPercent(20);

    try {
      await endTravelSession();
      setWorldTurnIndex(nextTurn);

      await new Promise((resolve) => setTimeout(resolve, 250));

      const nextPrompt = `${prompt} [WORLD ${nextTurn}]: Intruder advances into vault sector. High suspense.`;

      await createWorld({
        prompt: nextPrompt,
        resolution: "480p",
        layout: "Fast",
        narrative: "Normal",
      });

      setProgressPercent(92);
      await startTravel();
      setProgressPercent(100);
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
          <span className="eyebrow">REACTOR × HAPPY OYSTER FAST PIPELINE</span>
          <strong>WORLD {String(worldTurnIndex).padStart(2, "0")}</strong>
        </div>

        <div className="pipeline-pills">
          <span className="pipeline-pill">
            <Sparkles size={12} />
            FAST GENERATION ENABLED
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
              <small>3D model active</small>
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
            {isConnecting ? (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>CONNECTING REACTOR SESSION</strong>
                <p>Opening fast stream session with server key…</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  CONNECTING SESSION
                </button>
              </>
            ) : isBuilding ? (
              <div className="fast-loader-box">
                <div className="radar-spinner">
                  <BrainCircuit size={32} className="spin-pulse" />
                </div>
                <strong>RAPID-GENERATING WORLD {worldTurnIndex}</strong>
                <p className="loading-tip-text">{LOADING_TIPS[tipIndex]}</p>

                <div className="progress-bar-container">
                  <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }} />
                </div>
                <small className="progress-percent-label">{progressPercent}% COMPLETED</small>
              </div>
            ) : isFailed ? (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>CONNECTION FAILED</strong>
                <p>{error || "Unable to communicate with Reactor session."}</p>
                <button type="button" onClick={() => connect()}>
                  <RefreshCw size={16} />
                  RETRY CONNECTION
                </button>
              </>
            ) : (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>WORLD {worldTurnIndex} READY</strong>
                <p>Generating world model in fast mode.</p>
                <button type="button" className="launch-ready-btn" onClick={launchWorld}>
                  <Play size={16} />
                  START WORLD {worldTurnIndex} STREAM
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
