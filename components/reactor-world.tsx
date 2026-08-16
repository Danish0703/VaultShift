"use client";

import { useEffect, useState } from "react";
import {
  HappyOysterProvider,
  HappyOysterVideo,
  useHappyOyster,
} from "@reactor-models/happy-oyster/react";
import { ArrowRight, BrainCircuit, LoaderCircle, Play, Radio, RefreshCw, X, Zap } from "lucide-react";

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
    throw new Error(msg);
  }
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
  const [status, setStatus] = useState<"idle" | "building" | "traveling">("idle");
  const [error, setError] = useState("");
  const [worldIndex, setWorldIndex] = useState(1);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [autoStarted, setAutoStarted] = useState(false);

  // Sync phase failures
  useEffect(() => {
    if (phase === "failed") {
      setError("Connection failed. Click retry to reconnect.");
      setStatus("idle");
      setIsAdvancing(false);
    }
  }, [phase]);

  // Animated progress bar while building
  useEffect(() => {
    const isBuilding =
      status === "building" ||
      worldState?.phase === "creating" ||
      worldState?.phase === "building";

    if (isBuilding) {
      const prog = setInterval(() => setProgress((p) => (p < 88 ? p + Math.floor(Math.random() * 6) + 3 : 92)), 350);
      const tip = setInterval(() => setTipIndex((i) => (i + 1) % LOADING_TIPS.length), 1400);
      return () => { clearInterval(prog); clearInterval(tip); };
    }
    if (status === "traveling" || phase === "streaming") {
      setProgress(100);
    } else if (status === "idle") {
      setProgress(0);
    }
  }, [status, worldState?.phase, phase]);

  // Auto-launch as soon as session connects
  useEffect(() => {
    if ((phase === "connected" || worldState?.phase === "no_world") && !autoStarted && status === "idle") {
      setAutoStarted(true);
      void launch();
    }
  }, [phase, worldState?.phase, autoStarted, status]);

  function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${label} is taking too long. Please retry.`)), ms);
      p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
  }

  async function launch() {
    setError("");
    setStatus("building");
    setProgress(12);
    try {
      if (worldState?.phase !== "ready") {
        await withTimeout(
          createWorld({ prompt, resolution: "480p", layout: "Fast", narrative: "Normal" }),
          300_000, "World generation"
        );
      }
      setProgress(88);
      await withTimeout(startTravel(), 120_000, "Stream start");
      setProgress(100);
      setStatus("traveling");
    } catch (e) {
      setStatus("idle");
      setError(e instanceof Error ? e.message : "Generation failed. Please retry.");
    }
  }

  async function advanceWorld() {
    if (isAdvancing) return;
    setIsAdvancing(true);
    const next = worldIndex + 1;
    setError("");
    setStatus("building");
    setProgress(18);
    try {
      await endTravelSession();
      setWorldIndex(next);
      await new Promise((r) => setTimeout(r, 250));
      await withTimeout(
        createWorld({
          prompt: `${prompt} [WORLD ${next}]: Intruder advances deeper. High suspense cinematic.`,
          resolution: "480p",
          layout: "Fast",
          narrative: "Normal",
        }),
        300_000, "World generation"
      );
      setProgress(90);
      await withTimeout(startTravel(), 120_000, "Stream start");
      setProgress(100);
      setStatus("traveling");
    } catch (e) {
      setStatus("idle");
      setError(e instanceof Error ? e.message : `World ${next} failed. Please retry.`);
    } finally {
      setIsAdvancing(false);
    }
  }

  function closeWorld() {
    void disconnect();
    onClose();
  }

  const isConnecting = phase === "idle" || phase === "connecting";
  const isBuilding = status === "building" || isAdvancing ||
    worldState?.phase === "creating" || worldState?.phase === "building";
  const isTraveling = status === "traveling" ||
    phase === "streaming" || phase === "starting_stream" ||
    worldState?.phase === "traveling";
  const isFailed = phase === "failed" || worldState?.phase === "failed";

  return (
    <div className="reactor-stream">
      <div className="reactor-stream-header">
        <div>
          <span className="eyebrow">REACTOR × HAPPY OYSTER</span>
          <strong>WORLD {String(worldIndex).padStart(2, "0")}</strong>
        </div>
        <button type="button" className="reactor-close" onClick={closeWorld} aria-label="Close">
          <X size={17} />
        </button>
      </div>

      <div className="reactor-video-wrap">
        <HappyOysterVideo className="reactor-video" />

        {isTraveling ? (
          <div className="traveling-hud-bar">
            <div className="hud-status">
              <span className="live-dot pulse" />
              <strong>WORLD {worldIndex} LIVE</strong>
              <small>3D stream active</small>
            </div>
            <button type="button" className="next-world-btn" onClick={advanceWorld} disabled={isAdvancing}>
              {isAdvancing ? <LoaderCircle className="spin" size={13} /> : null}
              {isAdvancing ? `GENERATING WORLD ${worldIndex + 1}...` : `NEXT: WORLD ${worldIndex + 1}`}
              {isAdvancing ? null : <ArrowRight size={14} />}
            </button>
          </div>
        ) : null}

        {!isTraveling ? (
          <div className="reactor-launch-layer">
            {isConnecting ? (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>CONNECTING TO REACTOR</strong>
                <p>Opening session with API key…</p>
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
                <strong>GENERATING WORLD {worldIndex}</strong>
                <p className="loading-tip-text">{LOADING_TIPS[tipIndex]}</p>
                <div className="progress-bar-container">
                  <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
                </div>
                <small className="progress-percent-label">{progress}% COMPLETED</small>
              </div>
            ) : isFailed ? (
              <>
                <Radio size={24} aria-hidden="true" />
                <strong>CONNECTION FAILED</strong>
                <p>{error || "Could not reach Reactor."}</p>
                <button type="button" onClick={() => connect()}>
                  <RefreshCw size={16} /> RETRY
                </button>
              </>
            ) : (
              <>
                <Zap size={24} aria-hidden="true" />
                <strong>WORLD {worldIndex} READY</strong>
                <p>Click to stream this heist state as a live 3D world.</p>
                <button type="button" className="launch-ready-btn" onClick={launch}>
                  <Play size={16} />
                  STREAM WORLD {worldIndex}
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
