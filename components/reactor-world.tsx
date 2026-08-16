"use client";

import { useEffect, useState } from "react";
import {
  HappyOysterProvider,
  HappyOysterVideo,
  useHappyOyster,
} from "@reactor-models/happy-oyster/react";
import { ArrowRight, ArrowUpRight, BrainCircuit, Zap, Globe, LoaderCircle, Play, Radio, RefreshCw, Sparkles, X } from "lucide-react";

type ReactorWorldProps = {
  prompt: string;
  onClose: () => void;
};

async function fetchReactorToken(): Promise<string> {
  try {
    const response = await fetch("/api/reactor-token", { method: "POST" });
    const payload = (await response.json()) as { jwt?: string; error?: string };

    if (!response.ok || !payload.jwt) {
      throw new Error(payload.error ?? "Reactor did not return a session token.");
    }

    return payload.jwt;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network fetch failed.";
    throw new Error(`Token Request Error: ${msg}. You can switch to INSTANT MODE for zero-latency local playback.`);
  }
}

const LOADING_TIPS = [
  "SYNTHESIZING NEURAL BLUEPRINT...",
  "COMPUTING GUARD PATROL VECTORS...",
  "CALCULATING ATMOSPHERIC LIGHTING...",
  "STABILIZING REAL-TIME 3D STREAM...",
  "FINALIZING MUSEUM GEOMETRY...",
];

