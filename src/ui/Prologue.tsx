import { fullThrustBrakingHeight, quietDescentRate } from '../game/descentPlayback';
import { surfaceTexture } from '../render/materials';
import { hopContext, landingQuality, recordHandling } from '../game/handlingRecords';
import { hopThrustScale } from '../engine/hopFuel';
import { finishSurfaceHop, hopFuelSpent } from '../game/surfaceHop';
import type { HopSnapshot } from '../game/surfaceMissions';
// The opening: the ship tumbles out of a failed fold, the controls come back,
// the player stops the spin, burns to fall on purpose, rides the entry
// corridor and flies the descent to a landing site of their choice — which
// becomes the camp. The prologue can't kill you: ECHO takes over before a
// crash. See docs/DESIGN-V2.md §9.1 and docs/STORY.md §5.1.

import { useEffect, useMemo, useRef, useState } from 'react';
import { descentHandoff, entryCondition, entryGuidance, entryLoads, ENTRY_HEAT_LIMIT, stepEntry, type EntryState } from '../engine/entry';
import { arrivalPlanet, arrivalProgress } from '../game/arrivalFlight';
import { clock } from '../game/clock';
import { descentParameters, destinationTerrain, landingPrecision, touchdownCoordinate } from '../game/arrivalSites';
import { moveAlongMeridian, siteLocation } from '../engine/flightSites';
import { flightAtmosphere } from '../engine/atmosphere';
import { angleDifference, attitudeHoldTurn, DEORBIT_RETROGRADE, descentRetrograde, MIN_RETROGRADE_SPEED, type AttitudeHold, type RetrogradeIssue } from '../engine/attitude';
import { DEG } from '../engine/constants';
import {
  chuteAvailable,
  deployChute,
  dynPressure,
  judgeTouchdown,
  makeTerrain,
  siteAt,
  stepDescent,
  type DescentParams,
  type DescentState,
  type SiteKind,
} from '../engine/descent';
import { surfaceGravity } from '../engine/measure';
import { G } from '../engine/constants';
import { makeRng } from '../engine/rng';
import { pausePrologueScore, prologueCue, setRumble, setThrusters, sfx, stopPrologueScore, stopRumble } from '../game/audio';
import type { ScoreCue } from '../game/prologueScore';
import { modeOf } from '../game/modes';
import { currentWorld } from '../game/sim';
import { useGame, type CampInfo } from '../game/store';
import { FlightAssistDialog, FlightButton, FlightThrottle, FlightToolbar, useFlightControls } from './common/FlightControls';
import { readFlightScene, useFlightDeckLayout } from './common/useFlightDeckLayout';
import { FlightReadings } from './launch/FlightReadings';
import { surfaceLightingAt } from '../render/lighting';
import { destinationSystem } from '../engine/flightSites';
import './launch/flightVisual.css';
import { AttitudeIndicator } from './common/AttitudeIndicator';
import { AttitudeGuide, holdExplanation } from './common/AttitudeGuide';
import { Modal } from './common/widgets';
import { flightSensitivity } from '../game/flightInput';
import { completeManualFlight, flightAttitudePolicy, manualFlightRequired, markFlightAssisted } from '../game/piloting';
import { leaveFlightPractice, startFlightPractice } from './common/flightPractice';
import { recordTraining } from '../game/training';
import { CanvasView } from './common/CanvasView';
import { drawStarship } from '../render/ship';
import { hopEstimate, hopPilot, type HopPhase } from '../engine/hop';
import { beginPlay } from './Intro';
import { unlockLog } from '../game/story';
import { chapterOf } from '../game/campaign';
import { campDistances, STRIP, terrainFor } from '../game/surface';
import { surveyLandingSites, type LandingSite } from '../engine/landingScan';
import { LandingScan, landingSiteName } from './common/LandingScan';
import { Blackout, COLD, ColdOpen, DayOne, drawFold } from './prologue/Cinematic';
import { OpeningHud } from './prologue/OpeningHud';
import { CabinHud } from './prologue/CabinHud';
import { drawWake2D } from './prologue/wake2d';
import { DARK, newWake, stepWake, wakeThrust, type WakeState } from '../game/wakeCabin';
import type { PrologueScene3D } from '../render3d/PrologueScene3D';
import type { LandingScene3D } from '../render3d/LandingScene3D';
import { milkyWay, starCatalog } from '../engine/sky';
import { presentation } from '../game/accessibility';

/** 3D for the opening: WebGL2 on a capable device, or forced with ?3d=1 / disabled with ?3d=0. */
function want3D() {
  try {
    const q = new URLSearchParams(location.search).get('3d');
    if (q === '0') return false;
    const c = document.createElement('canvas');
    if (!c.getContext('webgl2')) return false;
    if (q === '1') return true;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    return (navigator.hardwareConcurrency ?? 4) >= 4 && mem >= 3;
  } catch { return false; }
}
/** Phones and small laptops get the lighter 3D scenes unless the player asks for high quality. */
const lightGraphics = () => presentation.quality === 'low' || (presentation.quality !== 'high'
  && (window.matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 4) <= 4));
import './prologue/cinematic.css';

/** The playable cabin is the opening; ?opening=old brings back the spin and burn controls. */
const wantCabin = () => { try { return new URLSearchParams(location.search).get('opening') !== 'old'; } catch { return true; } };

type Stage = 'cabin' | 'tumble' | 'stabilize' | 'deorbit' | 'entry' | 'descent' | 'landed';

const SITE_TEXT: Record<SiteKind, string> = {
  flat: 'A flat plain. Easy ground for the camp and the rover.',
  hill: 'The foot of the hill. The climb to measure the planet starts at the door.',
  ice: 'Beside the ice field. Water — and later, air and fuel.',
  rough: 'Rough, rocky ground. Not pretty, but we’re down.',
};

