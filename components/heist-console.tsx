"use client";

import dynamic from "next/dynamic";
import { useEffect, useReducer, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  BrainCircuit,
  Camera,
  CircleDot,
  Crosshair,
  Eye,
  Footprints,
  Gauge,
  Lock,
  MapPin,
  Network,
  Radio,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Volume2,
  Wrench,
  type LucideIcon,
} from "lucide-react";

const ReactorWorld = dynamic(
  () => import("@/components/reactor-world").then((module) => module.ReactorWorld),
  { ssr: false },
);

type ActionKey = "sneak" | "hack" | "distract" | "break";
type ZoneId = "vent" | "gallery" | "atrium" | "vault" | "lab" | "spine";
type GamePhase = "idle" | "ready" | "adapting" | "resolved";

type ActionConfig = {
  id: ActionKey;
  label: string;
  hint: string;
  icon: LucideIcon;
  accent: "cyan" | "violet" | "gold" | "coral";
  impact: string;
  tradeoff: string;
};

type WorldMapState = {
  ventBlocked: boolean;
  maintenanceOpen: boolean;
  droneActive: boolean;
  vaultLocked: boolean;
  laserGridActive: boolean;
};

type MemoryEntry = {
  id: string;
  label: string;
  detail: string;
  time: string;
  tone: "neutral" | "cyan" | "warning" | "gold";
};

type StateDelta = {
  label: string;
  before: string;
  after: string;
  direction: "up" | "down" | "same";
};

type ResponseChange = {
  label: string;
  detail: string;
  tone: "warning" | "cyan" | "gold";
  icon: LucideIcon;
};

type BuildingResponse = {
  title: string;
  narrative: string;
  changes: ResponseChange[];
};

type GameState = {
  turn: number;
  security: number;
  cameras: number;
  alarm: boolean;
  guards: number;
  escapeRoutes: number;
  playerZone: ZoneId;
  phase: GamePhase;
  lastAction: ActionKey | null;
  map: WorldMapState;
  memory: MemoryEntry[];
  actionDelta: StateDelta[];
  response: BuildingResponse | null;
  liveMessage: string;
};

type GameEvent =
  | { type: "perform"; action: ActionKey }
  | { type: "adapt-start" }
  | { type: "adapt-complete" }
  | { type: "select-zone"; zone: ZoneId }
  | { type: "reset" };

const ACTIONS: ActionConfig[] = [
  {
    id: "sneak",
    label: "SNEAK",
    hint: "Lower your security footprint",
    icon: Footprints,
    accent: "cyan",
    impact: "-8% Threat",
    tradeoff: "Patrol Tightens",
  },
  {
    id: "hack",
    label: "HACK",
    hint: "Turn cameras & locks against museum",
    icon: Network,
    accent: "violet",
    impact: "-2 Cameras",
    tradeoff: "Triggers Alarm",
  },
  {
    id: "distract",
    label: "DISTRACT",
    hint: "Divert guard focus from target",
    icon: Volume2,
    accent: "gold",
    impact: "-1 Guard",
    tradeoff: "Laser Grid",
  },
  {
    id: "break",
    label: "BREAK",
    hint: "Force open maintenance spine",
    icon: Wrench,
    accent: "coral",
    impact: "Unlocks Spine",
    tradeoff: "+19% Threat",
  },
];

const ZONES: Array<{
  id: ZoneId;
  label: string;
  subtitle: string;
  point: { x: number; y: number };
  hotspot: { left: string; top: string; width: string; height: string };
}> = [
  {
    id: "gallery",
    label: "SCULPTURE GALLERY",
    subtitle: "Low visibility",
    point: { x: 198, y: 154 },
    hotspot: { left: "11%", top: "15%", width: "24%", height: "28%" },
  },
  {
    id: "vault",
    label: "QUANTUM VAULT",
    subtitle: "Artifact secured",
    point: { x: 644, y: 151 },
    hotspot: { left: "68%", top: "13%", width: "21%", height: "33%" },
  },
  {
    id: "vent",
    label: "VENTILATION NEXUS",
    subtitle: "Entry vector",
    point: { x: 158, y: 372 },
    hotspot: { left: "9%", top: "55%", width: "25%", height: "26%" },
  },
  {
    id: "atrium",
    label: "CENTRAL ATRIUM",
    subtitle: "High scrutiny",
    point: { x: 417, y: 300 },
    hotspot: { left: "40%", top: "42%", width: "22%", height: "29%" },
  },
  {
    id: "lab",
    label: "CONSERVATION LAB",
    subtitle: "Restricted access",
    point: { x: 642, y: 392 },
    hotspot: { left: "68%", top: "61%", width: "21%", height: "25%" },
  },
  {
    id: "spine",
    label: "MAINTENANCE SPINE",
    subtitle: "Systems backbone",
    point: { x: 416, y: 460 },
    hotspot: { left: "39%", top: "78%", width: "23%", height: "14%" },
  },
];

const CAMERA_POINTS = [
  { x: 157, y: 248 },
  { x: 328, y: 274 },
  { x: 511, y: 178 },
  { x: 655, y: 281 },
];