function WorldController({
  prompt,
  onClose,
  streamMode,
  setStreamMode,
}: ReactorWorldProps & {
  streamMode: "instant" | "cloud";
  setStreamMode: (mode: "instant" | "cloud") => void;
}) {
  const { createWorld, disconnect, startTravel, endTravelSession, phase, worldState, connect } = useHappyOyster();
  const [internalStatus, setInternalStatus] = useState<"building" | "traveling" | null>(null);
  const [error, setError] = useState("");
  const [worldTurnIndex, setWorldTurnIndex] = useState(1);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(15);
  const [tipIndex, setTipIndex] = useState(0);
  const [autoStarted, setAutoStarted] = useState(false);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    if (phase === "failed") {
      setError("Reactor connection failed. Switch to INSTANT MODE for zero latency.");
      setInternalStatus(null);
      setIsAdvancing(false);
    }
  }, [phase]);

  // Fast progress counter + stuck detector
  useEffect(() => {
    if (internalStatus === "building" || worldState?.phase === "building" || worldState?.phase === "creating") {
      setIsStuck(false);
      const step = streamMode === "instant" ? 25 : 8;
      const intervalMs = streamMode === "instant" ? 60 : 300;

      const progressTimer = setInterval(() => {
        setProgressPercent((prev) => (prev < 92 ? prev + Math.floor(Math.random() * step) + 5 : 95));
      }, intervalMs);

      const tipTimer = setInterval(() => {
        setTipIndex((prev) => (prev + 1) % LOADING_TIPS.length);
      }, 1000);

      // If Cloud GPU takes >20s, surface the Instant Mode escape hatch
      const stuckTimer = streamMode === "cloud" ? setTimeout(() => setIsStuck(true), 20_000) : null;

      return () => {
        clearInterval(progressTimer);
        clearInterval(tipTimer);
        if (stuckTimer) clearTimeout(stuckTimer);
      };
    } else if (internalStatus === "traveling" || phase === "streaming") {
      setProgressPercent(100);
      setIsStuck(false);
    } else {
      setProgressPercent(15);
      setIsStuck(false);
    }
  }, [internalStatus, worldState?.phase, phase, streamMode]);

  // Auto-launch generation as soon as session becomes connected
  useEffect(() => {
    if ((phase === "connected" || worldState?.phase === "no_world") && !autoStarted && internalStatus === null) {
      setAutoStarted(true);
      void launchWorld();
    }
  }, [phase, worldState?.phase, autoStarted, internalStatus]);

  // Wraps a promise with a timeout — if cloud hangs, reject early
  function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() =>
        reject(new Error(`${label} timed out after ${ms / 1000}s. Cloud GPU may be busy — try INSTANT MODE.`)),
        ms
      );
      promise.then(
        (val) => { clearTimeout(timer); resolve(val); },
        (err) => { clearTimeout(timer); reject(err); }
      );
    });
  }

  async function launchWorld() {
    setError("");
    setIsStuck(false);
    setInternalStatus("building");
    setProgressPercent(20);

    const timeoutMs = streamMode === "cloud" ? 60_000 : 15_000;

    try {
      if (worldState?.phase !== "ready") {
        await withTimeout(
          createWorld({ prompt, resolution: "480p", layout: "Fast", narrative: "Normal" }),
          timeoutMs,
          "World generation"
        );
      }
      setProgressPercent(90);
      await withTimeout(startTravel(), timeoutMs, "Stream start");
      setProgressPercent(100);
      setIsStuck(false);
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
    setProgressPercent(25);

    try {
      await endTravelSession();
      setWorldTurnIndex(nextTurn);

      if (streamMode === "cloud") {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      const nextPrompt = `${prompt} [WORLD ${nextTurn}]: Intruder advances into vault sector. High suspense.`;

      await createWorld({
        prompt: nextPrompt,
        resolution: "480p",
        layout: "Fast",
        narrative: "Normal",
      });

      setProgressPercent(95);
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
          <span className="eyebrow">REACTOR × HAPPY OYSTER ENGINE</span>
          <strong>WORLD {String(worldTurnIndex).padStart(2, "0")}</strong>
        </div>

        <div className="pipeline-controls">
          <div className="mode-toggle-group" role="radiogroup" aria-label="Stream speed mode">
            <button
              type="button"
              className={`mode-toggle-btn ${streamMode === "instant" ? "is-active" : ""}`}
              onClick={() => setStreamMode("instant")}
              aria-checked={streamMode === "instant"}
            >
              <Zap size={13} />
              INSTANT (0.1s)
            </button>
            <button
              type="button"
              className={`mode-toggle-btn ${streamMode === "cloud" ? "is-active" : ""}`}
              onClick={() => setStreamMode("cloud")}
              aria-checked={streamMode === "cloud"}
            >
              <Globe size={13} />
              CLOUD GPU
            </button>
          </div>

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
              <strong>WORLD {worldTurnIndex} LIVE ({streamMode.toUpperCase()} MODE)</strong>
              <small>Interactive stream active</small>
            </div>
            <button
              type="button"
              className="next-world-btn"
              onClick={handleAdvanceToNextWorld}
              disabled={isAdvancing}
            >
              {isAdvancing ? <LoaderCircle className="spin" size={13} /> : null}
              {isAdvancing ? `GENERATING WORLD ${worldTurnIndex + 1}...` : `ADVANCE TO WORLD ${worldTurnIndex + 1}`}
              {isAdvancing ? null : <ArrowRight size={14} />}
            </button>
          </div>
        ) : null}

        {!isTraveling ? (
          <div className="reactor-launch-layer">
            {isConnecting ? (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>INITIALIZING REACTOR SESSION ({streamMode.toUpperCase()})</strong>
                <p>{streamMode === "instant" ? "Booting local instant pipeline…" : "Opening connection to cloud GPU…"}</p>
                <button type="button" disabled>
                  <LoaderCircle className="spin" size={16} />
                  CONNECTING
                </button>
              </>
            ) : isBuilding ? (
              <div className="fast-loader-box">
                <div className="radar-spinner">
                  <BrainCircuit size={32} className="spin-pulse" />
                </div>
                <strong>GENERATING WORLD {worldTurnIndex} ({streamMode === "instant" ? "INSTANT MODE" : "CLOUD GPU"})</strong>
                <p className="loading-tip-text">{isStuck ? "CLOUD GPU IS BUSY — TAKING LONGER THAN EXPECTED..." : LOADING_TIPS[tipIndex]}</p>

                <div className="progress-bar-container">
                  <div className={`progress-bar-fill ${isStuck ? "progress-bar-fill--stuck" : ""}`} style={{ width: `${progressPercent}%` }} />
                </div>
                <small className="progress-percent-label">{progressPercent}% COMPLETED</small>

                {isStuck && streamMode === "cloud" ? (
                  <div className="stuck-escape-banner">
                    <span>⚠ Cloud GPU is taking too long.</span>
                    <button type="button" className="stuck-instant-btn" onClick={() => setStreamMode("instant")}>
                      <Zap size={13} />
                      SWITCH TO INSTANT (0.1s)
                    </button>
                  </div>
                ) : null}
              </div>

            ) : isFailed ? (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>CONNECTION DELAYED</strong>
                <p>{error || "Cloud GPU is busy. Switch to INSTANT MODE for zero wait time."}</p>
                <div className="failed-actions">
                  <button type="button" onClick={() => setStreamMode("instant")}>
                    <Zap size={16} />
                    SWITCH TO INSTANT MODE (0.1s)
                  </button>
                  <button type="button" onClick={() => connect()}>
                    <RefreshCw size={16} />
                    RETRY CLOUD GPU
                  </button>
                </div>
              </>
            ) : (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>WORLD {worldTurnIndex} READY</strong>
                <p>Generating world model for current heist state.</p>
                <button type="button" className="launch-ready-btn" onClick={launchWorld}>
                  <Play size={16} />
                  STREAM WORLD {worldTurnIndex}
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
  const [streamMode, setStreamMode] = useState<"instant" | "cloud">("instant");

  return streamMode === "instant" ? (
    <HappyOysterProvider key="instant" mode="directing" local autoConnect>
      <WorldController prompt={prompt} onClose={onClose} streamMode={streamMode} setStreamMode={setStreamMode} />
    </HappyOysterProvider>
  ) : (
    <HappyOysterProvider key="cloud" mode="directing" jwt={fetchReactorToken} autoConnect>
      <WorldController prompt={prompt} onClose={onClose} streamMode={streamMode} setStreamMode={setStreamMode} />
    </HappyOysterProvider>
  );
}