const ENTRY_TOP = 120_000;
/** Opening: the landing after entry plays by itself in this many seconds. */
const AUTO_LAND = 9;
/** Seconds after touchdown when "Day 1" shows and when the camp choice appears. The 3D landing first opens the door. */
const AFTER_2D = { day: 7.4, panel: 10.9 }, AFTER_3D = { day: 14.6, panel: 18.1 }, DOOR_OPENS = 7.1;
/** Opening landing starts this high, just under the cloud base the entry ended in. */
const AUTO_LAND_FROM = 300;
/** 0..1 over the last tenth of entry (about 3 s): shield away, turn upright, engine on, into cloud. */
const outroOf = (alt: number) => Math.max(0, Math.min(1, (0.1 - (alt - ENTRY_BOTTOM) / (ENTRY_TOP - ENTRY_BOTTOM)) / 0.1));
const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** A cloud layer drawn over the 3D view. Density 1 fills the screen; scroll moves it up as we descend. */
function drawCloud(ctx: CanvasRenderingContext2D, w: number, h: number, density: number, scroll: number) {
  if (density <= 0.002) return;
  const m = Math.max(w, h);
  ctx.fillStyle = `rgba(230,189,142,${(0.96 * Math.pow(density, 1.6)).toFixed(3)})`;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const r1 = Math.sin(i * 12.9898) * 43758.5453, r2 = Math.sin(i * 78.233) * 12345.678, r3 = Math.sin(i * 39.425) * 24634.6345;
    const fx = r1 - Math.floor(r1), fy = r2 - Math.floor(r2), fr = r3 - Math.floor(r3);
    const speed = 0.6 + fr * 0.9;
    const y = ((fy - scroll * 0.35 * speed) % 1.6 + 1.6) % 1.6 - 0.3;
    const x = ((fx - scroll * 0.05 * speed) % 1.2 + 1.2) % 1.2 - 0.1;
    const r = m * (0.18 + fr * 0.32);
    const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, r);
    const tone = i % 3 === 0 ? '205,160,118' : '246,220,186';
    g.addColorStop(0, `rgba(${tone},${(0.55 * density).toFixed(3)})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x * w - r, y * h - r, 2 * r, 2 * r);
  }
}
const ENTRY_BOTTOM = 11_000;
const CORRIDOR: [number, number] = [-7.5, -3]; // flight-path angle, degrees
const RETROGRADE_ISSUE: Record<RetrogradeIssue, string> = {
  'low-speed': `speed below ${MIN_RETROGRADE_SPEED} m/s`,
  'out-of-range': 'target beyond steering range',
};

interface Sim {
  stage: Stage;
  stageT: number;
  // Space stages
  ang: number; // ship attitude, rad (0 = nose up)
  spin: number; // rad/s
  hold: AttitudeHold;
  appliedTurn: number;
  calm: number; // seconds the spin has been small
  burn: number; // 0..1 deorbit burn progress
  // Entry
  alt: number;
  gamma: number; // degrees
  heat: number; // 0..100
  shieldHurt: boolean;
  entry?: EntryState;
  // Descent
  d: DescentState;
  rescued: boolean;
  said: Set<string>;
  dust: { x: number; y: number; vx: number; vy: number; life: number }[];
  /** Entry sparks (screen space), the dropped heat shield (world), and a camera jolt 0..1. */
  sparks: { x: number; y: number; vx: number; vy: number; life: number; rel?: boolean }[];
  shieldDrop: { x: number; y: number; vx: number; vy: number; rot: number } | null;
  shake: number;
  /** A hop has left the ground (until then, touching it isn't a landing). */
  launched: boolean;
  /** Last engine throttle (for the flame), and ECHO flying the hop. */
  thr: number;
  echoFly: boolean;
  pilot: { phase: HopPhase; n: number };
  /** Emergency fuel ECHO added during a rescue (m/s). */
  reserve: number;
  result: { touch: 'clean' | 'rough' | 'rescued'; site: SiteKind } | null;
  /** Opening only: seconds into the cold open (absent once it has played). */
  cold?: number;
  /** Opening only: the playable cabin, and then ECHO flying the burn by itself. */
  wake?: WakeState;
  auto?: boolean;
  /** Opening only: ECHO lines waiting for their moment, timed in stage seconds. */
  queue?: { at: number; text: string }[];
  /** Opening only: radio blackout during entry. */
  blackout?: boolean;
  /** Opening only: the descent is running as a time-lapse. */
  timelapse?: boolean;
  /** Opening only: seconds the time-lapse has been running (the label waits so taps don't flicker it). */
  tl?: number;
  /** Opening only: seconds without steering input (stabilize hints). */
  idle?: number;
  /** Opening only: the pre-touchdown silence is on. */
  hush?: boolean;
  /** Opening only: the blackout power choice (asked at `askedAt` stage seconds). */
  power?: { askedAt: number; picked?: 'computer' | 'pods'; pickedAt?: number };
}

export function Prologue({ arrival = false, hop = false }: { arrival?: boolean; hop?: boolean }) {
  const s = useGame();
  const { system: sys } = currentWorld();
  const mode = modeOf(s.settings.difficulty);
  const route = arrival ? s.outcome?.approach?.route : undefined;
  const entryPlanet = useMemo(() => arrivalPlanet(sys), [sys]);
  const mars = !!sys.features.real && !arrival;
  const returningHome = arrival && !!sys.features.real;
  const manualRequired = arrival && manualFlightRequired(s);
  const attitudePolicy = flightAttitudePolicy(s);
  const reducedMotion = s.accessibility.reducedMotion || s.accessibility.reducedFlicker || (s.settings.flightReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [assistDialog, setAssistDialog] = useState(false);
  const [skipArm, setSkipArm] = useState(false);
  const [viewOptions, setViewOptions] = useState(false);
  const [holdHelp, setHoldHelp] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [flags, setFlags] = useState(true);
  const [lights, setLights] = useState(false);
  const assist = mode.landingAssist || s.tutorial.active;
  // Arrival at the blue planet uses its own gravity and a terrain around the beacon.
  const g = arrival ? (G * sys.target.mass) / sys.target.radius ** 2 : surfaceGravity(sys);
  const terrain = useMemo(() => {
    if (hop) return terrainFor(sys);
    if (!arrival) return makeTerrain(sys.seed, sys.hillHeight);
    return destinationTerrain(sys);
  }, [sys, arrival, hop]);
  const params: DescentParams = useMemo(
    () => (route ? descentParameters(sys, assist) : {
      g,
      ...flightAtmosphere(!!sys.features.real, arrival),
      thrust: 2.6 * g * (hop && s.hop?.fuelLoad ? hopThrustScale(s.hop.fuelLoad.dryMass) : hop && s.hop?.carriedRover ? .88 : 1),
      bodyCdA: 0.0025,
      chuteCdA: 0.1,
      // The chute tears above a share of the falling ship's terminal pressure g/CdA: never at
      // terminal speed with assist, but in the hard modes you must burn to slow down first.
      chuteMaxQ: ((assist ? 1.6 : 0.8) * g) / 0.0025,
      ...(mars && { chuteMaxSpeed: 365 }),
      turnAccel: 1.4,
      assist,
    }),
    [g, assist, sys, arrival, route, hop, s.hop?.carriedRover, s.hop?.fuelLoad?.dryMass],
  );
  const manualParams = useMemo(() => ({ ...params, assist: false }), [params]);
  const stars = useMemo(() => {
    const r = makeRng(sys.seed ^ 0x77);
    const tints = ['rgba(255,255,255,A)', 'rgba(255,255,255,A)', 'rgba(255,255,255,A)', 'rgba(190,215,255,A)', 'rgba(255,222,190,A)'];
    return Array.from({ length: 320 }, () => ({ x: r.next(), y: r.next(), b: 0.25 + r.next() * 0.75, c: tints[Math.floor(r.next() * tints.length)] }));
  }, [sys]);
  // Seeded scenery: nebula wash, the planet's colours and markings, distant ridges, clouds.
  const scenery = useMemo(() => {
    const r = makeRng(sys.seed ^ 0x5ce);
    const planet: [string, string, string] = sys.features.real
      ? ['#d0875a', '#9a4f2c', '#2a140c']
      : sys.features.locked
        ? ['#9a6a58', '#5a3a32', '#1a100e']
        : ['#a8916a', '#6b5a42', '#1d1a14'];
    // Surface markings: long faint streaks near the limb (foreshortened), and small craters.
    const marks = Array.from({ length: 70 }, () => {
      const crater = r.next() < 0.35;
      const rx = crater ? r.range(0.004, 0.012) : r.range(0.01, 0.06);
      return {
        x: r.range(-0.55, 0.55),
        y: r.range(0, 1),
        rx,
        ry: crater ? rx * 0.35 : r.range(0.002, 0.008),
        rot: crater ? 0 : r.range(-0.25, 0.25),
        c: crater ? 'rgba(25,18,12,0.22)' : r.next() < 0.5 ? 'rgba(40,30,20,0.13)' : 'rgba(255,240,215,0.08)',
      };
    });
    const nebula = [
      { x: r.range(0.55, 0.95), y: r.range(0.05, 0.35), r: r.range(0.25, 0.4), c: 'rgba(120,70,160,0.10)' },
      { x: r.range(0.2, 0.6), y: r.range(0.0, 0.25), r: r.range(0.2, 0.35), c: 'rgba(60,130,170,0.08)' },
    ];
    const ridge = (base: number, amp: number, par: number, c: string) => ({
      base,
      par,
      c,
      h: Array.from({ length: 4 }, (_, i) => ({ a: amp / (i + 1), k: 1 + i * 1.7 + r.next(), p: r.range(0, 6.28) })),
    });
    const ridges = arrival
      ? [ridge(46, 22, 0.05, 'rgba(120,160,190,0.55)'), ridge(22, 14, 0.12, 'rgba(80,120,110,0.75)')]
      : mars ? [ridge(52, 26, 0.05, 'rgba(137,79,51,0.66)'), ridge(24, 16, 0.12, 'rgba(86,52,40,0.85)')]
        : [ridge(52, 26, 0.05, 'rgba(150,130,140,0.5)'), ridge(24, 16, 0.12, 'rgba(110,88,70,0.8)')];
    const clouds = Array.from({ length: mars ? 0 : 14 }, () => ({ x: r.range(-9000, 9000), y: r.range(1800, 6500), w: r.range(400, 1400) }));
    return { planet, marks, nebula, ridges, clouds };
  }, [sys, arrival, mars]);

  // Later chapters arrive by a (mostly) controlled fold: no tumble.
  const later = s.chapter > 1 && !arrival && !hop;
  const opening = !later && !arrival && !hop && !s.settings.flightPractice;
  const cabinStart = useMemo(() => opening && wantCabin(), [opening]);
  const cabinInput = useRef({ hold: false, call: false });
  const host3d = useRef<HTMLDivElement>(null);
  const scene3d = useRef<PrologueScene3D | null>(null);
  const descent3d = useRef<LandingScene3D | null>(null);
  const [lost3d, setLost3d] = useState(false);
  const use3D = useMemo(() => opening && want3D(), [opening]) && !lost3d;
  const drop3D = () => { scene3d.current?.dispose(); scene3d.current = null; descent3d.current?.dispose(); descent3d.current = null; setLost3d(true); };
  useEffect(() => {
    if (!use3D || !host3d.current) return;
    let live = true;
    void import('../render3d/PrologueScene3D').then(({ PrologueScene3D }) => {
      if (!live || !host3d.current) return;
      try {
        scene3d.current = new PrologueScene3D(host3d.current, {
          planet: scenery.planet, air: mars ? '#e39a72' : '#78b8ff', airStrength: mars ? 0.8 : 1.15,
          stars: starCatalog(sys.seed, 2600), milky: milkyWay(sys.seed), seed: sys.seed, reducedMotion, low: lightGraphics(), onLost: () => setTimeout(drop3D),
        });
        if (sim.current.stage === 'cabin' || (cabinStart && sim.current.cold !== undefined)) scene3d.current.prepareWake();
      } catch { scene3d.current = null; }
    });
    return () => { live = false; scene3d.current?.dispose(); scene3d.current = null; };
  }, [use3D]); // eslint-disable-line react-hooks/exhaustive-deps
  const recoveredControls = !hop ? s.runtimeSnapshots?.[s.phase] as { risk?: number; gaveControl?: boolean; scan?: { fromX: number; sites: LandingSite[] } | null; waypoint?: LandingSite | null; line?: string } | undefined : undefined;
  const [scan, setScan] = useState<{ fromX: number; sites: LandingSite[] } | null>(recoveredControls?.scan ?? null);
  const [waypoint, setWaypoint] = useState<LandingSite | null>(recoveredControls?.waypoint ?? null);
  const scanToggle = useRef<HTMLButtonElement>(null);
  const scanPanel = useRef<HTMLElement>(null);
  const hopTo = hop ? (s.hop?.toX ?? 0) : 0;
  const hopFrom = hop ? (s.hop?.fromX ?? s.camp?.x ?? 0) : 0;
  const restoredHop = hop ? s.hop?.snapshot : undefined;
  const [echoFly, setEchoFly] = useState(restoredHop?.echoActive ?? restoredHop?.echoed ?? (s.runtimeSnapshots?.[s.phase] as Sim | undefined)?.echoFly ?? false);
  const [showGhost, setShowGhost] = useState(false);
  const risk = useRef(recoveredControls?.risk ?? 0);
  const gaveControl = useRef(restoredHop?.echoed ?? recoveredControls?.gaveControl ?? false);
  const trace = useRef<HopSnapshot['trace']>(restoredHop?.trace ?? []);
  const hopGhost = s.surface.hopHistory?.filter(record => record.precision !== undefined && record.trace.length > 2 &&
    record.context === hopContext(s,clock.t) && Math.abs(record.from - hopFrom) < 1 && Math.abs(record.to - hopTo) < 1).sort((a,b)=>(a.precision!-b.precision!)||a.spent-b.spent)[0];
  const hopProfile = useMemo(() => hop ? hopEstimate(params, Math.abs(hopTo - hopFrom)) : null, [params, hop, hopTo, hopFrom]);
  const hopStartedAt = useRef<number | null>(restoredHop?.start ?? null);
  const savedFlight = !hop ? s.runtimeSnapshots?.[s.phase] as (Omit<Sim, 'said'> & { said: string[] }) | undefined : undefined;
  const sim = useRef<Sim>(savedFlight ? { ...savedFlight, said: new Set(savedFlight.said), thr: 0, appliedTurn: 0 } : {
    stage: restoredHop?.result ? 'landed' : hop ? 'descent' : arrival ? 'entry' : later ? 'deorbit' : 'tumble',
    stageT: 0,
    ang: later ? 0.3 : 0.4,
    spin: later ? 0 : 1.9,
    hold: hop ? attitudePolicy.descent : later ? attitudePolicy.alignment : 'off',
    appliedTurn: 0,
    calm: 0,
    burn: 0,
    alt: route?.start.altitude ?? ENTRY_TOP,
    gamma: route ? Math.atan2(route.start.radial, route.start.tangential) / DEG : -4.5,
    entry: route && { ...route.start },
    heat: 0,
    shieldHurt: false,
    // A hop starts on the ground at camp, with the hop budget in the tank and no parachute.
    d: restoredHop?.descent ?? (hop
      ? { x: hopFrom, y: terrain.height(hopFrom), vx: 0, vy: 0, th: 0, om: 0, fuel: s.hop?.budget ?? mode.landingDv, chute: 'cut', t: 0 }
      : { x: -3500, y: 8000, vx: 120, vy: -100, th: 0, om: 0, fuel: mode.landingDv, chute: 'stowed', t: 0 }),
    rescued: restoredHop?.rescued ?? false,
    said: new Set(),
    dust: [],
    sparks: [],
    shieldDrop: null,
    shake: 0,
    launched: restoredHop?.launched ?? !hop,
    thr: 0,
    echoFly: restoredHop?.echoActive ?? restoredHop?.echoed ?? false,
    reserve: restoredHop?.reserve ?? 0,
    pilot: restoredHop?.pilot ?? { phase: 'lift', n: 0 },
    result: restoredHop?.result ?? null,
    ...(!later && !arrival && !hop && !s.settings.flightPractice && { cold: 0 }),
  });
  const recoveredUi = useRef<{ scan: typeof scan; waypoint: typeof waypoint; line?: string }>({ scan, waypoint }); recoveredUi.current = { ...recoveredUi.current, scan, waypoint };
  useEffect(() => {
    if (hop) return;
    const phase = useGame.getState().phase;
    const save = () => {
      const g = useGame.getState();
      if (g.phase !== phase) return;
      const value = JSON.parse(JSON.stringify({ ...sim.current, said: [...sim.current.said], thr: 0, appliedTurn: 0, risk: risk.current, gaveControl: gaveControl.current, ...recoveredUi.current }));
      g.set({ runtimeSnapshots: { ...g.runtimeSnapshots, [phase]: value } });
    };
    const timer = setInterval(save, 500);
    window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', save);
    return () => { clearInterval(timer); window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); };
  }, [hop]);
  const [stage, setStage] = useState<Stage>(sim.current.stage);
  // The opening builds its landing scene during entry, off screen, so the cut is instant.
  const ground3d = stage === 'descent' || stage === 'landed' || (opening && stage === 'entry');
  useEffect(() => {
    if (!use3D || !ground3d || !host3d.current || descent3d.current) return;
    let live = true;
    void import('../render3d/LandingScene3D').then(({ LandingScene3D }) => {
      if (!live || !host3d.current || descent3d.current) return;
      if (sim.current.stage !== 'entry') { scene3d.current?.dispose(); scene3d.current = null; }
      try {
        descent3d.current = new LandingScene3D(host3d.current, {
          height: (x: number) => terrain.height(x), mars, seed: sys.seed, reducedMotion,
          low: lightGraphics(), onLost: () => setTimeout(drop3D),
        });
        if (sim.current.stage === 'entry') {
          descent3d.current.renderer.domElement.style.display = 'none';
          const plain = terrain.features.find((q) => q.kind === 'flat');
          descent3d.current.warm(plain ? plain.x0 + 600 : sim.current.d.x);
        }
      } catch { descent3d.current = null; }
    });
    return () => { live = false; };
  }, [use3D, ground3d]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { descent3d.current?.dispose(); descent3d.current = null; }, []);
  const coastRequest=useRef(false);
  const [coast,setCoast]=useState(false);
  const setCoastPlayback=(value:boolean)=>{coastRequest.current=value;setCoast(value);};
  const deck = useFlightDeckLayout(stage);
  const lightView = arrival ? destinationSystem(sys) : sys;
  const lightSite = arrival ? s.outcome?.approach?.pad?.coordinate ?? lightView.site : sys.site;
  const sceneLighting = useMemo(() => surfaceLightingAt(lightView,clock.t,lightSite,Math.PI/2,arrival),[sys,arrival,lightSite,clock.t]);
  const [attitude, setAttitude] = useState<{ hold: AttitudeHold; retrogradeDrop: RetrogradeIssue | null }>({ hold: sim.current.hold, retrogradeDrop: null });
  const manualThrottle = stage === 'descent' && !echoFly && !sim.current.rescued;
  const controls = useFlightControls({
    onChute: chute,
    initiallyPaused: !!savedFlight || manualRequired || !!s.settings.flightPractice || !!route || !!restoredHop?.launched,
    thrustControl: stage === 'deorbit' ? 'burn' : manualThrottle ? 'throttle' : 'off',
  });
  const { input } = controls;
  const [line, setLine] = useState(
    hop
      ? 'On the pad. Select Full to lift off, lean towards the blue flag, then Cut to coast. Ease the throttle for touchdown. You pay for the fuel you burn.'
      : arrival
      ? 'Entry interface at the blue planet. Same rules as before: keep the flight-path angle in the green corridor. The beacon is on flat ground ahead.'
      : mars
      ? 'That’s Mars below us. Line up with the green retrograde marker and burn. The thin air will help slow us, then we finish on the engine.'
      : later
      ? 'Fold exit — controlled, this time. Mostly. New star, new planets, and we’re falling toward the nearest one. Turn the nose to the green retrograde marker and burn.'
      : recoveredControls?.line ?? 'Attitude control is down. Restarting it. Hold on.',
  );
  recoveredUi.current.line = line;
  const [hud, setHud] = useState({ alt: 0, vs: 0, hs: 0, tilt: 0, fuel: 1, chute: 'stowed' as DescentState['chute'], site: 'rough' as SiteKind, q: 0, x: 1, heat: 0, gamma: 0, cold: sim.current.cold ?? -1, st: 0, blackout: false, timelapse: false, shake: 0, asking: -1, power: '' as '' | 'computer' | 'pods', wake: { phase: 'dark' as WakeState['phase'], t: 0, pull: 0, calls: [] as number[] } });

  const closeScan = () => {
    setScan(null);
    if (opening) controls.pause(false);
    scanToggle.current?.focus({ preventScroll: true });
  };
  const openScan = () => {
    const ship = sim.current.d;
    if (opening) controls.pause(true);
    setScan({ fromX: ship.x, sites: surveyLandingSites(params, ship, terrain, flightSensitivity(s.settings.flightSensitivity)) });
  };
  useEffect(() => {
    if (scan) scanPanel.current?.focus({ preventScroll: true });
  }, [scan]);

  const say = (id: string, text: string) => {
    if (sim.current.said.has(id)) return;
    sim.current.said.add(id);
    setLine(text);
  };
  /** Opening: line up ECHO's next few sentences, timed from the current stage start. */
  const queueLines = (lines: [number, string][]) => {
    sim.current.queue = lines.map(([at, text]) => ({ at, text }));
  };
  /** Opening: jump past the landing shots, first to touchdown, then to the camp choice. */
  const after = () => (descent3d.current ? AFTER_3D : AFTER_2D);
  const skipLanding = () => {
    const S = sim.current;
    if (S.stage === 'descent' && S.stageT < AUTO_LAND) { S.stageT = AUTO_LAND; S.thr = 0; S.d = { ...S.d, y: terrain.height(S.d.x) + 0.3, vy: -1.5 }; }
    else if (S.stage === 'landed') { S.queue = []; S.stageT = Math.max(S.stageT, after().panel); }
  };
  const endCold = () => {
    const S = sim.current;
    if (S.cold === undefined) return;
    S.cold = undefined;
    S.said.add('cold-flash');
    S.stageT = 0;
    if (cabinStart) {
      S.wake = newWake(); S.shake = 0; setLine('');
      goStage('cabin');
      setHud((h) => ({ ...h, cold: -1, wake: { phase: 'dark', t: 0, pull: 0, calls: [] } }));
      return;
    }
    S.shake = Math.max(S.shake, 0.3);
    setLine('Attitude control is down. Restarting it. Hold on.');
    setHud((h) => ({ ...h, cold: -1 }));
  };
  /** Blackout power choice: changes how entry flies; saved as a shared choice, no budget effect. */
  const choosePower = (picked: 'computer' | 'pods', timedOut = false) => {
    const S = sim.current;
    if (!S.power || S.power.picked) return;
    S.power.picked = picked;
    S.power.pickedAt = S.stageT;
    sfx('click');
    setLine(timedOut ? 'No answer. Keeping the computer. Done.' : 'Done.');
    const n = useGame.getState().narrative;
    useGame.setState({ narrative: { ...n, choices: { ...n.choices, blackoutPower: picked } } });
    setHud((h) => ({ ...h, asking: -1, power: picked }));
  };
  const applyAttitudeHold = (hold: AttitudeHold, retrogradeDrop: RetrogradeIssue | null = null) => {
    sim.current.hold = hold;
    setAttitude({ hold, retrogradeDrop });
  };
  const goStage = (st: Stage) => {
    controls.cutThrottle();
    setCoastPlayback(false);
    applyAttitudeHold(st === 'deorbit' ? attitudePolicy.alignment : st === 'descent' ? attitudePolicy.descent : 'off');
    sim.current.stage = st;
    sim.current.stageT = 0;
    setStage(st);
  };

  /** After the cabin: the ship from outside, turning its back to the fall and burning. ECHO flies it. */
  const startBurnShot = () => {
    const S = sim.current;
    S.wake = undefined; S.auto = true; S.burn = 0; S.spin = 0; S.ang = DEORBIT_RETROGRADE + 0.9; S.appliedTurn = 0;
    setThrusters(0);
    goStage('deorbit');
    setLine('Turning us round. We fall backwards, then we burn.');
    queueLines([[3.4, 'Burning.']]);
  };
  /** Is the deorbit burn firing, by the player's hand or ECHO's? */
  const burning = (S: Sim) => (S.auto ? S.stage === 'deorbit' && S.burn > 0 : !!input.current.thrust);

  // Test hook (dev server only).
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __prologue: { sim, input, controls, terrain, params, runId: s.runId, goStage } });
  });

  // Keyboard controls.
  useEffect(() => {
    const id = setInterval(() => {
      const S = sim.current;
      const ground = terrain.height(S.d.x);
      const entry = S.stage === 'entry' && S.entry;
      setHud({
        alt: entry ? entry.altitude : S.d.y - ground,
        vs: entry ? entry.radial : S.d.vy,
        hs: entry ? entry.tangential : S.d.vx,
        tilt: S.d.th / DEG,
        fuel: S.d.fuel / (hop ? (s.hop?.budget ?? 1) : mode.landingDv),
        chute: S.d.chute,
        site: siteAt(terrain, S.d.x),
        q: entry ? entryLoads(entryPlanet, entry).pressure : dynPressure(params, S.d),
        x: S.burn,
        heat: entry ? entry.heat / ENTRY_HEAT_LIMIT * 100 : S.heat,
        gamma: S.gamma,
        cold: S.cold ?? -1,
        st: S.stageT,
        blackout: !!S.blackout,
        timelapse: !!S.timelapse && (S.tl ?? 0) > 0.8,
        asking: S.power && !S.power.picked ? S.stageT - S.power.askedAt : -1,
        power: S.power?.picked ?? '',
        shake: S.shake,
        wake: { phase: S.wake?.phase ?? 'dark', t: S.wake?.t ?? 0, pull: S.wake?.pull ?? 0, calls: S.wake?.calls ?? [] },
      });
    }, 100);
    return () => {
      clearInterval(id);
      stopRumble();
      stopPrologueScore();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function chute() {
    const S = sim.current;
    if (S.stage !== 'descent' || S.d.chute !== 'stowed') return;
    S.d = deployChute(params, S.d);
    sfx(S.d.chute === 'open' ? 'chute' : 'bad');
    if (opening) {
      if (S.d.chute === 'torn') setLine('Chute’s gone. Engine only. Start braking early.');
      else {
        setLine('Chute’s good.');
        queueLines([[S.stageT + 2.4, 'Flat ground below us. Keep her upright and brake in time.']]);
      }
      return;
    }
    if (S.d.chute === 'torn') setLine('The chute tore — we were going too fast for it. Engines only now.');
    else setLine(mars ? 'Chute open. Watch your fall speed. Start braking early and use the engine to settle.'
      : 'Chute open. Compare falling speed with braking height. Keep margin for your reaction and a partial-throttle burn.');
  }

  function finishHop(camp: CampInfo, fuel: number, seconds: number) {
    finishSurfaceHop(sys, { end: camp.x, spent: fuel, seconds,
      manual: !gaveControl.current && !sim.current.rescued && camp.landing !== 'skipped',
      clean: camp.landing === 'clean', trace: trace.current });
  }

  function saveHop() {
    const saved = useGame.getState();
    if (!hop || saved.phase !== 'hop' || !saved.hop || saved.hop.regional || saved.hop.settlement) return;
    const S = sim.current;
    if (hopStartedAt.current === null && !S.result) return;
    const result = S.result && { ...S.result, vertical: S.d.vy, horizontal: S.d.vx };
    useGame.setState({ hop: { ...saved.hop, snapshot: {
      descent: S.d, start: hopStartedAt.current, elapsed: elapsedHop(),
      spent: hopFuelSpent(saved.hop.budget ?? saved.hop.cost, S.d.fuel, S.reserve),
      reserve: S.reserve, launched: S.launched, rescued: S.rescued, echoed: gaveControl.current, echoActive:S.echoFly,
      pilot: S.pilot, trace: trace.current.slice(), ...(result && { result }),
    } } });
  }

  useEffect(() => {
    if (!hop) return;
    const checkpoint = setInterval(saveHop, 900);
    const hidden = () => { if (document.hidden) saveHop(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', saveHop);
    return () => { clearInterval(checkpoint);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',saveHop); };
  }, [hop]); // The snapshot reads the live state.
  const elapsedHop = () => hopStartedAt.current === null ? 0 : sim.current.d.t - hopStartedAt.current;

  const finish = (camp: CampInfo) => {
    stopRumble();
    stopPrologueScore();
    if (s.settings.flightPractice) { leaveFlightPractice(); return; }
    if (!hop && camp.landing !== 'skipped') {
      const d=sim.current.d, miss=arrival&&s.outcome?.approach?.pad?Math.abs(camp.x-s.outcome.approach.pad.x):undefined;
      recordHandling('landing',`${s.runId}:landing:${arrival?'destination':'opening'}`,landingQuality(d.vy,d.vx,miss),gaveControl.current||sim.current.rescued||camp.landing==='rescued',
        `Vertical ${Math.abs(d.vy).toFixed(2)} m/s · sideways ${Math.abs(d.vx).toFixed(2)} m/s${miss===undefined?'':` · pad error ${miss.toFixed(1)} m`} · ${camp.landing}.`,
        'Cancel sideways drift early, then settle slowly inside the pad marking.',{arrival,chapter:s.chapter,params,pad:arrival?s.outcome?.approach?.pad:camp.site,entry:route?.start});
    }
    if (arrival) {
      if (camp.landing === 'rescued' || camp.landing === 'skipped') markFlightAssisted('landing');
      else completeManualFlight('landing');
      const current = useGame.getState().outcome;
      const flown = sim.current.entry;
      const seconds = (flown?.seconds ?? 0) + sim.current.d.t;
      if (current?.approach && current.cruise && flown) {
        clock.t += seconds;
        clock.emit();
        useGame.setState({ outcome: arrivalProgress(current,seconds,{peakFlux:flown.peakFlux,peakPressure:flown.peakPressure,heat:flown.heat}) });
      }
      const pad = current?.approach?.pad;
      const precision = landingPrecision(pad, camp.x, camp.landing === 'clean');
      const downrange = flown && entryCondition(entryPlanet, flown) === 'descent' ? flown.downrange : route?.forecast.state.downrange;
      const coordinate = current ? touchdownCoordinate(sys, current, clock.t, camp.x, camp.site, downrange) : undefined;
      useGame.setState({ arrival: { landing: camp.landing, site: camp.site, at: clock.t, coordinate, precision }, phase: 'results', savedT: clock.t });
      return;
    }
    if (hop) {
      finishHop(camp, hopFuelSpent(s.hop?.budget ?? 0, sim.current.d.fuel, sim.current.reserve), elapsedHop());
      return;
    }
    if (later) {
      if (s.settings.freeRoam) { useGame.setState({ camp, phase: 'play', screen: 'hub', storyQueue: [], echo: [] }); return; }
      // A new chapter: straight to camp, then the chapter's briefing.
      useGame.setState({ camp });
      beginPlay();
      const b = chapterOf(s.chapter).briefing;
      if (b) unlockLog(b);
      return;
    }
    if (s.settings.freeRoam) { useGame.setState({ camp, phase: 'play', screen: 'hub', storyQueue: [], echo: [] }); return; }
    unlockLog('fall', false);
    useGame.setState({ camp, phase: 'intro' });
  };

  const skip = () => {
    const f = terrain.features.find((q) => q.kind === 'flat')!;
    const x = (f.x0 + f.x1) / 2;
    stopRumble();
    stopPrologueScore();
    if (arrival) {
      markFlightAssisted('landing');
      const current=useGame.getState().outcome, entry=sim.current.entry;
      const seconds=(entry?.seconds??0)+sim.current.d.t;
      clock.t+=seconds;clock.emit();
      useGame.setState({ outcome:current?arrivalProgress(current,seconds,entry?{peakFlux:entry.peakFlux,peakPressure:entry.peakPressure,heat:entry.heat}:undefined):current,
        arrival: { landing: 'skipped', site: 'flat', at:clock.t }, phase: 'results',savedT:clock.t });
      return;
    }
    if (hop) {
      if (hopStartedAt.current !== null) return;
      finishHop(campAt(hopTo, 'skipped'), s.hop?.cost ?? 0, hopProfile?.seconds || 60);
      return;
    }
    if (s.settings.freeRoam) { useGame.setState({ camp: campAt(x, 'skipped'), phase: 'play', screen: 'hub', storyQueue: [], echo: [] }); return; }
    if (!later) unlockLog('fall', false);
    useGame.setState({ camp: campAt(x, 'skipped') });
    // Skipping the flight still keeps the crew's briefing: the plan is the story's starting point.
    if (!later && s.chapter === 1) { useGame.setState({ phase: 'intro' }); return; }
    beginPlay();
    const b = later ? chapterOf(s.chapter).briefing : null;
    if (b) unlockLog(b);
  };

  const campAt = (x0: number, landing: CampInfo['landing']): CampInfo => {
    // A hop can overshoot the mapped strip; the camp stays on it.
    const x = Math.max(-STRIP + 100, Math.min(STRIP - 100, x0));
    const distances = campDistances(terrain, x);
    const previous = hop ? s.camp?.coordinate : undefined;
    const base = previous ?? sys.site;
    const offset = previous ? x - (s.camp?.x ?? 0) : x;
    const coordinate = !arrival && !s.settings.flightPractice
      ? siteLocation(sys, 'home', moveAlongMeridian(base, offset, sys.home.radius), distances.site) : undefined;
    return { ...distances, landing, x, coordinate };
  };

  const mayCoast=quietDescentRate({requested:true,stage,height:hud.alt,vx:hud.hs,vy:hud.vs,tilt:hud.tilt*DEG,spin:sim.current.d.om,thrust:params.thrust,gravity:g,fuel:sim.current.d.fuel,chute:hud.chute,throttle:controls.throttle,steering:!!(input.current.left||input.current.right),autonomous:sim.current.rescued||!!hop})===4;

  const landedCamp = stage === 'landed' && sim.current.result ? campAt(sim.current.d.x, sim.current.result.touch) : null;

  function update(dt: number) {
    if (controls.paused || assistDialog) return;
    const S = sim.current;
    const u = input.current;
    const steering = u.left || u.right;
    const turn = ((u.right ? 1 : 0) - (u.left ? 1 : 0)) * flightSensitivity(s.settings.flightSensitivity);
    S.stageT += dt;
    // Effects: sparks fade, the jolt settles, the dropped shield falls.
    for (const p of S.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    S.sparks = S.sparks.filter((p) => p.life > 0);
    for (const p of S.dust) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 3 * dt;
      p.vx *= Math.exp(-1.2 * dt);
      p.life -= dt;
    }
    S.dust = S.dust.filter((p) => p.life > 0);
    S.shake = Math.max(0, S.shake - dt * 1.8);
    while (S.queue?.length && S.stageT >= S.queue[0].at) setLine(S.queue.shift()!.text);
    if (S.cold !== undefined) {
      S.cold += dt;
      if (S.cold < COLD.flash) { setRumble(0.04 + 0.12 * Math.max(0, (S.cold - COLD.log2) / 4), 0.1, false); return; }
      if (!S.said.has('cold-flash')) {
        S.said.add('cold-flash');
        scene3d.current?.burst();
        S.shake = 1;
        sfx('bad');
        for (let i = 0; i < 70; i++) {
          const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 380;
          S.sparks.push({ x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.9, rel: true });
        }
      }
      S.ang += S.spin * 1.4 * dt;
      setRumble(S.cold < COLD.title ? 0.8 : 0.35, 0.15, false);
      if (S.cold < COLD.title) S.shake = Math.max(S.shake, 0.45);
      if (S.cold >= COLD.end) endCold();
      return;
    }
    if (S.shieldDrop) {
      const q = S.shieldDrop;
      q.vy -= g * dt;
      q.vx *= Math.exp(-0.3 * dt);
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += 2.2 * dt;
      if (q.y < terrain.height(q.x) - 50) S.shieldDrop = null;
    }

    if (S.stage === 'cabin') {
      const W = (S.wake ??= newWake()), before = W.t;
      const out = stepWake(W, dt, cabinInput.current);
      cabinInput.current.call = false;
      out.sounds.forEach((q) => sfx(q));
      for (const text of out.lines) setLine(text);
      // The fault tone, once per beat of the red lamp.
      if (W.phase === 'dark' && W.t > DARK.lamp + 1 && Math.floor((W.t - DARK.lamp) / 1.96) !== Math.floor((before - DARK.lamp) / 1.96)) sfx('tick');
      const thrust = wakeThrust(W);
      setThrusters(thrust * 0.7);
      // The hull hums quietly; it comes up a little when ECHO is back.
      setRumble(0.05 + (W.phase === 'dark' || W.phase === 'handle' ? 0 : 0.03) + 0.10 * thrust, 0.08, false);
      if (out.done) startBurnShot();
    } else if (S.stage === 'tumble') {
      S.ang += S.spin * dt;
      setRumble(0.15, 0.1, !opening);
      if (S.stageT > 6) {
        goStage('stabilize');
        sfx('unlock');
        setLine('Thrusters back. Push against the spin. Small taps.');
      }
    } else if (S.stage === 'stabilize') {
      S.appliedTurn = turn;
      S.spin += turn * 1.3 * dt;
      if (assist && turn === 0 && S.stageT > 3) S.spin *= Math.exp(-0.25 * dt);
      S.spin = Math.max(-4, Math.min(4, S.spin));
      S.ang += S.spin * dt;
      if (Math.abs(S.spin) < 0.1) S.calm += dt;
      else S.calm = 0;
      S.idle = turn === 0 ? (S.idle ?? 0) + dt : 0;
      if (S.idle > 7 && Math.abs(S.spin) > 0.3) say('stabhint', `Tap ${S.spin > 0 ? '← (or A)' : '→ (or D)'}. Against the spin.`);
      // Nobody at the controls for a while: ECHO takes some of the spin.
      if (S.idle > 12) {
        S.spin *= Math.exp(-1.2 * dt);
        say('stabecho', 'I’ll take some of it. Keep going.');
      }
      if (turn !== 0 && Math.sign(turn) === Math.sign(S.spin) && Math.abs(S.spin) > 2.3) say('wrongway', 'Other way. You’re adding to it.');
      if (S.calm > 0.8) {
        S.spin = 0;
        goStage('deorbit');
        sfx('good');
        setLine('Holding.');
        queueLines([[1.8, 'No beacon. No star I recognise.'], [4.6, 'We’re falling toward that planet whatever we do. Better we choose where.'], [8.2, 'Nose to the green marker, then hold the burn.']]);
      }
    } else if (S.stage === 'deorbit') {
      const angularAcceleration = 1.6;
      if (S.auto) {
        const k = smooth((S.stageT - 0.4) / 2.5);
        S.ang = DEORBIT_RETROGRADE + 0.9 * (1 - k);
        S.appliedTurn = S.stageT > 0.4 && S.stageT < 1.2 ? -0.5 : S.stageT > 2 && S.stageT < 2.8 ? 0.5 : 0;
        if (S.stageT > 3.4) S.burn = Math.min(1, S.burn + dt / 4.4);
        setRumble(S.burn > 0 ? 0.6 : 0.05, S.burn > 0 ? 0.35 : 0.2, false);
      } else {
      S.appliedTurn = steering ? turn : attitudeHoldTurn(S.hold, S.ang, S.spin, angularAcceleration, DEORBIT_RETROGRADE);
      S.spin += S.appliedTurn * angularAcceleration * dt;
      if (!steering) S.spin *= Math.exp(-0.6 * dt);
      S.ang += S.spin * dt;
      const err = angleDifference(DEORBIT_RETROGRADE, S.ang);
      const tol = (assist ? 20 : 12) * DEG;
      const aligned = Math.abs(err) < tol;
      if (S.stageT > 20 && S.burn === 0 && !u.thrust)
        say('deohint', aligned ? 'On the marker. Hold the burn: ↑, W or Space.' : `Turn ${err < 0 ? 'left (←)' : 'right (→)'} onto the green marker, then burn.`);
      if (u.thrust && aligned) {
        S.burn = Math.min(1, S.burn + dt / 3.5);
        setRumble(0.6, 0.35);
      } else {
        setRumble(u.thrust ? 0.2 : 0.05, 0.2, !opening);
        if (u.thrust && !aligned) say('align', 'Not yet. Line up with the marker first.');
      }
      }
      if (S.burn >= 1) {
        goStage('entry');
        sfx(opening ? 'good' : 'launch');
        if (opening) {
          setLine('Burn complete.');
          queueLines([[2, 'Eleven minutes to the air.'], [5, 'Keep us in the corridor. Too steep and we burn. Too shallow and we bounce off.']]);
        } else setLine('Burn complete. Here comes the air. Keep the flight-path angle inside the green corridor: too steep and we cook, too shallow and we skip off.');
      }
    } else if (S.stage === 'entry' && S.entry && route) {
      let state = S.entry;
      const lift = steering ? -turn : assist ? entryGuidance(entryPlanet, state) : .16;
      const seconds = dt * 28;
      const steps = Math.max(1, Math.ceil(seconds / .2));
      for (let i = 0; i < steps && entryCondition(entryPlanet, state) === 'active'; i++) state = stepEntry(entryPlanet, state, lift, seconds / steps);
      S.entry = state;
      S.alt = state.altitude;
      S.gamma = Math.atan2(state.radial, state.tangential) / DEG;
      const loads = entryLoads(entryPlanet, state);
      S.heat = Math.min(100, 100 * loads.flux / 2.75e6);
      setRumble(Math.min(.7, .13 + loads.pressure / 60_000), .8);
      const condition = entryCondition(entryPlanet, state);
      if (condition === 'skip' || condition === 'overload') {
        if (manualRequired) markFlightAssisted('landing');
        S.rescued = true;
        const recovery = route.forecast.state;
        S.d = { ...S.d, ...descentHandoff(recovery), fuel: S.d.fuel * .8 };
        goStage('descent');
        setLine(condition === 'skip' ? 'We exited the atmosphere. ECHO recovered the approach. Landing is assisted.' : 'Entry exceeded the flight envelope. ECHO recovered the approach. Landing is assisted.');
      } else if (condition === 'descent') {
        S.d = { ...S.d, ...descentHandoff(state) };
        S.shieldDrop = { x: S.d.x, y: S.d.y - 3, vx: S.d.vx * .9, vy: S.d.vy - 6, rot: 0 };
        sfx('click');
        goStage('descent');
        setLine('Shield away. The descent instruments carry your entry speed. Check the parachute pressure before deploying.');
      }
    } else if (S.stage === 'entry') {
      // Opening: a short coast (shown as a time-lapse) before the air starts to bite.
      if (opening && S.stageT < 4.5) { setRumble(0.05, 0.3, false); return; }
      // Nose up (turn left) makes the path shallower.
      S.gamma += (-turn * 1.6 - 0.25) * dt;
      const entryAssist = S.power?.picked === 'pods' ? false : assist || S.power?.picked === 'computer';
      if (entryAssist && !steering) S.gamma += (-5 - S.gamma) * 0.5 * dt;
      if (S.power?.picked === 'pods') S.shake = Math.max(S.shake, 0.22);
      S.gamma = Math.max(-14, Math.min(2, S.gamma));
      const rate = Math.max(0.25, Math.min(2.2, -S.gamma / 5));
      S.alt -= S.gamma > -1.2 ? -900 * dt : (opening ? 3300 : 6000) * rate * dt;
      if (opening) {
        const dark = S.alt < 80_000 && S.alt > 30_000;
        if (dark && !S.blackout) { S.blackout = true; say('blackout', 'Blackout. We’re on our own until it passes.'); }
        if (dark && S.alt < 73_000 && !S.power) {
          S.power = { askedAt: S.stageT };
          sfx('bad');
          setLine('The power bus is failing. I can keep the pod heaters running or my flight computer. Not both.');
        }
        if (S.power && !S.power.picked && S.stageT - S.power.askedAt > 8) choosePower('computer', true);
        if (dark && S.alt < 44_000 && !S.said.has('fairing') && S.power?.picked && S.stageT - (S.power.pickedAt ?? 0) > 2.5) {
          S.said.add('fairing');
          S.shake = 0.9;
          sfx('bad');
          for (let i = 0; i < 40; i++) S.sparks.push({ x: (Math.random() - 0.5) * 30, y: -20, vx: -60 - Math.random() * 260, vy: -40 + Math.random() * 120, life: 0.8 + Math.random(), rel: true });
          setLine('Antenna fairing. We can live without it.');
        }
        if (!dark && S.blackout) { S.blackout = false; say('signal', 'Out of blackout. Still here.'); }
      }
      if (S.gamma > -1.2) say('skip', opening ? 'Shallow. Nose down.' : 'We’re skipping off the top of the air! Nose down — steeper.');
      const steep = Math.max(0, CORRIDOR[0] - S.gamma);
      S.heat = Math.max(0, S.heat + (steep * (opening ? 30 : 14) - 6) * dt);
      if (steep > 0.5) say('hot', opening ? 'Too steep. Nose up.' : 'Too steep — the shield is overheating. Nose up a little.');
      if (S.heat >= 100) {
        if (entryAssist) {
          S.gamma = -5;
          S.heat = 70;
          setLine(opening ? 'I’ve got it. Back in the corridor.' : 'I’ve got it — easing us back into the corridor. Watch the heat.');
        } else {
          S.shieldHurt = true;
          S.heat = 60;
          // Required manual entry keeps steering with the player after damage.
          if (!manualRequired) S.gamma = Math.max(S.gamma, -6);
          S.d.fuel *= 0.85;
          setLine('Shield damage. We lost some of the descent tank to the heat. Stay in the corridor.');
          sfx('bad');
        }
      }
      if (opening) {
        const u = outroOf(S.alt);
        if (u >= 0.25 && !S.said.has('shield-away')) { S.said.add('shield-away'); sfx('click'); S.shake = Math.max(S.shake, 0.5); setLine('Shield away.'); }
        if (u >= 0.5 && !S.said.has('engine-on')) { S.said.add('engine-on'); setLine('Lighting the engine.'); }
        // The engine roar takes over from the plasma before the cut, so the sound carries across it.
        const e = smooth((u - 0.45) / 0.3);
        setRumble((0.35 + 0.4 * Math.min(1, S.heat / 80 + 0.4)) * (1 - e) + 0.65 * e, 0.8 - 0.5 * e, false);
      } else setRumble(0.35 + 0.4 * Math.min(1, S.heat / 80 + 0.4), 0.8, true);
      if (S.alt <= ENTRY_BOTTOM) {
        S.blackout = false;
        // The opening comes down over the flat plain, so a hands-off landing is good camp ground.
        const plain = opening ? terrain.features.find((q) => q.kind === 'flat') : undefined;
        if (plain) S.d = { ...S.d, x: plain.x0 + 600 };
        goStage('descent');
        // The heat shield drops away under us.
        S.shieldDrop = { x: S.d.x, y: S.d.y - 3, vx: S.d.vx * 0.9, vy: S.d.vy - 6, rot: 0 };
        S.shake = opening ? 0.3 : 0.5;
        if (!opening) sfx('click');
        setLine(mars ? 'Heat shield away. Deploy the chute to take some speed off, then start your braking burn early. Watch your sideways drift.' : arrival ? 'Heat shield away. The beacon is on the flat ground I’ve marked. Bring us down gently — this is the last landing of the chapter.' : 'Heat shield away. Tilt to steer and raise the throttle to slow the fall. I’ve marked the landing sites I can see.');
        if (opening) setLine('Under the clouds. Bringing us down.');
      }
    } else if (S.stage === 'descent' && opening && S.stageT < AUTO_LAND) {
      // Opening: nothing to decide here, so the landing plays by itself in a few seconds.
      const ground = terrain.height(S.d.x);
      const p = Math.min(1, S.stageT / AUTO_LAND);
      // A powered touchdown from under the cloud base: fast at first, slowing on the burn.
      const h = AUTO_LAND_FROM * (1 - p) ** 2.6;
      S.d = { ...S.d, y: ground + Math.max(0.4, h), vx: 0, vy: -(AUTO_LAND_FROM * 2.6 / AUTO_LAND) * (1 - p) ** 1.6 - 1.2, th: 0, om: 0, chute: 'stowed' };
      S.thr = p < 0.92 ? 1 : 0.55;
      S.shake = Math.max(S.shake, 0.25);
      setRumble(0.65, 0.3, false);
      if (S.stageT + dt >= AUTO_LAND) { S.d = { ...S.d, y: ground + 0.3, vy: -1.5 }; S.thr = 0; }
    } else if (S.stage === 'descent') {
      const ground = terrain.height(S.d.x);
      const h = S.d.y - ground;
      // Rescue: the prologue can't kill you.
      // Rescue only when the engine really can't stop us in time (a late, hard
      // braking burn is fine), or when skidding in sideways, or falling with an empty tank.
      // Could we still stop? Full thrust is available at our current pitch or after swinging
      // upright first (about √(2|tilt|/turn rate) seconds of falling). Doomed only if neither works.
      // A survivable hard touchdown is still a manual landing. Rescue must
      // not demand zero speed when the model accepts a rough arrival.
      const landingLimit = 9 * (assist ? 1.3 : 1);
      const canStop = (tDelay: number, accel: number) => {
        const hLeft = h - 2 - Math.max(0, -S.d.vy) * tDelay;
        const need = S.d.vy < 0 ? Math.max(0, S.d.vy * S.d.vy - (landingLimit - 0.1) ** 2) / (2 * Math.max(1, hLeft)) : 0;
        return need <= 1.05 * Math.max(0.1, accel);
      };
      const fuelOk = S.d.fuel > 0;
      const stoppable =
        fuelOk &&
        (canStop(0, params.thrust * Math.cos(S.d.th) - g) ||
          canStop(Math.abs(S.d.om) / params.turnAccel + Math.sqrt((2 * Math.abs(S.d.th)) / params.turnAccel) + 0.3, params.thrust - g));
      // ECHO's own hop flights skip the stopping test (they brake late on purpose) but not the skid check.
      const doomed =
        (!(hop && S.echoFly) && ((h < 2500 && S.d.vy < -landingLimit && !stoppable && fuelOk) || (!fuelOk && S.d.vy < -landingLimit && h < 400))) ||
        (h < 35 && Math.abs(S.d.vx) > 12);
      risk.current = doomed ? risk.current + dt : 0;
      const hopEmergency = hop && h < 18 &&
        ((S.d.vy < -landingLimit && !stoppable) || (Math.abs(S.d.vx) > 16 && h < 9));
      const intervention = hop ? hopEmergency || (risk.current > .8 && h < 55 && S.d.vy < -landingLimit && !stoppable) : doomed;
      if (hop && doomed && !intervention && h < 180 && S.d.vy < 0) say('hoprisk', 'Low braking margin. Bring the nose upright and use the throttle.');
      if (S.launched && !S.rescued && intervention) {
        S.rescued = true;
        controls.release();
        if (manualRequired) markFlightAssisted('landing');
        sfx('bad');
        setLine(manualRequired ? 'Taking control. Your journey continues as assisted, without a hard-mode score. Measurements are preserved.' : opening ? 'I have it.' : 'Taking control! Hold on.');
      }
      let uu = { turn, throttle: controls.throttle };
      const autonomous = S.rescued || (hop && S.echoFly);
      // ECHO flies the hop the way a good pilot would.
      if (hopProfile && S.echoFly && !S.rescued) uu = hopPilot(params, S.d, hopTo, terrain.height, hopProfile.plan, S.pilot);
      if (S.rescued) {
        const targetVy = -Math.max(2, h * 0.12);
        const thCmd = Math.max(-0.45, Math.min(0.45, -S.d.vx * 0.035));
        uu = {
          turn: Math.max(-1, Math.min(1, (thCmd - S.d.th) * 3 - S.d.om)),
          throttle: Math.max(0, Math.min(1, (g + (targetVy - S.d.vy) * 1.8) / (params.thrust * Math.max(0.5, Math.cos(S.d.th))))),
        };
        // Emergency reserve (counted as burned on a hop).
        if (S.d.fuel < 200) {
          S.reserve += 200 - S.d.fuel;
          S.d.fuel = 200;
        }
      }
      // Optional, explicit playback skips no physics step. Manual input or the
      // conservative approach guard restores normal time before braking.
      const quietGate=quietDescentRate({requested:opening||coastRequest.current,stage:S.stage,height:h,vx:S.d.vx,vy:S.d.vy,tilt:S.d.th,spin:S.d.om,thrust:params.thrust,gravity:g,fuel:S.d.fuel,chute:S.d.chute,throttle:controls.throttle,steering,autonomous});
      // Opening: the quiet part under the chute runs as a time-lapse on its own, up to 16×,
      // easing back to real time well above the braking height. Same physics steps throughout.
      const calmChute=S.d.chute==='open'&&!steering&&controls.throttle===0&&!autonomous&&S.d.vy<0&&Math.abs(S.d.vx)<12&&Math.abs(S.d.th)<.14&&Math.abs(S.d.om)<.08&&S.d.fuel>0;
      const quietRate=opening?(calmChute?Math.max(1,Math.min(16,(h-260)/35)):1):quietGate;
      S.timelapse=opening&&quietRate>=2;
      S.tl=S.timelapse?(S.tl??0)+dt:0;
      if(!opening&&coastRequest.current&&quietRate===1)setCoastPlayback(false);
      const speedUp = hop && S.echoFly && !S.rescued ? (h > 60 ? 4 : 2) : quietRate;
      if (hop && uu.throttle > 0 && S.d.fuel > 0 && hopStartedAt.current === null) hopStartedAt.current = S.d.t;
      const stepTime = dt * speedUp;
      const fuelBeforeBurn = S.d.fuel;
      const n = Math.ceil(stepTime / 0.02);
      const descentParams = autonomous ? params : manualParams;
      for (let i = 0; i < n; i++) {
        if (!autonomous) {
          const retrograde = S.hold === 'retrograde' ? descentRetrograde(S.d.vx, S.d.vy) : null;
          if (retrograde?.issue) applyAttitudeHold('kill-rotation', retrograde.issue);
          uu.turn = steering ? turn : attitudeHoldTurn(S.hold, S.d.th, S.d.om, params.turnAccel, retrograde?.angle ?? null);
        }
        S.appliedTurn = uu.turn;
        S.d = stepDescent(descentParams, S.d, uu, stepTime / n);
      }
      S.thr = stepTime > 0 ? Math.min(uu.throttle, (fuelBeforeBurn - S.d.fuel) / (params.thrust * stepTime)) : 0;
      if (hop && !S.launched && S.stageT > 15 && uu.throttle === 0 && !S.echoFly) say('padhint', 'Select Full to lift off, or tap “Let ECHO fly”.');
      if (!S.launched) {
        // Still on the pad: the ground holds us up until the engine lifts us.
        const gh = terrain.height(S.d.x);
        if (S.d.y <= gh) S.d = { ...S.d, y: gh, vy: Math.max(0, S.d.vy), vx: 0, th: 0, om: 0 };
        if (S.d.y - gh > 4) {
          S.launched = true;
          say('liftoff', 'Liftoff. Lean towards the flag — not too far, or we’ll lose height. Cut the engine once we’re on our way, and save fuel for the landing.');
        }
      }
      setRumble(S.thr * 0.7 + Math.min(0.3, Math.hypot(S.d.vx, S.d.vy) / 600), S.thr > 0 ? 0.3 : 0.7, !opening || S.thr > 0);
      // Dust kicked up near the ground.
      if (S.thr > 0 && h < 40) {
        for (let i = 0; i < 3; i++) S.dust.push({ x: S.d.x + (Math.random() - 0.5) * 6, y: ground + 1, vx: (Math.random() - 0.5) * 30, vy: Math.random() * 6, life: 1.5 });
      }
      const v = Math.hypot(S.d.vx, S.d.vy);
      if (hop && S.launched && (trace.current.at(-1)?.seconds ?? -10) + 3 < elapsedHop()) {
        trace.current.push({ seconds: elapsedHop(), x: S.d.x, y: S.d.y });
        if (trace.current.length > 160) trace.current = trace.current.filter((_,i) => i % 2 === 0);
      }
      if (S.d.chute === 'stowed' && chuteAvailable(params, S.d) && dynPressure(params, S.d) < params.chuteMaxQ * 0.8 && h > 1200)
        if (!opening || S.stageT > 4) say('chute', opening ? 'Pressure’s in the green. Chute now.' : mars ? 'Chute pressure is in range. Use it now, then brake with the engine while you still have altitude.'
          : 'We’re slow enough for the parachute now. It saves fuel — but it won’t land us on its own.');
      if (opening && S.d.vy < -6 && h < brakingHeight(S.d.vy) * 1.8 + 60 && controls.throttle === 0 && !S.rescued) say('brakecall', 'Throttle up. Hold ↑ or press Full.');
      if (S.launched && S.d.vy < 0 && h < 1500 && v > 60 && !S.rescued) say('slow', opening ? 'Slow down. Burn.' : 'The ground is coming up fast — burn to slow down.');
      if (S.launched && S.d.vy < 0 && h < 120 && Math.abs(S.d.vy) < 8 && !S.rescued) say('steady', opening ? `Upright. Under ${assist ? 5 : 4} metres a second.` : `Steady… keep the descent under ${assist ? 5 : 4} m/s and the ship upright.`);
      if (!hop && S.d.fuel < 0.2 * mode.landingDv && S.d.fuel > 0) say('lowfuel', mars ? 'Descent tank under 20%. Keep the ship upright so more thrust can slow your fall.' : 'Descent tank under 20%. Use the parachute if you still have it.');
      if (hop && S.launched && S.d.fuel < 0.25 * (s.hop?.budget ?? 1) && S.d.fuel > 0) say('lowfuelhop', 'Hop fuel under a quarter. Save it for the landing burn.');
      if (S.launched && S.d.y <= ground) {
        // Touchdown: a burst of dust and a jolt, harder for a harder landing.
        const impact = Math.min(1, Math.hypot(S.d.vx, S.d.vy) / 12);
        S.shake = 0.35 + 0.65 * impact;
        for (let i = 0; i < 40 + 60 * impact; i++) {
          const a = Math.random() * Math.PI;
          const v = (6 + 22 * Math.random()) * (0.6 + impact);
          S.dust.push({ x: S.d.x + (Math.random() - 0.5) * 4, y: ground + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.35, life: 1.2 + Math.random() * 0.8 });
        }
        S.d = { ...S.d, y: ground };
        const judged = judgeTouchdown(terrain, S.d, assist);
        // The prologue can't kill you: a crash counts as a rescue (with its damage).
        const touch = S.rescued ? 'rescued' : judged === 'crash' ? (opening && Math.abs(S.d.vy) <= 9 && Math.abs(S.d.vx) <= 12 ? 'rough' : 'rescued') : judged;
        if (s.settings.flightPractice) recordTraining('flight:landing', 'completed', touch === 'rescued');
        if (manualRequired && touch === 'rescued') markFlightAssisted('landing');
        S.result = { touch, site: siteAt(terrain, S.d.x) };
        stopRumble();
        sfx(touch === 'clean' ? 'touchdown' : 'bad');
        goStage('landed');
        if (hop) saveHop();
        if (opening) {
          setLine(touch === 'clean' ? 'Touchdown.' : touch === 'rough' ? 'Down. Hard, but down.' : 'We’re down. The legs took a hit.');
          queueLines([[2.8, 'Four heartbeats. All steady.'], [5.8, 'Navigator. I don’t know where we are.']]);
        } else setLine(
          touch === 'clean'
            ? returningHome ? 'Touchdown. Gently, too. Welcome home, Navigator.' : 'Touchdown. Gently, too. Welcome to our new home, Navigator.'
            : touch === 'rough'
              ? 'Down — hard, but down. Some bruises on the landing legs. We’ll live.'
              : 'We’re down. I flew the last part; the legs took a beating. Next time, slow down earlier.',
        );
      }
    }
  }

  /** Opening: which part of the score fits this moment. Presentation only. */
  function scoreCue(S: Sim): [ScoreCue, number] {
    if (S.cold !== undefined) return [S.cold < COLD.log2 ? 'transit' : S.cold < COLD.flash ? 'warning' : S.cold < COLD.title ? 'impact' : 'tumble', 0];
    if (S.stage === 'cabin') { const q = S.wake?.phase; return [q === 'wake' || q === 'stop' ? 'resolve' : q === 'call' ? 'transit' : 'silence', 0]; }
    if (S.stage === 'tumble' || S.stage === 'stabilize') return ['tumble', 0];
    if (S.stage === 'deorbit') return S.burn > 0 ? ['burn', burning(S) ? 1 : 0.4] : ['resolve', 0];
    if (S.stage === 'entry') {
      const f = Math.max(0, Math.min(1, (S.alt - ENTRY_BOTTOM) / (ENTRY_TOP - ENTRY_BOTTOM)));
      const push = Math.pow(Math.sin(Math.PI * (1 - f)), 0.6);
      if (opening && outroOf(S.alt) > 0.55) return ['descent', 1];
      return S.stageT < 4.5 ? ['resolve', 0] : [S.blackout ? 'blackout' : 'entry', Math.min(1, 0.25 + 0.6 * push + S.heat / 120)];
    }
    if (S.stage === 'descent' && opening) return S.stageT > AUTO_LAND - 0.6 ? ['silence', 0] : ['descent', 1];
    if (S.stage === 'descent') {
      const h = S.d.y - terrain.height(S.d.x);
      // Silence just before contact; it lifts again if the player stops the fall and hovers.
      if (S.d.vy < 0 && h < Math.max(6, -S.d.vy * 2.2)) S.hush = true;
      else if (S.d.vy >= 0 || h > Math.max(15, -S.d.vy * 3.5)) S.hush = false;
      if (S.hush) return ['silence', 0];
      if (S.d.chute === 'open' && h > 900) return ['chute', 0];
      return ['descent', Math.max(0.25, Math.min(1, 1 - (h - 60) / 900))];
    }
    return [S.stageT < after().day ? 'silence' : 'day1', 0];
  }

  function draw({ ctx, w, h, dpr, dt, now }: { ctx: CanvasRenderingContext2D; w: number; h: number; dpr: number; dt: number; now: number }) {
    update(Math.min(dt, 0.05));
    const S = sim.current;
    if (opening) { pausePrologueScore(controls.paused); if (!controls.paused) { const [cue, level] = scoreCue(S); prologueCue(cue, level); } }
    const space3d = scene3d.current && (S.stage === 'tumble' || S.stage === 'stabilize' || S.stage === 'deorbit' || S.stage === 'entry') && !(S.cold !== undefined && S.cold < COLD.flash);
    const ground3dNow = descent3d.current && (S.stage === 'descent' || S.stage === 'landed');
    const cabin3d = !!scene3d.current && S.cold !== undefined && S.cold < COLD.flash;
    if (host3d.current) host3d.current.style.visibility = space3d || cabin3d || ground3dNow || (S.stage === 'cabin' && scene3d.current) ? 'visible' : 'hidden';
    if (ground3dNow && scene3d.current) { scene3d.current.dispose(); scene3d.current = null; }
    if (descent3d.current) descent3d.current.renderer.domElement.style.display = ground3dNow ? '' : 'none';
    // Opening in 3D: never flash the 2D landing while the 3D one is still loading.
    if (S.stage === 'descent' || S.stage === 'landed') {
      // The airlock: a clunk as the seal lets go, then a hiss that dies away as the door swings.
      const e = opening && ground3dNow && S.stage === 'landed' && !controls.paused ? S.stageT - DOOR_OPENS : -1;
      if (e >= 0 && e < 1 && !S.said.has('door')) { S.said.add('door'); sfx('metal'); }
      setThrusters(e >= 0 && e < 3.5 ? 0.3 * Math.min(1, e * 5) * (1 - e / 3.5) ** 1.5 : 0);
    }
    if (opening && use3D && !ground3dNow && (S.stage === 'descent' || S.stage === 'landed')) { drawCloud(ctx, w, h, 1, now / 1000 + 3); return; }
    if (S.stage === 'cabin' && S.wake) {
      if (scene3d.current) { scene3d.current.wake(S.wake, now, controls.paused ? 0 : Math.min(0.05, dt)); ctx.clearRect(0, 0, w, h); }
      else if (use3D) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }
      else drawWake2D(ctx, w, h, now, S.wake, scenery.planet, stars);
      return;
    }
    if (cabin3d) { scene3d.current!.fold(S.cold!, now, Math.min(0.05, dt)); ctx.clearRect(0, 0, w, h); return; }
    if (space3d) { draw3D(ctx, w, h, dpr, dt, now, S); return; }
    if (ground3dNow) { drawDescent3D(ctx, w, h, dt, now, S); return; }
    if (S.cold !== undefined && S.cold < COLD.flash) drawFold(ctx, w, h, now, S.cold);
    else if (S.stage === 'tumble' || S.stage === 'stabilize' || S.stage === 'deorbit') drawSpace(ctx, w, h, dpr, now, S);
    else if (S.stage === 'entry') { thrusterSound(S); drawEntry(ctx, w, h, dpr, now, S); }
    else drawDescent(ctx, w, h, dpr, now, S);
  }

  /** Thruster hiss: full on the held burn, softer through entry (the jets stay lit), a puff for attitude turns. */
  function thrusterSound(S: Sim) {
    if (controls.paused) return setThrusters(0);
    if (S.stage === 'deorbit' && burning(S)) return setThrusters(1);
    if (S.stage === 'entry') return setThrusters(0.55 * (1 - Math.max(0, Math.min(1, ((opening ? outroOf(S.alt) : 0) - 0.5) / 0.1))));
    setThrusters(S.stage !== 'tumble' && Math.abs(S.appliedTurn) > 0.05 ? 0.35 : 0);
  }

  /** 3D space and entry: the scene renders behind; this canvas only carries the burn marker. */
  function draw3D(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, dt: number, now: number, S: Sim) {
    const f = Math.max(0, Math.min(1, (S.alt - ENTRY_BOTTOM) / (ENTRY_TOP - ENTRY_BOTTOM)));
    const band = Math.pow(Math.sin(Math.PI * (1 - f)), 0.6);
    const heat = S.stage === 'entry' ? Math.min(1, band * (0.45 + S.heat / 140)) : 0;
    const at = scene3d.current!.frame({
      stage: S.stage as 'tumble' | 'stabilize' | 'deorbit' | 'entry', ang: S.ang, gamma: S.gamma, heat, alt01: f,
      thrust: S.stage === 'deorbit' && burning(S) ? 1 : 0, rcs: controls.paused ? 0 : S.appliedTurn,
      shake: S.shake, timelapse: S.stage === 'entry' && S.stageT < 4.5, stageT: S.stageT, now,
      outro: opening && S.stage === 'entry' ? outroOf(S.alt) : 0,
    }, Math.min(0.05, dt));
    ctx.clearRect(0, 0, w, h);
    thrusterSound(S);
    // Opening: the last stretch of entry fades into haze; the landing fades in out of the same haze.
    // Opening: the ship drops into the cloud deck; the cut to the landing happens inside it.
    if (opening && S.stage === 'entry') { const u = outroOf(S.alt); drawCloud(ctx, w, h, smooth((u - 0.6) / 0.32), now / 1000 + u * 3); }
    if (S.stage === 'tumble') {
      const a = reducedMotion ? 0.14 : 0.14 + 0.1 * Math.sin(now / 160);
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(255,40,60,0)'); vg.addColorStop(1, `rgba(255,40,60,${a})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    }
    if (S.stage !== 'deorbit' || !at || S.auto) return;
    const sx = at.x * w, sy = at.y * h, r = Math.min(150 * dpr, w * 0.28, h * 0.36);
    ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#5be3a4';
    ctx.beginPath(); ctx.arc(sx - r, sy, 14 * dpr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - r - 10 * dpr, sy - 10 * dpr); ctx.lineTo(sx - r + 10 * dpr, sy + 10 * dpr);
    ctx.moveTo(sx - r + 10 * dpr, sy - 10 * dpr); ctx.lineTo(sx - r - 10 * dpr, sy + 10 * dpr); ctx.stroke();
    ctx.fillStyle = '#5be3a4'; ctx.font = `600 ${12 * dpr}px Inter, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('burn marker', sx - r, sy + 32 * dpr);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.setLineDash([4 * dpr, 5 * dpr]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.sin(S.ang) * r * 0.85, sy - Math.cos(S.ang) * r * 0.85); ctx.stroke();
    ctx.setLineDash([]);
  }

  /** 3D landing (opening only): the scene renders behind this canvas, which adds the last wisps of cloud. */
  function drawDescent3D(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number, now: number, S: Sim) {
    const thr = S.stage === 'descent' && !controls.paused && !assistDialog ? S.thr : 0, down = S.stage === 'landed';
    descent3d.current!.frame({ x: S.d.x, y: S.d.y, thrust: thr, shake: S.shake, t: down ? AUTO_LAND : S.stageT, landed: down ? S.stageT : -1 }, Math.min(0.05, dt));
    ctx.clearRect(0, 0, w, h);
    // The haze entry faded into clears over the first second, on the game clock.
    if (opening && S.stage === 'descent' && S.stageT < 1.5) drawCloud(ctx, w, h, 1 - smooth(S.stageT / 1.4), now / 1000 + 3 + S.stageT * 2.2);
  }

  function drawSpace(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, now: number, S: Sim) {
    const tumbling = S.stage === 'tumble';
    ctx.save();
    // The fold exit shakes everything.
    if (tumbling && !reducedMotion) {
      const k = (S.stageT < 1.5 ? 10 : 3) * dpr + S.shake * 16 * dpr;
      ctx.translate(Math.sin(now/39)*k*.5,Math.sin(now/57+1.3)*k*.5);
    }
    ctx.fillStyle = '#02030a';
    ctx.fillRect(-20, -20, w + 40, h + 40);
    // Nebula wash and stars.
    for (const n of scenery.nebula) {
      const g = ctx.createRadialGradient(n.x * w, n.y * h, 0, n.x * w, n.y * h, n.r * Math.max(w, h));
      g.addColorStop(0, n.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    stars.forEach((st, i) => {
      const tw = 0.75 + 0.25 * Math.sin(now / 600 + i * 1.7);
      ctx.fillStyle = st.c.replace('A', String(st.b * tw));
      const r = (st.b > 0.9 ? 1.9 : 1.3) * dpr;
      ctx.fillRect(st.x * w, st.y * h, r, r);
    });
    // The system's star, with a little lens flare.
    const sxs = w * 0.1;
    const sys0 = h * 0.12;
    const sg = ctx.createRadialGradient(sxs, sys0, 0, sxs, sys0, 140 * dpr);
    sg.addColorStop(0, 'rgba(255,248,225,1)');
    sg.addColorStop(0.08, 'rgba(255,225,170,0.9)');
    sg.addColorStop(0.35, 'rgba(255,190,120,0.18)');
    sg.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sxs - 140 * dpr, sys0 - 140 * dpr, 280 * dpr, 280 * dpr);
    for (const [f, r, a] of [[0.35, 10, 0.12], [0.6, 22, 0.08], [0.85, 6, 0.18], [1.2, 34, 0.05]] as const) {
      ctx.fillStyle = `rgba(160,200,255,${a})`;
      ctx.beginPath();
      ctx.arc(sxs + (w / 2 - sxs) * f, sys0 + (h / 2 - sys0) * f, r * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    // The planet below: lit towards the star, with surface markings and a glowing limb.
    const R = Math.max(w, h) * 1.6;
    const cx = w / 2;
    const cy = h + R * 0.72;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    const pal = scenery.planet;
    const base = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.75, R * 0.05, cx, cy, R);
    base.addColorStop(0, pal[0]);
    base.addColorStop(0.55, pal[1]);
    base.addColorStop(1, pal[2]);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (const m of scenery.marks) {
      ctx.fillStyle = m.c;
      ctx.beginPath();
      ctx.ellipse(cx + m.x * R, cy - R * 0.98 + m.y * R * 0.3, m.rx * R, m.ry * R, m.rot, 0, Math.PI * 2);
      ctx.fill();
    }
    const term = ctx.createLinearGradient(w * 0.15, 0, w * 1.05, h * 0.6);
    term.addColorStop(0, 'rgba(0,0,0,0)');
    term.addColorStop(0.55, 'rgba(0,0,0,0.25)');
    term.addColorStop(1, 'rgba(0,0,6,0.75)');
    ctx.fillStyle = term;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    const rimRadius = R * (mars ? 1.022 : 1.05);
    const atm = ctx.createRadialGradient(cx, cy, R * 0.985, cx, cy, rimRadius);
    atm.addColorStop(0, 'rgba(120,180,255,0)');
    atm.addColorStop(mars ? 0.45 : 0.28, mars ? 'rgba(236,155,112,0.38)' : 'rgba(140,200,255,0.55)');
    atm.addColorStop(mars ? 0.62 : 0.45, mars ? 'rgba(222,120,84,0.16)' : 'rgba(110,160,255,0.22)');
    atm.addColorStop(1, 'rgba(80,120,255,0)');
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(cx, cy, rimRadius, 0, Math.PI * 2);
    ctx.fill();
    // The blue planet, a small steady dot.
    ctx.fillStyle = '#9fd0ff';
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.16, 2.4 * dpr, 0, Math.PI * 2);
    ctx.fill();

    const scene = readFlightScene(deck.current,w,h);
    const sx = scene.x + scene.width/2;
    const sy = scene.y + scene.height*.48;
    const size = Math.min(70*dpr,scene.width*.18,scene.height*.25);
    // Markers for the deorbit burn.
    if (S.stage === 'deorbit' && !S.auto) {
      const r = Math.min(130*dpr,scene.width*.3,scene.height*.45);
      ctx.lineWidth = 2 * dpr;
      ctx.strokeStyle = '#5be3a4';
      ctx.beginPath();
      ctx.arc(sx - r, sy, 14 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - r - 10 * dpr, sy - 10 * dpr);
      ctx.lineTo(sx - r + 10 * dpr, sy + 10 * dpr);
      ctx.moveTo(sx - r + 10 * dpr, sy - 10 * dpr);
      ctx.lineTo(sx - r - 10 * dpr, sy + 10 * dpr);
      ctx.stroke();
      ctx.fillStyle = '#5be3a4';
      ctx.font = `${12 * dpr}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('retrograde', sx - r, sy + 30 * dpr);
      ctx.fillStyle = 'rgba(232,238,252,0.5)';
      ctx.fillText('direction of travel →', sx + r, sy + 30 * dpr);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.sin(S.ang) * r, sy - Math.cos(S.ang) * r);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    thrusterSound(S);
    drawStarship(ctx, sx, sy, S.ang, size, {
      now,
      thrust: S.stage === 'deorbit' && burning(S) ? 1 : 0,
      rcs: S.stage === 'tumble' || controls.paused ? 0 : S.appliedTurn,
      shield: true,
      lighting:sceneLighting, ambientDensity:0,
      lights: !(tumbling && Math.sin(now / 90) > 0.3),
    });
    // Debris torn off at the fold exit, relative to the ship.
    ctx.lineWidth = 1.8 * dpr;
    for (const p of S.sparks) if (p.rel) {
      ctx.strokeStyle = `rgba(255,${160 + Math.floor(80 * Math.min(1, p.life))},110,${Math.min(1, p.life * 1.3)})`;
      ctx.beginPath();
      ctx.moveTo(sx + p.x * dpr, sy + p.y * dpr);
      ctx.lineTo(sx + (p.x - p.vx * 0.03) * dpr, sy + (p.y - p.vy * 0.03) * dpr);
      ctx.stroke();
    }
    ctx.restore();
    if (tumbling) {
      // The fold exit: a white flash and streaks rushing outwards.
      if (S.stageT < 1.8 && !S.said.has('cold-flash')) {
        const k = 1 - S.stageT / 1.8;
        ctx.strokeStyle = `rgba(200,225,255,${0.5 * k})`;
        ctx.lineWidth = 1.5 * dpr;
        for (let i = 0; i < 70; i++) {
          const a = (i / 70) * Math.PI * 2 + i;
          const r0 = (0.1 + ((S.stageT * 1.4 + i * 0.137) % 1)) * Math.max(w, h) * 0.6;
          ctx.beginPath();
          ctx.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
          ctx.lineTo(w / 2 + Math.cos(a) * r0 * 1.25, h / 2 + Math.sin(a) * r0 * 1.25);
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(235,245,255,${k * k * 0.95})`;
        ctx.fillRect(0, 0, w, h);
      }
      const a = 0.18 + 0.12 * Math.sin(now / 160);
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(255,40,60,0)');
      vg.addColorStop(1, `rgba(255,40,60,${a})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawEntry(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, now: number, S: Sim) {
    const f = Math.max(0, Math.min(1, (S.alt - ENTRY_BOTTOM) / (ENTRY_TOP - ENTRY_BOTTOM)));
    // How hard the air is pushing back: strongest in the middle of the entry, and when steep.
    const band = Math.pow(Math.sin(Math.PI * (1 - f)), 0.6);
    // Modeled entry uses its current heating flux, never a time-based minimum glow.
    // The opening's simplified corridor uses its altitude band as a teaching cue.
    const I = route && S.entry ? Math.min(1,Math.max(0,S.heat/100)) : Math.min(1,band*(.45+S.heat/140));
    ctx.save();
    const k = reducedMotion ? 0 : (I * 5 + S.shake * 18) * dpr;
    ctx.translate(Math.sin(now/39)*k*.5,Math.sin(now/57+1.3)*k*.5);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    const top = arrival ? [8, 16, 40] : [6, 9, 22];
    const bot = arrival ? [70, 130, 200] : mars ? [147, 86, 62] : [90, 110, 160];
    const mixc = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
    sky.addColorStop(0, mixc([2, 3, 10], top, 1 - f));
    sky.addColorStop(1, mixc([12, 18, 40], bot, 1 - f));
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    if (f > 0.4) {
      stars.forEach((st) => {
        ctx.fillStyle = `rgba(255,255,255,${st.b * (f - 0.4)})`;
        ctx.fillRect(st.x * w, st.y * h * 0.7, 1.2 * dpr, 1.2 * dpr);
      });
    }
    // The planet's curved limb below, with its glowing air.
    const Rr = w * (1.2 + 3 * (1 - f));
    const hy = h * (0.78 + 0.1 * (1 - f));
    const pcx = w / 2;
    const pcy = hy + Rr;
    const rimRadius = Rr * (mars ? 1.025 : 1.06);
    const glowR = ctx.createRadialGradient(pcx, pcy, Rr * 0.99, pcx, pcy, rimRadius);
    glowR.addColorStop(0, mars ? 'rgba(237,158,120,0.34)' : 'rgba(150,200,255,0.6)');
    glowR.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = glowR;
    ctx.beginPath();
    ctx.arc(pcx, pcy, rimRadius, 0, Math.PI * 2);
    ctx.fill();
    const surf = ctx.createLinearGradient(0, hy, 0, h);
    surf.addColorStop(0, arrival ? '#4f86b0' : scenery.planet[0]);
    surf.addColorStop(1, arrival ? '#1d3550' : scenery.planet[2]);
    ctx.fillStyle = surf;
    ctx.beginPath();
    ctx.arc(pcx, pcy, Rr, 0, Math.PI * 2);
    ctx.fill();

    const scene = readFlightScene(deck.current,w,h);
    const sx = scene.x + scene.width*.5;
    const sy = scene.y + scene.height*.48;
    const size = Math.min(70*dpr,scene.width*.18,scene.height*.25);
    // Direction of travel on screen, and the ship turned so its shield leads.
    const gr = S.gamma * DEG;
    const vx = Math.cos(gr);
    const vy = -Math.sin(gr);
    const ang = Math.atan2(-vx, vy);
    // Speed streaks flowing past, against the travel direction.
    ctx.strokeStyle = `rgba(255,210,170,${0.2 * I})`;
    ctx.lineWidth = 1.5 * dpr;
    for (let i = 0; i < 34; i++) {
      const L = (60 + 80 * I) * dpr;
      const ox = ((i * 211 - now * 1.6 * vx) % (w * 1.3) + w * 1.3) % (w * 1.3) - w * 0.15;
      const oy = ((i * 97 - now * 1.6 * vy) % (h * 1.2) + h * 1.2) % (h * 1.2) - h * 0.1;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox - vx * L, oy - vy * L);
      ctx.stroke();
    }
    // Plasma: trailing streamers, then the ship, then the bow shock in front of the shield.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1;
      const off = (0.18 + 0.03 * i) * side * size;
      const L = size * (1.4 + 0.9 * I + 0.3 * Math.sin(now / 60 + i));
      const g = ctx.createLinearGradient(0, 0.35 * size, 0, 0.35 * size - L);
      g.addColorStop(0, `rgba(255,200,130,${0.55 * I})`);
      g.addColorStop(0.4, `rgba(255,110,60,${0.25 * I})`);
      g.addColorStop(1, 'rgba(255,80,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(off - 0.05 * size, 0.33 * size);
      ctx.quadraticCurveTo(off * 1.8, 0.35 * size - L * 0.5, off * 1.4 + Math.sin(now / 90 + i) * 0.08 * size, 0.35 * size - L);
      ctx.quadraticCurveTo(off * 1.2, 0.35 * size - L * 0.4, off + 0.05 * size, 0.33 * size);
      ctx.fill();
    }
    ctx.restore();
    drawStarship(ctx, sx, sy, ang, size, { now, shield: true, heat: Math.min(1,S.heat/100), lighting:sceneLighting, ambientDensity:params.rho0*Math.exp(-S.alt/params.scaleH) });
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    const bow = ctx.createRadialGradient(0, 0.3 * size, 0.1 * size, 0, 0.42 * size, 0.75 * size);
    bow.addColorStop(0, `rgba(255,250,230,${0.95 * I})`);
    bow.addColorStop(0.35, `rgba(255,190,110,${0.6 * I})`);
    bow.addColorStop(1, 'rgba(255,90,50,0)');
    ctx.fillStyle = bow;
    ctx.beginPath();
    ctx.ellipse(0, 0.5 * size, 0.62 * size, 0.32 * size, 0, 0, Math.PI);
    ctx.ellipse(0, 0.36 * size, 0.42 * size, 0.08 * size, 0, Math.PI, 0, true);
    ctx.fill();
    ctx.restore();
    // Sparks shed from the shield.
    for (let i = 0; I>.15 && !reducedMotion && !controls.paused && i < I * 6; i++)
      S.sparks.push({ x: sx + vx * 0.4 * size + (Math.random() - 0.5) * size * 0.6, y: sy + vy * 0.4 * size, vx: -vx * (300 + 400 * Math.random()) * dpr + (Math.random() - 0.5) * 80 * dpr, vy: -vy * (300 + 400 * Math.random()) * dpr + (Math.random() - 0.5) * 80 * dpr, life: 0.6 });
    ctx.lineWidth = 1.6 * dpr;
    for (const p of S.sparks) {
      const ox = p.rel ? sx : 0, oy = p.rel ? sy : 0, k = p.rel ? dpr : 1;
      ctx.strokeStyle = `rgba(255,${180 + Math.floor(70 * Math.min(1, p.life))},120,${Math.min(1, p.life * 1.4)})`;
      ctx.beginPath();
      ctx.moveTo(ox + p.x * k, oy + p.y * k);
      ctx.lineTo(ox + (p.x - p.vx * 0.02) * k, oy + (p.y - p.vy * 0.02) * k);
      ctx.stroke();
    }
    // A warm wash over the whole view at peak heating.
    const wash = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.8);
    wash.addColorStop(0, `rgba(255,150,80,${0.18 * I})`);
    wash.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const brakingHeight = (verticalSpeed: number) => fullThrustBrakingHeight(verticalSpeed,params.thrust,params.g);

  function drawDescent(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, now: number, S: Sim) {
    const d = S.d;
    const ground = terrain.height(d.x);
    const hAlt = Math.max(0, d.y - ground);
    // Metres per device pixel: the camera closes right in for the last few dozen metres.
    const scene = readFlightScene(deck.current,w,h);
    const mpp = Math.max(0.085 / dpr,(hAlt+22)/(.48*scene.height))/zoom;
    // Near the ground the camera drops so the landing site fills the view.
    const shipY = scene.y + scene.height * (0.4 + 0.18*(1-Math.min(1,hAlt/400)) + (opening && d.chute === 'open' && S.stage === 'descent' ? 0.12 : 0));
    const shipX = scene.x + scene.width/2;
    const X = (wx: number) => shipX + (wx - d.x) / mpp;
    const Y = (wy: number) => shipY - (wy - d.y) / mpp;
    ctx.save();
    if (S.shake > 0 && !reducedMotion) ctx.translate(Math.sin(now/39)*S.shake*7*dpr,Math.sin(now/57+1.3)*S.shake*7*dpr);
    // Sky: deep blue high up, warm haze near the ground, and a low sun.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    const solar = sceneLighting.sunAltitude;
    const night = solar < -6*DEG;
    const hi = Math.min(1, d.y / 10000);
    sky.addColorStop(0, night ? '#080e22' : arrival ? (hi > 0.5 ? '#0f2c5a' : '#2a5ea0') : mars ? (hi > 0.5 ? '#292437' : '#614640') : hi > 0.5 ? '#14224a' : '#29467a');
    sky.addColorStop(0.6, night ? '#1a2745' : arrival ? '#7fb0dc' : mars ? '#a76e55' : '#7b8fb0');
    sky.addColorStop(1, night ? '#283251' : arrival ? '#d7ecf5' : mars ? '#e2ae81' : '#e3b585');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    const sunX = w*.5+sceneLighting.screenX*w*.48;
    const sunY = Math.max(-160*dpr,shipY+ hAlt/mpp - Math.sin(solar)*scene.height*1.2);
    const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 160 * dpr);
    sun.addColorStop(0, 'rgba(255,250,232,1)');
    sun.addColorStop(0.1, 'rgba(255,236,190,0.95)');
    sun.addColorStop(0.3, 'rgba(255,210,150,0.25)');
    sun.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = sun;
    if (solar >= 0) ctx.fillRect(sunX - 160 * dpr, sunY - 160 * dpr, 320 * dpr, 320 * dpr);
    // Distant ridges, hazy, sliding slowly by.
    const horizonY = Y(ground) + 4 * dpr;
    for (const [li, layer] of scenery.ridges.entries()) {
      ctx.fillStyle = layer.c;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const shift = (d.x / mpp) * layer.par;
      for (let px = 0; px <= w + 8; px += 8 * dpr) {
        const u = (px + shift) / (w * 0.5);
        let yy = 0;
        for (const hm of layer.h) yy += hm.a * Math.sin(u * hm.k + hm.p);
        ctx.lineTo(px, Math.min(horizonY, horizonY - (layer.base + yy) * dpr * (li === 0 ? 1 : 0.7)));
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    // Clouds we drop through.
    for (const c of scenery.clouds) {
      const cx = X(c.x + d.x * 0.0);
      const cy = Y(c.y);
      const rx = c.w / mpp;
      if (cx + rx < -50 || cx - rx > w + 50 || cy < -100 || cy > h + 100) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      g.addColorStop(0, 'rgba(255,250,245,0.55)');
      g.addColorStop(1, 'rgba(255,245,240,0)');
      ctx.fillStyle = g;
      // Diffuse cloud layers, with no hard-edged overlapping bubble shapes.
      ctx.save();ctx.translate(cx,cy);ctx.scale(1,.16);
      const haze=ctx.createRadialGradient(0,0,rx*.08,0,0,rx);
      haze.addColorStop(0,'rgba(237,235,226,.2)');haze.addColorStop(.45,'rgba(237,235,226,.13)');haze.addColorStop(1,'rgba(237,235,226,0)');
      ctx.fillStyle=haze;ctx.fillRect(-rx,-rx,2*rx,2*rx);ctx.restore();
    }
    // Terrain with a lit rim and scattered rocks.
    const step = 3 * dpr;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let px = 0; px <= w + step; px += step) {
      const wx = d.x + (px - shipX) * mpp;
      ctx.lineTo(px, Y(terrain.height(wx)));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const tg = ctx.createLinearGradient(0, Y(ground) - 50 * dpr, 0, h);
    tg.addColorStop(0, arrival ? '#5a7d4f' : mars ? '#a45d3e' : '#7b6649');
    tg.addColorStop(1, arrival ? '#1f2d1c' : mars ? '#39231c' : '#2c241a');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.save();ctx.clip();
    surfaceTexture(ctx,mars?'sand':'regolith',{x:0,y:0,width:w,height:h},Math.max(10*dpr,8/mpp),X(0),Y(0),.8,.65);
    ctx.restore();
    ctx.strokeStyle = arrival ? 'rgba(200,240,190,0.35)' : 'rgba(255,215,160,0.35)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    for (let px = 0; px <= w + step; px += step) {
      const wx = d.x + (px - shipX) * mpp;
      if (px) ctx.lineTo(px, Y(terrain.height(wx)));
      else ctx.moveTo(px, Y(terrain.height(wx)));
    }
    ctx.stroke();
    if (mpp < 4) {
      const cell = 6;
      const i0 = Math.floor((d.x - (w / 2) * mpp) / cell);
      const i1 = Math.ceil((d.x + (w / 2) * mpp) / cell);
      for (let i = i0; i <= i1; i++) {
        const r = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        if (Math.abs(r) < 0.55) continue;
        const wx = i * cell + Math.abs(r) * cell;
        const rr = (0.3 + Math.abs(r) * 0.9) / mpp;
        ctx.fillStyle = 'rgba(30,24,18,0.55)';
        ctx.beginPath();
        ctx.ellipse(X(wx), Y(terrain.height(wx)) + rr * 0.3, rr, rr * 0.55, 0, Math.PI, 0);
        ctx.fill();
      }
    }
    // Ice field tint and feature labels.
    ctx.font = `${12 * dpr}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    for (const f of terrain.features) {
      const x0 = X(f.x0);
      const x1 = X(f.x1);
      if (x1 < 0 || x0 > w || opening) continue;
      if (f.kind === 'ice') {
        ctx.fillStyle = 'rgba(220,240,255,0.7)';
        for (let px = Math.max(0, x0); px < Math.min(w, x1); px += step) {
          const wx = d.x + (px - shipX) * mpp;
          ctx.fillRect(px, Y(terrain.height(wx)) - 1, step + 1, 4 * dpr);
        }
      }
      const mid = (f.x0 + f.x1) / 2;
      const top = Math.min(Y(terrain.height(f.x0)), Y(terrain.height(mid)), Y(terrain.height(f.x1))) - 26 * dpr;
      const col = f.kind === 'ice' ? '#bfe6ff' : f.kind === 'hill' ? '#ffc46b' : '#5be3a4';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5 * dpr;
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.beginPath();
      ctx.moveTo(Math.max(-10, x0), top + 10 * dpr);
      ctx.lineTo(Math.max(-10, x0), top);
      ctx.lineTo(Math.min(w + 10, x1), top);
      ctx.lineTo(Math.min(w + 10, x1), top + 10 * dpr);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.fillText(opening ? f.label.split(' — ')[0] : f.label, Math.max(60 * dpr, Math.min(w - 60 * dpr, (Math.max(0, x0) + Math.min(w, x1)) / 2)), top - 6 * dpr);
    }
    // Predicted path with no thrust (assist modes): where we'd hit.
    if (assist && S.stage === 'descent' && !opening) {
      if (!hop && d.vy < -8) {
        const brake = Y(ground + brakingHeight(d.vy));
        if (brake > 10 * dpr && brake < h - 10 * dpr) {
          ctx.strokeStyle = '#a5ddff'; ctx.setLineDash([4 * dpr, 4 * dpr]); ctx.lineWidth = dpr;
          ctx.beginPath();ctx.moveTo(w * .29, brake);ctx.lineTo(w * .71, brake);ctx.stroke();ctx.setLineDash([]);
          ctx.fillStyle = '#d1ecff';ctx.font = `${11 * dpr}px Inter, sans-serif`;ctx.textAlign = 'left';
          ctx.fillText('Estimated braking height', w * .29, brake - 4 * dpr);
        }
      }
      let p = { ...d };
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 60; i++) {
        for (let k = 0; k < 5; k++) p = stepDescent(params, p, { turn: 0, throttle: 0 }, 0.05);
        if (p.y < terrain.height(p.x)) {
          ctx.strokeStyle = 'rgba(255,107,125,0.9)';
          ctx.lineWidth = 2 * dpr;
          ctx.beginPath();
          ctx.arc(X(p.x), Y(terrain.height(p.x)), 6 * dpr, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        ctx.fillRect(X(p.x) - dpr, Y(p.y) - dpr, 2 * dpr, 2 * dpr);
      }
    }
    // The jettisoned heat shield, tumbling away below us.
    if (S.shieldDrop) {
      const q = S.shieldDrop;
      if (q.y > terrain.height(q.x)) {
        ctx.save();
        ctx.translate(X(q.x), Y(q.y));
        ctx.rotate(q.rot);
        const r = Math.max(6 * dpr, 2.6 / mpp);
        ctx.fillStyle = '#5b3f2c';
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,140,70,0.5)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.8, r * 0.16, 0, 0, Math.PI);
        ctx.fill();
        ctx.restore();
      }
    }
    // Dust.
    for (const p of S.dust) {
      const a = Math.max(0, p.life / 1.5);
      ctx.fillStyle = arrival ? `rgba(225,232,240,${a * 0.5})` : `rgba(205,175,135,${a * 0.55})`;
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), (3 + (1.5 - p.life) * 5) * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    if (lights) {
      const beam = ctx.createRadialGradient(w / 2, horizonY, 0, w / 2, horizonY, 130 * dpr);
      beam.addColorStop(0, 'rgba(219,236,255,.38)'); beam.addColorStop(1, 'rgba(219,236,255,0)');
      ctx.fillStyle = beam; ctx.fillRect(0, horizonY - 100 * dpr, w, 260 * dpr);
    }
    // The surface waypoint is drawn in world coordinates and points off-screen as needed.
    const marker = hop ? hopTo : waypoint?.x ?? s.outcome?.approach?.pad?.x;
    if (hop && showGhost && hopGhost && S.stage === 'descent') {
      ctx.strokeStyle = '#b99ce6';ctx.lineWidth = 1.4*dpr;ctx.setLineDash([4*dpr,4*dpr]);ctx.beginPath();
      hopGhost.trace.forEach((p,i)=>i?ctx.lineTo(X(p.x),Y(p.y)):ctx.moveTo(X(p.x),Y(p.y)));
      ctx.stroke();ctx.setLineDash([]);
    }
    if (marker !== undefined && flags && S.stage === 'descent') {
      const fx = X(marker);
      const fy = Y(terrain.height(marker));
      if (hop) {
        ctx.strokeStyle = '#92cbffb0';ctx.lineWidth = dpr;ctx.setLineDash([4*dpr,3*dpr]);
        ctx.beginPath();ctx.ellipse(fx,fy,Math.max(7*dpr,125/mpp),5*dpr,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      }
      if (fx > -20 && fx < w + 20) {
        const ph = Math.max(40 * dpr, 12 / mpp);
        ctx.strokeStyle = '#e8eefc';
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy - ph);
        ctx.stroke();
        ctx.fillStyle = '#6cc4ff';
        const wv = reducedMotion ? 0 : Math.sin(now / 200) * 3 * dpr;
        ctx.beginPath();
        ctx.moveTo(fx, fy - ph);
        ctx.lineTo(fx + ph * 0.5, fy - ph * 0.85 + wv);
        ctx.lineTo(fx, fy - ph * 0.7);
        ctx.fill();
      } else {
        const right = fx > w;
        const ax = right ? w - 26 * dpr : 26 * dpr;
        const ay = Math.max(80 * dpr, Math.min(h - 80 * dpr, fy));
        ctx.fillStyle = '#6cc4ff';
        ctx.beginPath();
        ctx.moveTo(ax + (right ? 14 : -14) * dpr, ay);
        ctx.lineTo(ax, ay - 10 * dpr);
        ctx.lineTo(ax, ay + 10 * dpr);
        ctx.fill();
        ctx.font = `${12 * dpr}px Inter, sans-serif`;
        ctx.textAlign = right ? 'right' : 'left';
        ctx.fillText(`${hop ? 'flag' : 'waypoint'} ${fmtKm(Math.abs(marker - d.x))}`, ax + (right ? -6 : 6) * dpr, ay - 16 * dpr);
      }
    }
    // Sewn canopy panels retain the live chute state and suspension geometry.
    const size = Math.min(scene.height*.3,Math.max(36*dpr,7/mpp));
    const sx = X(d.x);
    const sy = Y(d.y) - size * 0.55;
    if ((d.chute === 'open' || d.chute === 'torn') && S.stage !== 'landed') {
      const cx = sx - Math.sin(d.th) * size * 2.8;
      const cy = sy - size * 2.8;
      const br = 1 + 0.04 * Math.sin(now / 240);
      const cw = size * 1.35 * br;
      const ch = size * 0.75 / br;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = dpr;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        ctx.moveTo(sx, sy - size * 0.55);
        ctx.lineTo(cx - cw + (2 * cw * i) / 4, cy);
      }
      ctx.stroke();
      if (d.chute === 'open') {
        const gores = 8;
        for (let i = 0; i < gores; i++) {
          const u0 = -1 + 2*i/gores, u1 = -1 + 2*(i+1)/gores;
          const fabric=ctx.createLinearGradient(cx-cw,cy-ch,cx+cw,cy+ch*.1);
          const orange=i%2===0;
          fabric.addColorStop(0,orange?'#af6947':'#c6c3b6');
          fabric.addColorStop(.38,orange?'#cb895e':'#e2dfd0');
          fabric.addColorStop(.72,orange?'#986044':'#aaa99e');
          fabric.addColorStop(1,orange?'#543e35':'#666c69');
          ctx.fillStyle=fabric;
          ctx.beginPath();
          ctx.moveTo(cx, cy-ch);
          ctx.bezierCurveTo(cx+u0*cw*.55,cy-ch,cx+u0*cw,cy-ch*.55,cx+u0*cw,cy);
          ctx.quadraticCurveTo(cx+(u0+u1)*cw/2,cy+ch*.045,cx+u1*cw,cy);
          ctx.bezierCurveTo(cx+u1*cw,cy-ch*.55,cx+u1*cw*.55,cy-ch,cx,cy-ch);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle='rgba(60,65,62,.5)';ctx.lineWidth=Math.max(.45*dpr,size*.008);ctx.stroke();
          // Fine seam stitching follows the same gore, never a new drag area.
          ctx.save();ctx.clip();ctx.strokeStyle='rgba(235,229,206,.17)';ctx.lineWidth=.45*dpr;
          for(let seam=0;seam<3;seam++){ctx.beginPath();ctx.ellipse(cx,cy,cw*(.45+seam*.19),ch*(.45+seam*.19),0,Math.PI,Math.PI*2);ctx.stroke();}ctx.restore();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw, ch * 0.18, 0, 0, Math.PI);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#ff8a3d';
        ctx.lineWidth = 2 * dpr;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(cx + (i - 1.5) * size * 0.4, cy);
          ctx.lineTo(cx + (i - 1.5) * size * 0.5 + Math.sin(now / 80 + i) * 6 * dpr, cy - size * 0.8);
          ctx.stroke();
        }
      }
    }
    const thr = S.stage === 'descent' && !controls.paused && !assistDialog ? S.thr : 0;
    const legs = Math.max(0, Math.min(1, (450 - hAlt) / 250));
    // Light falling on the ground under a firing engine.
    if (thr && hAlt < 150) {
      const gx = sx;
      const gy = Y(ground);
      const lg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 90 * dpr);
      lg.addColorStop(0, `rgba(255,190,120,${0.45 * (1 - hAlt / 150)})`);
      lg.addColorStop(1, 'rgba(255,170,100,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(gx - 90 * dpr, gy - 90 * dpr, 180 * dpr, 180 * dpr);
    }
    drawStarship(ctx, sx, sy, d.th, size, { now, thrust: thr, rcs: S.stage === 'descent' && !controls.paused ? S.appliedTurn : 0, shield: false, legs, lighting:sceneLighting, ambientDensity:params.rho0*Math.exp(-Math.max(0,d.y)/params.scaleH) });
    ctx.restore();
  }

  const waypointRange = waypoint === null ? null : waypoint.x - sim.current.d.x;
  const STAGE_LABEL: Record<Stage, string> = { cabin: 'Cabin', tumble: 'Fold exit', stabilize: 'Stop the spin', deorbit: 'Deorbit burn', entry: 'Entry', descent: 'Descent', landed: 'Landed' };
  const flightStage = STAGE_LABEL[stage];
  const coldOn = opening && hud.cold >= 0;
  const inCabin = stage === 'cabin';
  const echoFlies = stage === 'deorbit' && !!sim.current.auto; // the burn shot: nothing to steer
  const aftermath = opening && stage === 'landed' && hud.st < after().panel;
  // Once the shield separates there is nothing left to steer; the controls step aside for the shot.
  const entryOutro = opening && stage === 'entry' && outroOf(sim.current.alt) >= 0.25;
  const flightStatus = s.settings.flightPractice ? 'Practice · unscored'
    : manualRequired && s.piloting.assisted.length ? 'Assisted · unscored'
    : manualRequired ? 'Manual flight required' : flightStage;
  const steeringHeld = controls.held.left || controls.held.right;
  const retrogradeTarget = stage === 'descent' ? descentRetrograde(hud.hs, hud.vs) : null;
  const assistedSteering = echoFly || sim.current.rescued;
  let holdStatus: string | null = null;
  if (assistedSteering) holdStatus = 'ECHO steering';
  else if (steeringHeld && attitude.hold !== 'off') holdStatus = 'Manual steering · hold resumes on release';
  else if (attitude.retrogradeDrop) holdStatus = `Retrograde ended · ${RETROGRADE_ISSUE[attitude.retrogradeDrop]}`;
  else if (attitude.hold === 'level') holdStatus = 'Target upright · 0°';
  else if (attitude.hold === 'retrograde') {
    const target = stage === 'deorbit' ? DEORBIT_RETROGRADE : retrogradeTarget?.angle;
    if (target != null) holdStatus = `Target ${Math.round(target / DEG)}°`;
  } else if (attitudePolicy.available && retrogradeTarget?.issue) holdStatus = `Retrograde · ${RETROGRADE_ISSUE[retrogradeTarget.issue]}`;
  const selectHold = (hold: AttitudeHold) => {
    if (hold === 'retrograde' && stage === 'descent') {
      const { vx, vy } = sim.current.d;
      const { issue } = descentRetrograde(vx, vy);
      if (issue) { applyAttitudeHold('kill-rotation', issue); return; }
    }
    applyAttitudeHold(hold);
  };
  const attitudeControls = (
    <div className="flight-hold">
      {attitudePolicy.available && !assistedSteering ? (
        <label>
          <span className="meter-label">Nose direction</span>
          <select aria-label="Attitude hold" aria-describedby="selected-hold-explanation" value={attitude.hold} onChange={e=>selectHold(e.currentTarget.value as AttitudeHold)}>
            <option value="off">Off</option>
            <option value="kill-rotation">Kill Rotation</option>
            {stage === 'descent' && <option value="level">Level</option>}
            <option value="retrograde" disabled={!!retrogradeTarget?.issue && attitude.hold !== 'retrograde'}>Retrograde</option>
          </select>
        </label>
      ) : !assistedSteering && <div className="meter-label">Attitude hold · Off</div>}
      {holdStatus && <div className="flight-hold-status">{holdStatus}</div>}
      {!assistedSteering && <p id="selected-hold-explanation" className="flight-hold-explanation">{holdExplanation(attitude.hold,stage==='descent')}</p>}
      <button className="btn small" onClick={()=>{controls.pause(true);setHoldHelp(true);}}>Explain holds</button>
    </div>
  );

  return (
    <div ref={deck} className={`screen prologue flight-screen${opening ? ' opening' : ''}`} role="region" aria-label="Landing flight" tabIndex={-1}>
      {use3D && <div ref={host3d} className="scene3d" aria-hidden="true" />}
      <CanvasView draw={draw} transparent={use3D} />
      <div className={`flight-caption-slot${coldOn || inCabin ? ' cold-hidden' : ''}`} data-feedback-slot role="region" aria-label="Flight feedback" tabIndex={0} />
      {!opening && <div className="flight-view-label">{stage==='landed'?'Touchdown · local terrain':'Live flight · external guidance view · craft enlarged'}</div>}
      {coldOn && <ColdOpen t={hud.cold} onSkip={endCold} reducedMotion={reducedMotion} />}
      {inCabin && !coldOn && <CabinHud phase={hud.wake.phase} t={hud.wake.t} pull={hud.wake.pull} calls={hud.wake.calls.length} gaps={hud.wake.calls.slice(1).map((c, i) => c - hud.wake.calls[i])}
        line={line} paused={controls.paused} toggleHolds={s.accessibility.toggleHolds}
        onHold={(on) => { cabinInput.current.hold = on; }} onCall={() => { cabinInput.current.call = true; }} onSkip={startBurnShot} onPause={() => controls.pause(true)} />}
      {opening && controls.paused && (coldOn || stage === 'cabin' || stage === 'landed') && (
        <div className="opening-paused panel" role="dialog" aria-label="Paused">
          <span className="meter-label">Paused</span>
          <button className="btn primary" autoFocus onClick={() => controls.pause(false)}>▶ Resume</button>
        </div>
      )}
      {opening && (stage === 'descent' || (aftermath && hud.st < after().panel - 0.9)) && <button className="btn small ghost landing-skip" onClick={skipLanding}>Skip landing</button>}
      {opening && !coldOn && hud.blackout && <Blackout />}
      {opening && ((stage === 'entry' && hud.st < 4.5) || (stage === 'descent' && hud.timelapse)) && <div className="timelapse mono" aria-live="polite">TIME-LAPSE ▸▸</div>}
      {opening && stage === 'entry' && hud.asking >= 0 && (
        <div className="power-choice panel" role="dialog" aria-label="Power bus failing: choose what to keep">
          <div className="meter-label">Power bus failing</div>
          <div className="power-options">
            <button className="btn" onClick={() => choosePower('computer')}><b>Keep the computer</b><span>ECHO helps hold the corridor. The pods get cold.</span></button>
            <button className="btn" onClick={() => choosePower('pods')}><b>Keep the pods warm</b><span>You fly the corridor alone. Rougher ride.</span></button>
          </div>
          <div className="power-timer"><i style={{ width: `${Math.max(0, 100 - hud.asking / 8 * 100)}%` }} /></div>
        </div>
      )}
      {opening && stage === 'landed' && hud.st >= after().day && hud.st < after().day + 3.4 && <DayOne t={hud.st - after().day} />}
      {(stage==='entry'||stage==='descent'||stage==='deorbit')&&!opening&&<FlightReadings pause={()=>controls.pause(true)} values={stage==='entry'?[
        {label:'Altitude',value:`${(sim.current.alt/1000).toFixed(1)} km`},
        {label:'Flight path',value:`${hud.gamma.toFixed(1)}°`},
        {label:'Speed',value:route?`${(Math.hypot(hud.vs,hud.hs)/1000).toFixed(2)} km/s`:'Not modeled'},
        {label:'Shield load',value:`${hud.heat.toFixed(0)}%`,tone:hud.heat>70?'red':''},
        {label:'Air load',value:route?`${(hud.q/1000).toFixed(1)} kPa`:'Not modeled'},
        {label:'Lift aid',value:assist?'On':'Off'},
      ]:stage==='deorbit'?[
        {label:'Heading',value:`${Math.round(angleDifference(sim.current.ang,0)/DEG)}°`},
        {label:'Burn progress',value:`${Math.round(hud.x*100)}%`},
        {label:'Nose hold',value:attitude.hold},
      ]:[
        {label:'Altitude AGL',value:fmtKm(hud.alt)},
        {label:hud.vs>.05?'Climbing':'Falling',value:`${Math.abs(hud.vs).toFixed(1)} m/s`,tone:-hud.vs>(assist?5:4)&&hud.alt<200?'red':''},
        {label:'Drift',value:`${hud.hs.toFixed(1)} m/s`},
        {label:'Tilt / hold',value:<>{hud.tilt.toFixed(0)}°<small className="flight-primary-hold">{assistedSteering?'ECHO':steeringHeld?'Manual':{'off':'Off','kill-rotation':'Kill spin','level':'Level','retrograde':'Retrograde'}[attitude.hold]}</small></>},
        {label:hop?'Pad distance':'Chute',value:hop?fmtKm(Math.abs(hopTo-sim.current.d.x)):hud.chute!=='stowed'?hud.chute:chuteAvailable(params,sim.current.d)?'In range':'Wait to slow'},
        {label:'Descent fuel',value:`${(hud.fuel*100).toFixed(0)}%`},
      ]}>{close=><>
        <dl className="kv"><dt>Dynamic pressure</dt><dd>{hud.q.toFixed(0)} Pa</dd><dt>Chute maximum</dt><dd>{params.chuteMaxQ.toFixed(0)} Pa</dd><dt>Ground</dt><dd>{hud.site}</dd>{assist&&stage==='descent'&&!hop&&<><dt>Full upright braking height estimate</dt><dd>{fmtKm(brakingHeight(hud.vs))}</dd></>}</dl>
        <p>Altitude is above local ground. Nose direction changes steering, not throttle. The descent tank is separate from launch fuel.</p>
        {(stage==='descent'||stage==='deorbit')&&attitudePolicy.available&&!assistedSteering&&<label className="field">Nose direction
          <select aria-label="Paused attitude hold" value={attitude.hold} onChange={e=>selectHold(e.currentTarget.value as AttitudeHold)}>
            <option value="off">Off</option><option value="kill-rotation">Kill Rotation</option>{stage==='descent'&&<option value="level">Level</option>}<option value="retrograde" disabled={!!retrogradeTarget?.issue&&attitude.hold!=='retrograde'}>Retrograde</option>
          </select><span>{holdExplanation(attitude.hold,stage==='descent')}</span>
        </label>}
        {stage==='descent'&&<div className="row cruise-wrap"><button className="btn" onClick={()=>{close();setViewOptions(true);}}>Landing view</button>
          {!hop&&<button className="btn" aria-pressed={coast} disabled={!mayCoast&&!coast} onClick={()=>{close();setCoastPlayback(!coast);}}>{coast?'Coast playback · 4×':'Quiet descent · 4×'}</button>}
        </div>}
        {opening&&<button className="btn" onClick={()=>{close();openScan();}}>Scan landing terrain</button>}
      </>}
      </FlightReadings>}
      {stage !== 'landed' && !coldOn && !inCabin && <FlightToolbar title={hop ? 'Surface hop' : arrival ? (sys.features.real ? 'Earth landing' : 'Destination landing') : mars ? 'Mars arrival' : 'Arrival'}
        status={flightStatus} controls={controls} phase={stage}
        tools={<>
          {arrival && stage === 'descent' && s.outcome?.approach?.pad && <div className="flight-waypoint" aria-label="Selected destination pad">
            <strong>{s.outcome.approach.pad.label}</strong><span>{fmtKm(Math.abs(s.outcome.approach.pad.x - sim.current.d.x))}</span>
          </div>}
          {opening && waypoint && waypointRange !== null && <div className="flight-waypoint" aria-label="Landing waypoint">
            <span aria-hidden="true">◇</span> <b>{landingSiteName(waypoint.kind)}</b>
            <span>{Math.abs(waypointRange) < 20 ? 'Below' : `${waypointRange < 0 ? 'Left' : 'Right'} · ${fmtKm(Math.abs(waypointRange))}`}</span>
          </div>}
          {hop && hopStartedAt.current === null && <button className="btn small" onClick={() => {
          const current = useGame.getState();
          if (hopStartedAt.current !== null) return;
          stopRumble();
          useGame.setState({ ...current.hop?.trackers, phase:'play', screen:'map', hop:null });
        }}>Return to map</button>}{false && opening && stage === 'descent' && <button className="btn small flight-secondary-tool" aria-label="Scan landing terrain" aria-expanded={!!scan} ref={scanToggle}
          onClick={scan ? closeScan : openScan}>Scan terrain</button>}
          {stage==='descent'&&!hop&&!opening&&<button className="btn small flight-secondary-tool" aria-pressed={coast} disabled={!mayCoast&&!coast} title="Same flight physics at 4× playback. Normal time resumes before the approach, or when you steer or use thrust." onClick={()=>setCoastPlayback(!coast)}>{coast?'Coast playback · 4×':'Quiet descent · 4×'}</button>}
          {stage === 'descent' && !opening && <button className="btn small flight-secondary-tool" aria-expanded={viewOptions} onClick={() => {controls.pause(true);setViewOptions(true);}}>Landing view</button>}
          {opening && <button className="btn small ghost opening-skip" onClick={() => { if (skipArm) skip(); else { setSkipArm(true); setTimeout(() => setSkipArm(false), 3000); } }}>{skipArm ? 'Skip opening?' : 'Skip'}</button>}</>}>
        {opening && <p><button className="btn small" onClick={skip}>Skip the opening</button></p>}
        {stage==='tumble'||stage==='stabilize'?<p>Watch the spin readout. Tap the direction shown to oppose rotation, then release the controls and let the ship settle. Throttle and landing controls come later.</p>:stage==='deorbit'?<p>Align the nose with the green burn marker, then hold the burn. An attitude hold can help keep the heading; you still decide when to fire.</p>:stage==='entry'?<p>Keep the flight-path angle inside the corridor. Left makes the path shallower; right makes it steeper. Watch the heat and pressure.</p>:<>
          {hop?<p>Build upward speed before tilting toward your pad. Near the pad, cancel sideways motion and use thrust to settle.</p>:<p>Tilt to control drift and use the throttle to slow the fall. Deploy the parachute within its pressure envelope. The braking-height estimate assumes immediate full upright thrust; allow extra height for your reaction and lower throttle.</p>}
          <p>Land nearly upright, with little sideways drift and vertical speed below {assist?5:4} m/s.</p>
          {!hop&&<details><summary>Quiet descent playback</summary><p>Optional 4× playback runs the same physics while the chute is open and the ship is stable. Normal time resumes at least 350 m above the surface, or when you steer or use thrust. It never flies the braking burn for you.</p></details>}
          {mars&&!hop&&<p>Mars’s thin atmosphere provides less drag. Start the engine burn while you still have height to brake.</p>}
        </>}
        {(stage==='deorbit'||stage==='descent')&&<details><summary>Steering menu and terminology</summary><AttitudeGuide descent={stage==='descent'}/></details>}
      </FlightToolbar>}
      {!coldOn && !inCabin && <div className={`prologue-echo panel ${opening ? 'echo-cine' : ''}`} role="region" aria-live="polite" aria-label="Flight instructions" tabIndex={0} data-flight-reading>
        <span className="mono blue" style={{ fontSize: 11, letterSpacing: '0.14em' }}>
          ECHO
        </span>
        <div key={opening ? line : undefined} className={opening ? 'echo-line' : undefined}>{line}</div>
      </div>}
      {holdHelp && <Modal onClose={()=>setHoldHelp(false)}><h2>Understand the steering menu</h2><AttitudeGuide descent={stage==='descent'}/><button className="btn primary" onClick={()=>setHoldHelp(false)}>Back to paused flight</button></Modal>}
      {viewOptions && stage === 'descent' && <Modal onClose={()=>setViewOptions(false)}>
        <h2>Landing view · camera and markers</h2><p>These change what you see. They do not steer, brake or choose a landing site. Flight stays paused while you adjust them; resume when you are ready.</p>
        <label className="field">Camera zoom <input type="range" aria-label="Camera zoom" min=".7" max="1.8" step=".1" value={zoom} onChange={e => setZoom(e.target.valueAsNumber)} /></label>
        <button className="btn small" aria-pressed={flags} onClick={() => setFlags(!flags)}>Landing flag</button>
        <p className="faint">The flag marks your landing waypoint. In the opening, use Scan terrain to compare sites and choose a waypoint; a destination landing uses your selected pad.</p>
        <button className="btn small" aria-pressed={lights} onClick={() => setLights(!lights)}>Landing lights</button>
        <p className="faint">Lights make the ground easier to see near the ship.</p>
        {hopGhost && <button className="btn small" aria-pressed={showGhost} onClick={() => setShowGhost(!showGhost)}>Best-flight ghost</button>}
        <button className="btn primary" onClick={()=>setViewOptions(false)}>Back to paused flight</button>
      </Modal>}
      {stage !== 'landed' && !coldOn && !opening && (!hop || hopStartedAt.current === null) && (
        <button className="btn small ghost prologue-skip" onClick={() => { if (s.settings.flightPractice) leaveFlightPractice(); else if (manualRequired) { controls.pause(true); setAssistDialog(true); } else skip(); }}>
          {hop ? 'Fast-forward with ECHO' : s.settings.flightPractice ? 'Exit practice' : manualRequired ? 'ECHO landing' : 'Skip'}
        </button>
      )}

      {opening && stage !== 'landed' && scan && <LandingScan terrain={terrain} sites={scan.sites} fromX={scan.fromX}
        waypoint={waypoint} panel={scanPanel} onClose={closeScan}
        onSelect={(site) => { setWaypoint(site); closeScan(); if (site) sfx('log'); }} />}

      {stage === 'tumble' && !coldOn && <div className="prologue-alert">CONTROLS NOT RESPONDING</div>}

      {stage==='stabilize'&&!opening&&<div className="prologue-spin panel" role="status">Spin {Math.abs(sim.current.spin/DEG).toFixed(1)}°/s · {Math.abs(sim.current.spin)<.1?'Hold steady':sim.current.spin>0?'Tap left to counter rotation':'Tap right to counter rotation'}</div>}
      {stage === 'deorbit' && !opening && (
        <div className="prologue-gauge panel">
          <div className="meter-label">Deorbit burn</div>
          <div className="meter" style={{ width: 160 }}>
            <i style={{ width: `${hud.x * 100}%` }} />
          </div>
        </div>
      )}
      {stage === 'deorbit' && !opening && <div className="flight-attitude flight-attitude-holds flight-attitude-alignment panel">
        <span className="meter-label">Heading</span>
        <strong className="mono">{Math.round(angleDifference(sim.current.ang, 0) / DEG)}°</strong>
        {attitudeControls}
      </div>}

      {stage === 'entry' && !opening && (
        <div className="prologue-corridor panel">
          <div className="meter-label">Flight path</div>
          <div className="flight-hold-status">{route ? 'Entry lift guidance' : 'Entry corridor aid'} · {assist ? (steeringHeld ? 'Manual steering' : 'On') : 'Off'}</div>
          {!route && <div className="corridor">
            <div
              className="band"
              style={{ top: `${(-CORRIDOR[1] / 14) * 100}%`, height: `${((CORRIDOR[1] - CORRIDOR[0]) / 14) * 100}%` }}
            />
            <div className="needle" style={{ top: `${Math.max(0, Math.min(100, (-hud.gamma / 14) * 100))}%` }} />
          </div>}
          <div className="mono" style={{ fontSize: 12 }}>{hud.gamma.toFixed(1)}°</div>
          {route && <div className="mono" style={{ fontSize: 11 }}>{(Math.hypot(hud.vs, hud.hs) / 1000).toFixed(2)} km/s · {(hud.q / 1000).toFixed(1)} kPa</div>}
          <div className="meter-label" style={{ marginTop: 8 }}>
            {route ? 'Shield load' : 'Heat'}
          </div>
          <div className="meter" style={{ width: 70 }}>
            <i style={{ width: `${Math.min(100, hud.heat)}%`, background: hud.heat > 70 ? 'var(--red)' : 'var(--amber)' }} />
          </div>
          <div className="faint" style={{ fontSize: 11, marginTop: 6 }}>◀ nose up · shallower</div>
          <div className="faint" style={{ fontSize: 11 }}>▶ nose down · steeper</div>
        </div>
      )}
      {stage === 'descent' && !opening && <AttitudeIndicator angle={hud.tilt} label="Tilt" value={`${Math.round(hud.tilt)}°`}>{attitudeControls}</AttitudeIndicator>}

      {stage === 'descent' && !opening && (
        <div className="prologue-hud panel" role="region" aria-label="Flight telemetry · scroll for all readings" tabIndex={0} data-flight-reading>
          <dl className="kv">
            <dt>Altitude</dt>
            <dd>{hud.alt > 1000 ? `${(hud.alt / 1000).toFixed(2)} km` : `${hud.alt.toFixed(0)} m`}</dd>
            <dt>{hud.vs > 0.05 ? 'Climbing' : 'Falling'}</dt>
            <dd className={-hud.vs > (assist ? 5 : 4) && hud.alt < 200 ? 'red' : ''}>{Math.abs(hud.vs).toFixed(1)} m/s</dd>
            <dt>Drifting</dt>
            <dd className={Math.abs(hud.hs) > 3 && hud.alt < 200 ? 'amber' : ''}>{hud.hs.toFixed(1)} m/s</dd>
            <dt>Tilt</dt>
            <dd>{hud.tilt.toFixed(0)}°</dd>
            {!hop && <><dt>Dynamic pressure</dt><dd>{hud.q.toFixed(0)} Pa</dd>
              <dt>Chute envelope</dt><dd>{chuteAvailable(params, sim.current.d) ? 'In range' : 'Wait to slow'} · {params.chuteMaxQ.toFixed(0)} Pa max</dd></>}
            {assist && !hop && <><dt>Estimated braking height</dt><dd>{fmtKm(brakingHeight(hud.vs))}</dd></>}
            <dt>Below</dt>
            <dd>{hud.site === 'rough' ? 'rough ground' : hud.site}</dd>
            {hop && (
              <>
                <dt>To the flag</dt>
                <dd className="blue">{fmtKm(Math.abs(hopTo - sim.current.d.x))}</dd>
              </>
            )}
          </dl>
          <div className="meter-label" style={{ marginTop: 6 }}>
            {hop ? 'Hop fuel' : 'Descent tank'}
          </div>
          <div className="meter" style={{ width: '100%' }}>
            <i style={{ width: `${hud.fuel * 100}%`, background: hud.fuel < 0.2 ? 'var(--red)' : 'var(--blue)' }} />
          </div>
          <div className="faint" style={{ fontSize: 11, marginTop: 4 }}>
            {assist&&!hop&&<span>Braking height assumes immediate full upright thrust. React earlier and allow extra height for lower throttle or tilt. </span>}
            {hop ? `Estimated burn ${(s.hop?.cost ?? 0).toFixed(0)} m/s · Flight time ${Math.floor(elapsedHop())} s.` : 'Separate from the launch fuel.'} Land under {assist ? 5 : 4} m/s, nearly upright.
          </div>
        </div>
      )}

      {opening && !coldOn && !inCabin && !echoFlies && stage !== 'descent' && !(stage === 'entry' && hud.st < 4.5) && !entryOutro && <OpeningHud stage={stage}
        spin={sim.current.spin / DEG} alignErr={angleDifference(DEORBIT_RETROGRADE, sim.current.ang) / DEG}
        aligned={Math.abs(angleDifference(DEORBIT_RETROGRADE, sim.current.ang)) < (assist ? 20 : 12) * DEG} burn={hud.x}
        gamma={hud.gamma} corridor={CORRIDOR} heat={hud.heat} altKm={sim.current.alt / 1000}
        alt={hud.alt} vs={hud.vs} hs={hud.hs} tilt={hud.tilt} fuel={hud.fuel} chute={hud.chute}
        chuteReady={chuteAvailable(params, sim.current.d)} limit={assist ? 5 : 4}
        hold={stage === 'deorbit' && attitudePolicy.available && !assistedSteering ? (
          <label className="oh-hold"><span className="oh-label">Nose hold</span>
            <select aria-label="Attitude hold" value={attitude.hold} onChange={e => selectHold(e.currentTarget.value as AttitudeHold)}>
              <option value="off">Off</option><option value="kill-rotation">Kill spin</option>
              <option value="retrograde" disabled={!!retrogradeTarget?.issue && attitude.hold !== 'retrograde'}>Retrograde</option>
            </select></label>) : undefined} />}
      {(stage === 'stabilize' || (stage === 'deorbit' && !echoFlies) || (stage === 'entry' && !entryOutro) || (stage === 'descent' && !opening)) && (
        <div className="prologue-controls">
          <div className="row" style={{ gap: 10 }}>
            <FlightButton label={stage==='entry'?'Shallower path':'Rotate left'} action="left" icon="↶" shortcut="← A" controls={controls} />
            <FlightButton label={stage==='entry'?'Steeper path':'Rotate right'} action="right" icon="↷" shortcut="→ D" controls={controls} />
          </div>
          <div className="row flight-engine-controls">
            {stage === 'descent' && !hop && (
              <button className="btn" disabled={hud.chute !== 'stowed'} onClick={chute}>
                🪂 {hud.chute === 'stowed' ? 'Parachute' : hud.chute === 'open' ? 'Chute open' : 'Chute torn'}
              </button>
            )}
            {hop && stage === 'descent' && (
              <button
                className={`btn ${echoFly ? 'primary' : ''}`}
                onClick={() => {
                  controls.release();
                  sim.current.echoFly = !echoFly;
                  if (!echoFly) gaveControl.current = true;
                  setEchoFly(!echoFly);
                  setLine(!echoFly ? 'I have it. Climb, coast, turn round and brake for touchdown.' : 'Your ship, Navigator.');
                }}
              >
                {echoFly ? '🤖 ECHO is flying' : '🤖 Let ECHO fly'}
              </button>
            )}
            {stage === 'deorbit' && <FlightButton label="Burn" action="thrust" icon="▲" shortcut="↑ W Space" controls={controls} burn />}
            {manualThrottle && <FlightThrottle controls={controls} />}
          </div>
        </div>
      )}
      {assistDialog && <FlightAssistDialog onCancel={() => setAssistDialog(false)} onConfirm={() => { setAssistDialog(false); skip(); }} />}
      {stage !== 'landed' && stage !== 'tumble' && !opening && (
        <div className="prologue-keys faint hide-phone">
          ← → or A D rotate
          {stage === 'deorbit' && ' · ↑ W or Space burn'}
          {manualThrottle && ' · W/S throttle · ↑ or Space full thrust'}
          {stage === 'descent' && !hop && ' · P parachute'}
        </div>
      )}

      {landedCamp && sim.current.result && !aftermath && (
        <div className="title-wrap">
          <div className="intro-card panel touchdown-summary">
            <div className="meter-label">Touchdown</div>
            <h2>
              {sim.current.result.touch === 'clean' ? 'A clean landing' : sim.current.result.touch === 'rough' ? 'A hard landing' : 'ECHO landed us'}
            </h2>
            <details className="touchdown-report"><summary>Landing report and camp details</summary>
            <div style={{ margin: '6px 0' }}>{arrival ? (sim.current.result.site === 'flat' ? 'Right beside the beacon.' : 'A walk from the beacon, but down safely.') : SITE_TEXT[opening ? landedCamp.site : sim.current.result.site]}</div>
            {hop && !gaveControl.current && sim.current.result.touch === 'clean' && Math.abs(landedCamp.x-hopTo) <= 125 &&
              <p className="green">Precision hop medal · {fmtKm(Math.abs(landedCamp.x-hopTo))} from the pad.</p>}
            {opening && <dl className="kv touchdown-distances" aria-label="Camp distances">
              <dt>Water ice</dt><dd>{landedCamp.iceKm < 0.05 ? 'At camp' : fmtKm(landedCamp.iceKm * 1000)}</dd>
              <dt>Survey hill</dt><dd>{fmtKm(landedCamp.hillKm * 1000)}</dd>
            </dl>}
            <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
              {sim.current.result.touch === 'clean'
                ? arrival
                  ? returningHome ? 'No damage. Welcome home to Earth.' : 'No damage. Welcome to the blue planet.'
                  : 'No damage. The ship is now your camp.'
                : arrival
                  ? 'Bent landing legs, but everyone is alive.'
                  : 'The landing legs are bent — nothing that stops us measuring. The ship is now your camp.'}
              {sim.current.shieldHurt ? ' The heat shield is scorched, too.' : ''}
            </div>
            </details>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                className="btn primary"
                onClick={() =>
                  finish(landedCamp)
                }
              >
                {s.settings.flightPractice ? 'Finish practice' : 'Continue'}
              </button>
              {s.settings.flightPractice && <button className="btn" onClick={() => startFlightPractice('landing', s.settings.difficulty)}>Practise again</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const fmtKm = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(0)} m`);