const GUARD_POINTS = [
  { x: 264, y: 238 },
  { x: 442, y: 182 },
  { x: 550, y: 350 },
  { x: 455, y: 432 },
  { x: 310, y: 365 },
];

const initialState: GameState = {
  turn: 1,
  security: 61,
  cameras: 4,
  alarm: false,
  guards: 3,
  escapeRoutes: 3,
  playerZone: "vent",
  phase: "idle",
  lastAction: null,
  map: {
    ventBlocked: false,
    maintenanceOpen: false,
    droneActive: false,
    vaultLocked: false,
    laserGridActive: false,
  },
  memory: [
    {
      id: "entered-vent",
      label: "Entered ventilation",
      detail: "You threaded the exterior intake unseen.",
      time: "T+00:08",
      tone: "cyan",
    },
    {
      id: "world-online",
      label: "Museum is observing",
      detail: "Its systems are modeling your entry pattern.",
      time: "T+00:12",
      tone: "neutral",
    },
  ],
  actionDelta: [],
  response: null,
  liveMessage: "You are inside the Ventilation Nexus. Choose a tactic.",
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function actionTime(turn: number, offset: number) {
  return `T+${String(16 + turn * 12 + offset).padStart(2, "0")}`;
}

function getActionDelta(state: GameState, action: ActionKey): StateDelta[] {
  if (action === "hack") {
    return [
      {
        label: "CAMERAS",
        before: `${state.cameras} ACTIVE`,
        after: `${Math.max(0, state.cameras - 2)} ACTIVE`,
        direction: "down",
      },
      {
        label: "ALARM",
        before: state.alarm ? "ON" : "OFF",
        after: "ON",
        direction: "up",
      },
      {
        label: "SECURITY",
        before: `${state.security}%`,
        after: `${clamp(state.security + 16, 0, 99)}%`,
        direction: "up",
      },
    ];
  }

  if (action === "sneak") {
    return [
      {
        label: "SECURITY",
        before: `${state.security}%`,
        after: `${clamp(state.security - 8, 0, 99)}%`,
        direction: "down",
      },
      {
        label: "GUARD VECTOR",
        before: "PATTERN A",
        after: "PATTERN B",
        direction: "same",
      },
      {
        label: "EXPOSURE",
        before: "MODERATE",
        after: "LOW",
        direction: "down",
      },
    ];
  }

  if (action === "distract") {
    return [
      {
        label: "GUARDS",
        before: `${state.guards} ACTIVE`,
        after: `${Math.max(1, state.guards - 1)} ACTIVE`,
        direction: "down",
      },
      {
        label: "ESCAPE ROUTES",
        before: `${state.escapeRoutes}`,
        after: `${Math.min(4, state.escapeRoutes + 1)}`,
        direction: "up",
      },
      {
        label: "SECURITY",
        before: `${state.security}%`,
        after: `${clamp(state.security + 6, 0, 99)}%`,
        direction: "up",
      },
    ];
  }

  return [
    {
      label: "SECURITY",
      before: `${state.security}%`,
      after: `${clamp(state.security + 19, 0, 99)}%`,
      direction: "up",
    },
    {
      label: "GUARDS",
      before: `${state.guards} ACTIVE`,
      after: `${Math.min(5, state.guards + 1)} ACTIVE`,
      direction: "up",
    },
    {
      label: "BARRIER",
      before: "SEALED",
      after: "BREACHED",
      direction: "down",
    },
  ];
}

function actionCopy(action: ActionKey) {
  if (action === "hack") {
    return {
      message: "Your relay spike blinds two cameras — and wakes the alarm.",
      memories: [
        ["Disabled 2 cameras", "The north and east feeds dissolve into static.", "cyan" as const],
        ["Triggered alarm", "The museum now knows an intruder is inside.", "warning" as const],
      ],
    };
  }

  if (action === "sneak") {
    return {
      message: "You compress your movement into the building's blind cadence.",
      memories: [
        ["Shadowed the patrol", "One guard's route shifts without raising a trace.", "cyan" as const],
        ["Reduced exposure", "The model has less certainty about your position.", "neutral" as const],
      ],
    };
  }

  if (action === "distract") {
    return {
      message: "A false fire signal pulls the watch away from the atrium.",
      memories: [
        ["Diverted a guard", "One response unit peels toward the east wing.", "gold" as const],
        ["Opened a moment", "A temporary exit vector flickers into reach.", "cyan" as const],
      ],
    };
  }

  return {
    message: "The conduit gives way. The sound travels farther than you hoped.",
    memories: [
      ["Breached a barrier", "The maintenance lattice is permanently exposed.", "gold" as const],
      ["Raised a shock signature", "The museum updates its threat model around force.", "warning" as const],
    ],
  };
}

function performAction(state: GameState, action: ActionKey): GameState {
  const copy = actionCopy(action);
  const actionMemory: MemoryEntry[] = copy.memories.map(([label, detail, tone], index) => ({
    id: `${action}-${state.turn}-${index}-${state.memory.length}-${Math.random().toString(36).substring(2, 6)}`,
    label,
    detail,
    time: actionTime(state.turn, index),
    tone: tone as MemoryEntry["tone"],
  }));

  const baseState: GameState = {
    ...state,
    lastAction: action,
    phase: "ready",
    actionDelta: getActionDelta(state, action),
    response: null,
    memory: [...state.memory, ...actionMemory],
    liveMessage: copy.message,
  };

  if (action === "hack") {
    return {
      ...baseState,
      security: clamp(state.security + 16, 0, 99),
      cameras: Math.max(0, state.cameras - 2),
      alarm: true,
      map: { ...state.map, vaultLocked: true },
    };
  }

  if (action === "sneak") {
    return {
      ...baseState,
      security: clamp(state.security - 8, 0, 99),
    };
  }

  if (action === "distract") {
    return {
      ...baseState,
      security: clamp(state.security + 6, 0, 99),
      guards: Math.max(1, state.guards - 1),
      escapeRoutes: Math.min(4, state.escapeRoutes + 1),
    };
  }

  return {
    ...baseState,
    security: clamp(state.security + 19, 0, 99),
    guards: Math.min(5, state.guards + 1),
    escapeRoutes: Math.min(4, state.escapeRoutes + 1),
    map: { ...state.map, maintenanceOpen: true },
  };
}

function adaptBuilding(state: GameState): GameState {
  const action = state.lastAction ?? "sneak";
  const nextTurn = state.turn + 1;

  if (action === "hack") {
    const nextRoutes = Math.max(1, state.escapeRoutes - 1);
    return {
      ...state,
      turn: nextTurn,
      security: clamp(state.security + 7, 0, 99),
      guards: Math.min(5, state.guards + 1),
      escapeRoutes: nextRoutes,
      phase: "resolved",
      map: {
        ...state.map,
        ventBlocked: true,
        maintenanceOpen: true,
        droneActive: true,
        vaultLocked: true,
        laserGridActive: true,
      },
      response: {
        title: "THE MUSEUM COUNTER-HACKS",
        narrative:
          "It recognized a systems-first intrusion. It sealed the route you trusted, then exposed a less obvious one to see whether you will follow the bait.",
        changes: [
          {
            label: "Vent exit blocked",
            detail: "Reactive foam seals your original passage.",
            tone: "warning",
            icon: Lock,
          },
          {
            label: "Security drone deployed",
            detail: "SIGMA-4 now traces motion above the atrium.",
            tone: "warning",
            icon: Bot,
          },
          {
            label: "Maintenance route available",
            detail: "A cyan conduit opens beneath the central spine.",
            tone: "cyan",
            icon: Unlock,
          },
        ],
      },
      memory: [
        ...state.memory,
        {
          id: `adapt-${nextTurn}-blocked`,
          label: "Ventilation exit blocked",
          detail: "The building sealed the way you entered.",
          time: actionTime(nextTurn, 1),
          tone: "warning",
        },
        {
          id: `adapt-${nextTurn}-route`,
          label: "Maintenance route surfaced",
          detail: "A new conduit is available under the atrium.",
          time: actionTime(nextTurn, 2),
          tone: "cyan",
        },
      ],
      liveMessage:
        "The building counter-hacks: your vent is sealed, a drone has arrived, and a maintenance route is now open.",
    };
  }

  if (action === "sneak") {
    return {
      ...state,
      turn: nextTurn,
      security: clamp(state.security + 5, 0, 99),
      phase: "resolved",
      map: { ...state.map, droneActive: state.security > 67, maintenanceOpen: true },
      response: {
        title: "THE MUSEUM SEEKS YOUR SILENCE",
        narrative:
          "Your restraint denied it a clean signature. The museum narrows its patrol geometry and leaves a service spine unguarded — either a gap, or a question.",
        changes: [
          {
            label: "Patrol geometry tightened",
            detail: "Guards draw closer to the atrium's silent zones.",
            tone: "warning",
            icon: Crosshair,
          },
          {
            label: "Service spine unguarded",
            detail: "A maintenance line is available for one quiet turn.",
            tone: "cyan",
            icon: Unlock,
          },
          {
            label: "Thermal sweep scheduled",
            detail: "The model will test the gallery for body heat.",
            tone: "gold",
            icon: Eye,
          },
        ],
      },
      memory: [
        ...state.memory,
        {
          id: `adapt-${nextTurn}-patrol`,
          label: "Patrol geometry tightened",
          detail: "The museum begins searching for an absence.",
          time: actionTime(nextTurn, 1),
          tone: "warning",
        },
        {
          id: `adapt-${nextTurn}-spine`,
          label: "Service spine exposed",
          detail: "A quiet line opens below the atrium.",
          time: actionTime(nextTurn, 2),
          tone: "cyan",
        },
      ],
      liveMessage:
        "The building responds to your stealth by tightening patrols and revealing a brief service route.",
    };
  }

  if (action === "distract") {
    return {
      ...state,
      turn: nextTurn,
      security: clamp(state.security + 9, 0, 99),
      cameras: Math.min(4, state.cameras + 1),
      escapeRoutes: Math.max(1, state.escapeRoutes - 1),
      phase: "resolved",
      map: { ...state.map, vaultLocked: true, laserGridActive: true, droneActive: true },
      response: {
        title: "THE MUSEUM STOPS CHASING THE NOISE",
        narrative:
          "It understood the lure. The guards stay divided, but the building trades human attention for a colder, faster response around the vault.",
        changes: [
          {
            label: "Laser lattice activated",
            detail: "The vault approach has become a moving grid.",
            tone: "warning",
            icon: ShieldAlert,
          },
          {
            label: "One camera restored",
            detail: "A dormant eye returns on the east corridor.",
            tone: "gold",
            icon: Camera,
          },
          {
            label: "Drone triangulating",
            detail: "SIGMA-4 hunts the source of your diversion.",
            tone: "warning",
            icon: Bot,
          },
        ],
      },
      memory: [
        ...state.memory,
        {
          id: `adapt-${nextTurn}-laser`,
          label: "Laser lattice activated",
          detail: "The vault reacts to the disturbance, not the guards.",
          time: actionTime(nextTurn, 1),
          tone: "warning",
        },
        {
          id: `adapt-${nextTurn}-camera`,
          label: "A camera restored",
          detail: "The building repurposes a dormant east-corridor feed.",
          time: actionTime(nextTurn, 2),
          tone: "gold",
        },
      ],
      liveMessage:
        "The building sees through the distraction: the vault becomes a laser lattice and a camera returns online.",
    };
  }

  return {
    ...state,
    turn: nextTurn,
    security: clamp(state.security + 7, 0, 99),
    guards: Math.min(5, state.guards + 1),
    phase: "resolved",
    map: { ...state.map, droneActive: true, maintenanceOpen: true, vaultLocked: true },
    response: {
      title: "THE MUSEUM LEARNS YOUR FORCE",
      narrative:
        "The damage taught it what you value: speed over subtlety. It reinforces every obvious barrier and leaves one delicate maintenance channel where brute force cannot help you.",
      changes: [
        {
          label: "Response unit added",
          detail: "A fourth guard enters from the conservation lab.",
          tone: "warning",
          icon: ShieldAlert,
        },
        {
          label: "Reinforced doors locking",
          detail: "The direct atrium-to-vault route is closed.",
          tone: "warning",
          icon: Lock,
        },
        {
          label: "Fine-access conduit opened",
          detail: "The maintenance spine becomes your quiet alternative.",
          tone: "cyan",
          icon: Unlock,
        },
      ],
    },
    memory: [
      ...state.memory,
      {
        id: `adapt-${nextTurn}-reinforced`,
        label: "Direct route reinforced",
        detail: "The atrium doors respond to the sound of the breach.",
        time: actionTime(nextTurn, 1),
        tone: "warning",
      },
      {
        id: `adapt-${nextTurn}-conduit`,
        label: "Fine-access conduit opened",
        detail: "The museum offers a path that force cannot use.",
        time: actionTime(nextTurn, 2),
        tone: "cyan",
      },
    ],
    liveMessage:
      "The building learns from force: direct doors lock while a quiet maintenance route opens.",
  };
}

function gameReducer(state: GameState, event: GameEvent): GameState {
  if (event.type === "perform") {
    return state.phase === "adapting" ? state : performAction(state, event.action);
  }

  if (event.type === "adapt-start") {
    if (state.lastAction === null || state.phase === "adapting") {
      return state;
    }

    return {
      ...state,
      phase: "adapting",
      liveMessage: "The museum is recomposing around every choice you have made.",
    };
  }

  if (event.type === "adapt-complete") {
    return state.phase === "adapting" ? adaptBuilding(state) : state;
  }

  if (event.type === "select-zone") {
    const zone = ZONES.find((item) => item.id === event.zone);
    return zone
      ? {
          ...state,
          playerZone: event.zone,
          liveMessage: `${zone.label}: ${zone.subtitle}.`,
        }
      : state;
  }

  return initialState;
}

function getZone(id: ZoneId) {
  return ZONES.find((zone) => zone.id === id) ?? ZONES[0];
}

function buildReactorPrompt(state: GameState) {
  const lastAction = state.lastAction ? state.lastAction.toUpperCase() : "ENTERED THROUGH A VENT";
  const response = state.response?.title ?? "THE MUSEUM IS WATCHING";

  return `A cinematic, high-end futuristic museum heist at night. An intelligent museum reacts to an intruder in real time: security is ${state.security} percent, ${state.cameras} cameras are active, alarm is ${state.alarm ? "on" : "off"}, ${state.guards} guards patrol, and ${state.escapeRoutes} escape routes remain. The intruder's latest move was ${lastAction}. Current building response: ${response}. Electric cyan blueprint light, restrained emergency red, polished black stone, museum artifacts in glass, tense interactive thriller atmosphere. The building itself is the opponent.`;
}

function StatRow({
  icon: Icon,
  label,
  value,
  description,
  tone = "default",
  progress,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  description: string;
  tone?: "default" | "warning" | "cyan" | "gold";
  progress?: number;
}) {
  return (
    <div className={`stat-row stat-row--${tone}`}>
      <div className="stat-icon" aria-hidden="true">
        <Icon size={15} strokeWidth={1.8} />
      </div>
      <div className="stat-content">
        <div className="stat-topline">
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
        <span className="stat-description">{description}</span>
        {typeof progress === "number" ? (
          <span className="stat-track" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </span>
        ) : null}
      </div>
    </div>
  );
}

function WorkflowBanner({ state }: { state: GameState }) {
  const step1Complete = state.lastAction !== null;
  const step2Complete = state.response !== null;
  const step3Active = state.lastAction !== null;

  return (
    <div className="workflow-banner" aria-label="Heist interactive workflow guide">
      <div className={`workflow-step ${!step1Complete ? "is-active" : "is-complete"}`}>
        <span className="step-num">1</span>
        <div>
          <strong>CHOOSE TACTIC</strong>
          <small>{step1Complete ? `Selected: ${state.lastAction?.toUpperCase()}` : "Pick Sneak, Hack, Distract, or Break"}</small>
        </div>
      </div>

      <div className="workflow-arrow">→</div>

      <div className={`workflow-step ${step1Complete && !step2Complete ? "is-active" : step2Complete ? "is-complete" : ""}`}>
        <span className="step-num">2</span>
        <div>
          <strong>ADAPT BUILDING</strong>
          <small>{step2Complete ? "Museum AI responded" : "Click 'ADAPT THE BUILDING'"}</small>
        </div>
      </div>

      <div className="workflow-arrow">→</div>

      <div className={`workflow-step ${step3Active ? "is-active" : ""}`}>
        <span className="step-num">3</span>
        <div>
          <strong>REACTOR 3D WORLD</strong>
          <small>Open live generated museum</small>
        </div>
      </div>
    </div>
  );
}

function ActionButton({
  action,
  active,
  disabled,
  onClick,
}: {
  action: ActionConfig;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = action.icon;

  return (
    <button
      className={`action-button action-button--${action.accent} ${active ? "is-active" : ""}`}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
    >
      <div className="action-topline">
        <span className="action-icon" aria-hidden="true">
          <Icon size={17} strokeWidth={1.8} />
        </span>
        <span className="action-copy">
          <strong>{action.label}</strong>
          <small>{action.hint}</small>
        </span>
        <ArrowUpRight size={14} className="action-arrow" aria-hidden="true" />
      </div>
      <div className="action-tags">
        <span className="action-tag action-tag--positive">{action.impact}</span>
        <span className="action-tag action-tag--negative">{action.tradeoff}</span>
      </div>
    </button>
  );
}

function DeltaList({ deltas }: { deltas: StateDelta[] }) {
  if (deltas.length === 0) {
    return (
      <div className="empty-delta">
        <CircleDot size={15} aria-hidden="true" />
        <span>Choose an action to create a state change.</span>
      </div>
    );
  }

  return (
    <div className="delta-list">
      {deltas.map((delta) => {
        const DirectionIcon = delta.direction === "down" ? ArrowDownRight : ArrowUpRight;
        return (
          <div className={`delta-row delta-row--${delta.direction}`} key={delta.label}>
            <span className="delta-label">{delta.label}</span>
            <span className="delta-values">
              <span>{delta.before}</span>
              <DirectionIcon size={13} aria-hidden="true" />
              <strong>{delta.after}</strong>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function MuseumMap({
  state,
  onZoneChange,
}: {
  state: GameState;
  onZoneChange: (zone: ZoneId) => void;
}) {
  const player = getZone(state.playerZone).point;
  const activeCameraCount = Math.min(state.cameras, CAMERA_POINTS.length);

  return (
    <div className={`museum-map ${state.alarm ? "museum-map--alarm" : ""}`}>
      <svg
        className="museum-map-svg"
        viewBox="0 0 820 540"
        role="img"
        aria-label="Interactive blueprint of the Vesper Museum"
      >
        <defs>
          <pattern id="blueprint-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(111, 210, 219, 0.07)" strokeWidth="1" />
          </pattern>
          <filter id="cyan-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="red-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="room-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0b2025" />
            <stop offset="1" stopColor="#071317" />
          </linearGradient>
        </defs>

        <rect width="820" height="540" fill="url(#blueprint-grid)" />
        <path className="map-border" d="M35 35H785V505H35Z" />
        <path className="map-border map-border--inner" d="M54 54H766V486H54Z" />

        <g className="map-routes">
          <path className="map-route map-route--active" d="M242 370 H330 V300 H335" />
          <path className="map-route" d="M290 154 H335 V300" />
          <path className={`map-route ${state.map.vaultLocked ? "map-route--locked" : ""}`} d="M505 300 H562 V165" />
          <path className="map-route" d="M505 300 H562 V390" />
          <path className="map-route" d="M417 380 V420" />
          {state.map.maintenanceOpen ? (
            <path className="map-route map-route--maintenance" d="M242 408 H325 V458 H520" />
          ) : null}
        </g>

        <g className="museum-rooms">
          <rect className={`museum-room ${state.playerZone === "gallery" ? "museum-room--selected" : ""}`} x="105" y="85" width="185" height="150" rx="8" />
          <rect className={`museum-room ${state.playerZone === "vault" ? "museum-room--selected" : ""}`} x="562" y="75" width="160" height="180" rx="8" />
          <rect className={`museum-room ${state.playerZone === "vent" ? "museum-room--selected" : ""}`} x="82" y="300" width="160" height="140" rx="8" />
          <rect className={`museum-room ${state.playerZone === "atrium" ? "museum-room--selected" : ""}`} x="335" y="230" width="170" height="150" rx="8" />
          <rect className={`museum-room ${state.playerZone === "lab" ? "museum-room--selected" : ""}`} x="562" y="325" width="160" height="135" rx="8" />
          <rect className={`museum-room museum-room--spine ${state.playerZone === "spine" ? "museum-room--selected" : ""}`} x="330" y="420" width="190" height="75" rx="8" />
        </g>

        <g className="room-details" aria-hidden="true">
          <path d="M129 119H264M129 145H238M129 171H264M129 197H212" />
          <path d="M584 108H700M584 134H665M584 160H700M584 186H652M584 212H700" />
          <path d="M105 338H220M105 365H188M105 392H220" />
          <circle cx="420" cy="304" r="42" />
          <path d="M377 304H463M420 261V347" />
          <path d="M584 358H699M584 385H667M584 412H699" />
          <path d="M355 445H495M355 468H465" />
        </g>

        <g className="room-labels" aria-hidden="true">
          <text x="126" y="113">SCULPTURE</text>
          <text x="126" y="129">GALLERY</text>
          <text x="582" y="103">QUANTUM</text>
          <text x="582" y="119">VAULT</text>
          <text x="103" y="332">VENTILATION</text>
          <text x="103" y="348">NEXUS</text>
          <text x="375" y="293">CENTRAL</text>
          <text x="382" y="309">ATRIUM</text>
          <text x="582" y="353">CONSERVATION</text>
          <text x="582" y="369">LAB</text>
          <text x="352" y="444">MAINTENANCE SPINE</text>
        </g>

        {state.map.vaultLocked ? (
          <g className="vault-lock" filter="url(#red-glow)">
            <path d="M528 266V332" />
            <path d="M540 266V332" />
            <circle cx="534" cy="299" r="9" />
          </g>
        ) : null}

        {state.map.ventBlocked ? (
          <g className="vent-blocked" filter="url(#red-glow)">
            <path d="M82 414H112M120 414H150M158 414H188M196 414H226" />
            <path d="M89 424L111 402M119 424L141 402M149 424L171 402M179 424L201 402" />
          </g>
        ) : null}

        {state.map.laserGridActive ? (
          <g className="laser-grid" filter="url(#red-glow)">
            <path d="M570 258L712 82M591 256L722 114M620 256L722 154M651 256L722 196" />
          </g>
        ) : null}

        <g className="camera-markers" aria-label={`${state.cameras} active cameras`}>
          {CAMERA_POINTS.map((point, index) => {
            const isActive = index < activeCameraCount;
            return (
              <g className={`camera-marker ${isActive ? "camera-marker--active" : "camera-marker--offline"}`} key={`${point.x}-${point.y}`}>
                <circle cx={point.x} cy={point.y} r="8" />
                <path d={`M${point.x - 3} ${point.y}H${point.x + 4}`} />
                <path d={`M${point.x} ${point.y - 3}V${point.y + 3}`} />
              </g>
            );
          })}
        </g>

        <g className="guard-markers" aria-label={`${state.guards} guards active`}>
          {GUARD_POINTS.slice(0, state.guards).map((point, index) => (
            <g className="guard-marker" key={`${point.x}-${point.y}`}>
              <circle cx={point.x} cy={point.y} r="6" />
              <path d={`M${point.x} ${point.y + 7}V${point.y + 15}`} />
              <path d={`M${point.x - 6} ${point.y + 12}H${point.x + 6}`} />
              <circle className="guard-pulse" cx={point.x} cy={point.y} r={13 + index * 2} />
            </g>
          ))}
        </g>

        {state.map.droneActive ? (
          <g className="drone-marker" transform="translate(462 178)" filter="url(#red-glow)">
            <circle r="12" />
            <path d="M-18 0H18M0-18V18M-12-12L12 12M12-12L-12 12" />
            <circle r="3" />
          </g>
        ) : null}

        <g className="artifact-marker" transform="translate(649 183)" filter="url(#cyan-glow)">
          <path d="M0-15L12 0L0 15L-12 0Z" />
          <circle r="4" />
        </g>

        <g className="player-marker" transform={`translate(${player.x} ${player.y})`} filter="url(#cyan-glow)">
          <circle r="12" />
          <circle r="5" />
          <path d="M-20 0H-13M13 0H20M0-20V-13M0 13V20" />
        </g>

        <g className="map-legend" aria-hidden="true">
          <circle cx="70" cy="471" r="4" className="legend-player" />
          <text x="80" y="475">YOU</text>
          <circle cx="136" cy="471" r="4" className="legend-guard" />
          <text x="146" y="475">GUARD</text>
          <path d="M214 467H230" className="legend-maintenance" />
          <text x="238" y="475">ADAPTIVE ROUTE</text>
        </g>
      </svg>

      <div className="zone-hotspots" aria-label="Explore museum zones">
        {ZONES.map((zone) => (
          <button
            className={`zone-hotspot ${state.playerZone === zone.id ? "is-selected" : ""}`}
            type="button"
            onClick={() => onZoneChange(zone.id)}
            aria-label={`Move your focus to ${zone.label}: ${zone.subtitle}`}
            aria-pressed={state.playerZone === zone.id}
            style={zone.hotspot}
            key={zone.id}
          />
        ))}
      </div>

      {state.phase === "adapting" ? (
        <div className="adapt-scanner" role="status">
          <span className="scanner-line" aria-hidden="true" />
          <span className="adapt-orb" aria-hidden="true">
            <BrainCircuit size={25} />
          </span>
          <strong>BUILDING IS RECOMPOSING</strong>
          <small>Reading your entire intrusion pattern…</small>
        </div>
      ) : null}
    </div>
  );
}

function ResponsePanel({ response }: { response: BuildingResponse | null }) {
  if (response === null) {
    return (
      <div className="response-panel response-panel--empty">
        <div className="response-signal" aria-hidden="true">
          <BrainCircuit size={19} />
        </div>
        <div>
          <span className="eyebrow">BUILDING INTENT</span>
          <strong>Waiting for a player action</strong>
          <p>Your next move will become data the museum can use against you.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="response-panel response-panel--resolved">
      <div className="response-header">
        <div>
          <span className="eyebrow">GENERATED RESPONSE</span>
          <h2>{response.title}</h2>
        </div>
        <Sparkles size={19} aria-hidden="true" />
      </div>
      <p className="response-narrative">{response.narrative}</p>
      <div className="response-changes">
        {response.changes.map((change) => {
          const Icon = change.icon;
          return (
            <div className={`response-change response-change--${change.tone}`} key={change.label}>
              <span className="response-change-icon" aria-hidden="true">
                <Icon size={15} />
              </span>
              <span>
                <strong>{change.label}</strong>
                <small>{change.detail}</small>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HeistConsole() {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const [isLiveWorldOpen, setIsLiveWorldOpen] = useState(false);
  const adaptTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedZone = getZone(state.playerZone);
  const isAdapting = state.phase === "adapting";

  useEffect(() => {
    return () => {
      if (adaptTimer.current !== null) {
        clearTimeout(adaptTimer.current);
      }
    };
  }, []);

  function handleAdapt() {
    if (state.lastAction === null || isAdapting) {
      return;
    }

    dispatch({ type: "adapt-start" });
    adaptTimer.current = setTimeout(() => {
      dispatch({ type: "adapt-complete" });
      adaptTimer.current = null;
    }, 1180);
  }

  function handleReset() {
    if (adaptTimer.current !== null) {
      clearTimeout(adaptTimer.current);
      adaptTimer.current = null;
    }
    dispatch({ type: "reset" });
  }

  return (
    <main className="heist-shell">
      <div className="ambient ambient--cyan" aria-hidden="true" />
      <div className="ambient ambient--red" aria-hidden="true" />

      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={20} strokeWidth={1.8} />
          </span>
          <div>
            <p className="brand-eyebrow">WORLD-MODEL HEIST / 01</p>
            <h1>THE IMPOSSIBLE HEIST</h1>
          </div>
        </div>
        <div className="topbar-center">
          <span>THE BUILDING LEARNS HOW YOU THINK.</span>
        </div>
        <div className="topbar-status">
          <span className="live-pill">
            <span className="live-dot" />
            WORLD ONLINE
          </span>
          <span className="turn-pill">TURN {String(state.turn).padStart(2, "0")}</span>
        </div>
      </header>

      <section className="mission-strip" aria-label="Mission context">
        <div className="mission-primary">
          <span className="strip-label">LIVE WORLD</span>
          <strong>VESPER MUSEUM / INTRUSION IN PROGRESS</strong>
        </div>
        <div className="mission-location">
          <MapPin size={15} aria-hidden="true" />
          <span>{selectedZone.label}</span>
          <small>{selectedZone.subtitle}</small>
        </div>
        <div className="mission-status">
          <Activity size={15} aria-hidden="true" />
          <span>{state.phase === "adapting" ? "BUILDING THINKING" : "STATE SYNCHRONIZED"}</span>
        </div>
      </section>

      <WorkflowBanner state={state} />

      <div className="console-grid">
        <aside className="panel memory-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">CAUSAL LOG</span>
              <h2>WORLD MEMORY</h2>
            </div>
            <Radio size={18} aria-hidden="true" />
          </div>

          <div className="memory-copy">
            <p>Everything you do becomes a new assumption the museum can act on.</p>
          </div>

          <ol className="memory-list">
            {state.memory.slice(-7).map((entry, index) => (
              <li className={`memory-entry memory-entry--${entry.tone}`} key={`${entry.id}-${index}`}>
                <span className="memory-node" aria-hidden="true" />
                <div>
                  <div className="memory-meta">
                    <strong>{entry.label}</strong>
                    <time>{entry.time}</time>
                  </div>
                  <p>{entry.detail}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="memory-footer">
            <span className="memory-footer-icon" aria-hidden="true">
              <BrainCircuit size={16} />
            </span>
            <span>THE WORLD REMEMBERS<br />MORE THAN THE PLAYER CAN SEE.</span>
          </div>
        </aside>

        <section className="live-world-panel">
          <div className="world-panel-header">
            <div>
              <span className="eyebrow">LIVE WORLD / ADAPTIVE BLUEPRINT</span>
              <h2>VESPER MUSEUM</h2>
            </div>
            <div className="world-key">
              <span><i className="key-dot key-dot--cyan" /> YOU</span>
              <span><i className="key-dot key-dot--red" /> THREAT</span>
              <span><i className="key-line" /> NEW PATH</span>
            </div>
          </div>

          <MuseumMap state={state} onZoneChange={(zone) => dispatch({ type: "select-zone", zone })} />

          <ResponsePanel response={state.response} />
        </section>

        <aside className="panel telemetry-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">READING THE ROOM</span>
              <h2>LIVE STATE</h2>
            </div>
            <Gauge size={18} aria-hidden="true" />
          </div>

          <div className="security-orb" data-threat={state.security > 75 ? "high" : "elevated"}>
            <span className="orb-ring orb-ring--outer" aria-hidden="true" />
            <span className="orb-ring orb-ring--inner" aria-hidden="true" />
            <span className="orb-caption">SECURITY</span>
            <strong>{state.security}<small>%</small></strong>
            <span className="orb-subtitle">{state.security > 75 ? "COUNTERMEASURES" : "ELEVATED"}</span>
          </div>

          <div className="stat-list">
            <StatRow
              icon={Camera}
              label="CAMERAS"
              value={`${state.cameras} ACTIVE`}
              description={state.cameras < 4 ? "Some feeds are dark." : "All eyes are awake."}
              tone={state.cameras < 4 ? "cyan" : "default"}
              progress={state.cameras * 25}
            />
            <StatRow
              icon={ShieldAlert}
              label="ALARM"
              value={state.alarm ? "ON" : "OFF"}
              description={state.alarm ? "Response protocol engaged." : "No intrusion confirmed."}
              tone={state.alarm ? "warning" : "cyan"}
            />
            <StatRow
              icon={Crosshair}
              label="GUARDS"
              value={`${state.guards} ACTIVE`}
              description="Searching live patrol geometry."
              tone="default"
            />
            <StatRow
              icon={MapPin}
              label="ESCAPE ROUTES"
              value={`${state.escapeRoutes}`}
              description="Paths that remain possible."
              tone={state.escapeRoutes <= 2 ? "warning" : "gold"}
            />
          </div>
        </aside>

        <section className="panel actions-panel">
          <div className="actions-panel-header">
            <div>
              <span className="eyebrow">INPUT TO THE WORLD MODEL</span>
              <h2>ACTIONS</h2>
            </div>
            <button className="reset-button" type="button" onClick={handleReset} aria-label="Reset the heist simulation">
              <RotateCcw size={14} aria-hidden="true" />
              RESET
            </button>
          </div>

          <div className="action-grid">
            {ACTIONS.map((action) => (
              <ActionButton
                action={action}
                active={state.lastAction === action.id}
                disabled={isAdapting}
                onClick={() => dispatch({ type: "perform", action: action.id })}
                key={action.id}
              />
            ))}
          </div>

          <div className="delta-block">
            <div className="delta-heading">
              <span>IMMEDIATE STATE DELTA</span>
              {state.lastAction !== null ? <span className="delta-action">{state.lastAction.toUpperCase()}</span> : null}
            </div>
            <DeltaList deltas={state.actionDelta} />
          </div>

          <button
            className={`adapt-button ${state.phase === "ready" ? "adapt-button--ready" : ""}`}
            type="button"
            onClick={handleAdapt}
            disabled={state.lastAction === null || isAdapting}
          >
            <span className="adapt-button-icon" aria-hidden="true">
              {isAdapting ? <ScanLine size={20} /> : <BrainCircuit size={20} />}
            </span>
            <span>
              <strong>{isAdapting ? "THE WORLD IS ADAPTING" : "ADAPT THE BUILDING"}</strong>
              <small>{state.lastAction === null ? "Choose a tactic first" : "Let the museum respond to your entire history"}</small>
            </span>
            <ArrowUpRight size={18} aria-hidden="true" />
          </button>
        </section>

        <aside className="model-note" aria-label="World model status">
          <div className="model-note-icon" aria-hidden="true">
            <Sparkles size={16} />
          </div>
          <div>
            <span>HAPPY OYSTER / REACTOR</span>
            <p>The local simulation is ready. Open a live generated museum with your server-side <code>REACTOR_API_KEY</code>.</p>
            <button className="live-world-button" type="button" onClick={() => setIsLiveWorldOpen(true)}>
              OPEN LIVE WORLD <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>

      {isLiveWorldOpen ? (
        <div className="reactor-modal" role="dialog" aria-modal="true" aria-label="Happy Oyster live world">
          <div className="reactor-modal-backdrop" onClick={() => setIsLiveWorldOpen(false)} aria-hidden="true" />
          <div className="reactor-modal-content">
            <ReactorWorld prompt={buildReactorPrompt(state)} onClose={() => setIsLiveWorldOpen(false)} />
          </div>
        </div>
      ) : null}

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {state.liveMessage}
      </p>
    </main>
  );
}
