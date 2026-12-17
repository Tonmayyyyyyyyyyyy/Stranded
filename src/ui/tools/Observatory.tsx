import { ForecastOffer } from '../common/ForecastOffer';
import { forecastsOn } from '../../game/cadetGuidance';
import { ScienceTask } from '../common/ScienceTask';
import { ObservationStrip } from '../common/ObservationStrip';
import { ViewLabel } from '../common/ViewLabel';
import { presentationNow } from '../../game/presentationPause';
import { canvasDpr, presentation } from '../../game/accessibility';
import { automaticFitsAllowed } from '../../game/challenges';
import { coordinateAt, REGIONAL_SITES } from '../../engine/surfaceRegion';
import { siteLocation } from '../../engine/flightSites';
import { terrainFor } from '../../game/surface';
import { fieldNote } from '../../game/surfaceMissions';
import { currentObservationSite } from '../../game/sim';
import { campSolarDiscs } from '../../engine/solarEclipse';
import { nudgeWire, pickWire, wireDiameter, type WireChoice } from '../../game/micrometer';
import { OutingPlanner } from './RoverOuting';
import { acknowledgeObservation } from '../../game/measurementFeedback';
import { AngularSizeInvestigation } from '../tutorial/AngularSizeInvestigation';
import { observedMotion, savedSkyDirection } from '../../game/observedMotion';
import { ObservationReplay } from './ObservationReplay';
import { RetroInvestigation } from '../tutorial/RetroInvestigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ARCSEC, DAY, DEG, TAU } from '../../engine/constants';
import { linearFit } from '../../engine/solver';
import { eclLon, localFrame, toHorizontal, topocentric } from '../../engine/sky';
import { starLongitude } from '../../engine/measure';
import { angleBetween, dot, norm, unit, type Vec3 } from '../../engine/vec';
import { sfx, setInstrument, stopInstrument } from '../../game/audio';
import { WARPS, clock } from '../../game/clock';
import { ECHO } from '../../game/echo';
import { MoonAnalysisPanel } from './MoonAnalysis';
import { EclipseWatch, type EclipseView } from './EclipseWatch';
import { lunarExposure, lunarLight } from '../../engine/eclipse';
import { OccultationWatch, type WatchView } from './OccultationWatch';
import { phaseReadable, planetPhase } from '../../engine/planetPhase';
import { phaseElongation, type PhaseView } from '../../game/phaseObservation';
import { FlareMonitor } from './FlareMonitor';
import { PhaseWatch } from './PhaseWatch';
import { GLARE_NOTICE, solarGlareSource } from '../../engine/solarGlare';
import { apparentMoonDisks } from '../../engine/occultation';
import { fmt } from '../../game/format';
import { MeasurementSources } from '../common/MeasurementSources';
import { opticalStatus, opticalWeather } from '../../game/observing';
import { ObservingStatus } from '../common/ObservingStatus';
import { checkMissions, currentWorld, spendTime, targetObservable } from '../../game/sim';
import { lifeSupportEnd } from '../../game/survival';
import { captureRelayTag, RELAY_SIGHTING_STEP, RELAY_TAG_FIELD, relayMotion } from '../../game/relayObservation';
import { RelayWatch } from './RelayWatch';
import { useGame } from '../../game/store';
import { paintSky, starRGB } from '../../render/paint';
import { drawScope, scopeProjector, SEEING } from '../../render/telescope';
import { makeLandscape } from '../../render/terrain';
import { CanvasView, canvasPoint } from '../common/CanvasView';
import { Chart } from '../common/Chart';
import { Formula, ReadingsTable, SendReadings, SendToSheet, ToolHeader, outlierNote } from '../common/sheetBits';
import { toast, useClockState, useGameTime } from '../common/widgets';
import { flag, onTutEvent, setAnchor } from '../../game/tutorial';
import { compareStarTrial, lastOf, makePrediction, nextMoonEast, nextStationary, pendingOf } from '../../game/predictions';
import { FieldTrialResult, ForecastLog } from '../common/ForecastLog';
import { PredictCard } from '../common/Predict';
import { ReadingPredictionPractice } from '../tutorial/ReadingPredictionPractice';
import { hasChallenge, seeingFactor } from '../../game/challenges';
import { SeeingConditions } from '../common/MeasurementNotes';
import { useMode } from '../../game/modes';
import { relaySunlit, relayTopocentric } from '../../engine/relay';
import { toLocal as toLocalDir } from '../../render/scene';
import { unlockLog } from '../../game/story';
import { OrbitPanel } from './OrbitPanel';
import { GiantPanel } from './GiantPanel';
import { nearStarsOf } from '../../engine/nearstars';
import { ArchiveButton } from './ArchiveButton';
import { StarsPanel } from './StarsPanel';
import { flareAt } from '../../engine/flares';
import { meridianAngle } from '../../engine/sky';
import { makeSkySighting, skyCode, skyDirection, skyKey, skyline, visibleSkyLights, type SkyRef } from '../../game/skyObservation';
import { AuroraWatch } from './AuroraWatch';
import { auroraStorm } from '../../engine/aurora';
import { auroraView } from '../../game/auroraWatch';
import { MeteorWatch } from './MeteorWatch';
import { meteorWatchStatus, visibleMeteorTrails } from '../../game/meteorWatch';
import { SkyExplorer, SkyNotebook } from './SkyExplorer';
import { Icon } from '../common/Icon';
import { analyzeYear } from '../../game/yearObservations';
import { YearPlot, YearFitDetails } from './YearAnalysis';
import { YearInvestigation } from '../tutorial/YearInvestigation';

type Sel = SkyRef;
type Tab = 'sky' | 'year' | 'track' | 'transit' | 'orbit' | 'giant' | 'stars' | 'micro' | 'moon';

const TABS: { id: Tab; label: string }[] = [
  { id: 'sky', label: 'Sky' },
  { id: 'year', label: 'Year' },
  { id: 'track', label: 'Tracker' },
  { id: 'transit', label: 'Transit' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'giant', label: 'Giant' },
  { id: 'stars', label: 'Stars' },
  { id: 'micro', label: 'Micrometer' },
  { id: 'moon', label: 'Moon' },
];

export function Observatory({ startOnStars = false }: { startOnStars?: boolean }) {
  useEffect(() => stopInstrument, []);
  const lastMotion = useRef(-Infinity);
  const { system: campSystem, catalog } = currentWorld();
  const s = useGame();
  const field = s.surface.outpost;
  const campX = s.camp?.x ?? 0;
  const outpost = field?.active && Math.min(Math.abs((s.surface.roverX ?? campX) - field.x), Math.abs(campX - field.x)) < 750 ? field : undefined;
  const fieldSite = useMemo(() => outpost ? siteLocation(campSystem,'home', {
    ...coordinateAt(campSystem,campX,outpost.x), height: terrainFor(campSystem).height(outpost.x),
  },outpost.id) : undefined, [campSystem,campX,outpost?.x,outpost?.id]);
  const sys = useMemo(()=>fieldSite ? {...campSystem,site:fieldSite} : campSystem,[campSystem,fieldSite]);
  const land = useMemo(() => {
    const landscape = makeLandscape(sys.seed,sys.hillHeight);
    if (!fieldSite?.height || fieldSite.height <= 0) return landscape;
    const depression = Math.acos(sys.home.radius / (sys.home.radius + fieldSite.height));
    return { ...landscape, horizon: -depression, ridges: landscape.ridges.map(r => ({ ...r, alt: (az:number)=>r.alt(az)-depression })) };
  }, [sys,fieldSite]);
  const t = useGameTime(5);
  useClockState();
  const pixelSample = useRef<{canvas:HTMLCanvasElement;x:number;y:number}|null>(null);
  const [pixelLoupe,setPixelLoupe] = useState(false);
  const [mode, setMode] = useState<'sky' | 'scope'>('sky');
  const [tab, setTab] = useState<Tab>(startOnStars ? 'stars' : 'sky');
  const [moonChartFocus, setMoonChartFocus] = useState(true);
  const [watchOpen, setWatchOpen] = useState<'occultation' | 'eclipse' | 'meteors' | 'aurora' | 'phase' | 'flare' | null>(null);
  const flareButton = useRef<HTMLButtonElement>(null);
  const flareWatching = tab === 'sky' && watchOpen === 'flare';
  const phaseButton = useRef<HTMLButtonElement>(null);
  const phaseWatching = tab === 'sky' && watchOpen === 'phase';
  const watchButton = useRef<HTMLButtonElement>(null);
  const eclipseButton = useRef<HTMLButtonElement>(null);
  const meteorButton = useRef<HTMLButtonElement>(null);
  const auroraButton = useRef<HTMLButtonElement>(null);
  const auroraPhase = useRef(0);
  const auroraWatching = tab === 'sky' && watchOpen === 'aurora';
  const meteorWatching = tab === 'sky' && watchOpen === 'meteors';
  const wideWatch = meteorWatching || auroraWatching || flareWatching;
  const reducedAuroraMotion = (s.accessibility.reducedFlicker || s.accessibility.reducedMotion || !!s.settings.skyReducedFlicker) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const watching = tab === 'moon' && watchOpen;
  const meteorActive = !s.tutorial.active && mode === 'sky' && tab === 'sky' && meteorWatchStatus(sys, s, t).active;
  const auroraActive = !s.tutorial.active && mode === 'sky' && tab === 'sky' && auroraView(sys, s, land, t, auroraPhase.current).direction;
  const eclipseWatching = watching === 'eclipse';
  const minScopeFov = phaseWatching || (tab === 'micro' && sys.features.inner) ? .001 : eclipseWatching ? .002 : .015;
  const [sel, setSel] = useState<Sel | null>(null);
  const relayWait = useRef<(() => void) | null>(null);
  useEffect(() => () => { relayWait.current?.(); relayWait.current = null; }, [mode, tab, sel]);
  const [fovLog, setFovLog] = useState(Math.log10(2)); // degrees, log scale
  const [showEcl, setShowEcl] = useState(false);
  const [watchMenu, setWatchMenu] = useState(false);
  const cam = useRef({ az: 180 * DEG, alt: 35 * DEG, fov: 90 * DEG, scale: 1 });
  const [stellarIndex, setStellarIndex] = useState(0);
  const nearby = nearStarsOf(sys);
  const pointStar = (index: number) => {
    const star = nearby[index];
    if (!star) return;
    const horizontal = toHorizontal(catalog[star.index].dir, localFrame(sys, clock.t, sys.site));
    cam.current.az = horizontal.az;
    cam.current.alt = Math.max(5 * DEG, Math.min(80 * DEG, horizontal.alt));
    cam.current.fov = 70 * DEG;
    setMode('sky');
  };
  const ptr = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<null | { az: number; alt: number; fov: number; x: number; y: number; dist: number }>(null);
  const aim = useRef({ a: 0, b: 0 }); // player's pointing offset from the object (rad)
  const calip = useRef({ x1: -15 * ARCSEC, x2: 15 * ARCSEC, dragging: 0 as 0 | 1 | 2 | 3, start: { x: 0, a: 0, b: 0 } });
  const [wire, setWire] = useState<WireChoice>('A'), [wireStep, setWireStep] = useState(.1);
  const wireRef = useRef<WireChoice>('A'), scopePointer = useRef<number | null>(null), wireGrab = useRef(0);
  const scopeSample = useRef<{ at: number; realTime: number; seeing: number; field: number; target: boolean; observable: boolean } | null>(null);
  const chooseWire = (value: WireChoice) => { wireRef.current = value; setWire(value); };
  const scopeK = useRef(1);
  const microAxis = useRef({ x: 1, y: 0, field: 0 });
  const fov = Math.pow(10, fovLog) * DEG;
  const [labels, setLabels] = useState(false);
  const [, refreshCamera] = useState(0);
  const viewSize = useRef({ w: 1000, h: 600, dpr: 1 });
  const rules = useMode();
  const obscured = (at: number) => { const weather = opticalWeather(sys, useGame.getState(), at); return weather.flare || weather.cloudy; };
  const skyLights = visibleSkyLights(sys, catalog, t, { ...cam.current, w: viewSize.current.w, h: viewSize.current.h }, land, obscured(t));
  const panSky = (az: number, alt: number) => { cam.current.az += az * DEG; cam.current.alt = Math.max(-5 * DEG, Math.min(85 * DEG, cam.current.alt + alt * DEG)); lastMotion.current = presentationNow(); refreshCamera((n) => n + 1); };
  const zoomSky = (factor: number) => { cam.current.fov = Math.max(15 * DEG, Math.min(120 * DEG, cam.current.fov * factor)); refreshCamera((n) => n + 1); };
  const selectLight = (ref: SkyRef) => {
    if (!visibleSkyLights(sys, catalog, clock.t, { ...cam.current, w: viewSize.current.w, h: viewSize.current.h }, land, obscured(clock.t)).some((light) => light.key === skyKey(ref))) return;
    setSel(ref); aim.current = { a: 0, b: 0 };
    if (ref.kind === 'target') flag('obs-sel-target');
    sfx('click');
  };
  // A rough night seen through the eyepiece earns the Codex card on seeing.
  useEffect(() => {
    if (mode === 'scope' && seeingFactor(useGame.getState(), clock.t) > 1.5) useGame.getState().unlock('codex', 'seeingAnom');
  }, [mode, Math.floor(t / DAY)]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Point the telescope at an object (used by the "point at" buttons and Flight School). */
  const pointAt = (kind: 'star' | 'target' | 'relay', fovDeg: number, tabId?: Tab) => {
    sfx('detent');
    setSel({ kind });
    aim.current = { a: 0, b: 0 };
    setMode('scope');
    setFovLog(Math.log10(fovDeg));
    if (tabId) setTab(tabId);
    if (kind === 'target' && fovDeg < 0.1) calip.current = { ...calip.current, x1: -fovDeg * DEG * 0.22, x2: fovDeg * DEG * 0.22 };
  };

  useEffect(
    () =>
      onTutEvent((e) => {
        if (e === 'select-target') {
          setSel({ kind: 'target' });
          aim.current = { a: 0, b: 0 };
          flag('obs-sel-target');
        } else if (e === 'scope-star') {
          pointAt('star', 2, 'year');
          flag('scope-star');
        } else if (e === 'micro-ready') {
          pointAt('target', 1 / 60, 'micro');
          flag('micro-ready');
        }
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Tutorial signals.
  useEffect(() => {
    if (mode === 'scope' && sel) flag('scope-open');
    if (mode === 'scope' && sel?.kind === 'target' && fov < 0.1 * DEG) flag('scope-zoomed');
  }, [mode, sel, fov]);

  const objDir = (sl: Sel, tt: number): Vec3 => {
    return skyDirection(sys, catalog, sl, tt);
  };
  const pointing = (tt: number): Vec3 | null => {
    if (!sel) return null;
    const d = eclipseWatching ? unit(topocentric(sys, 'moon', tt, sys.site)) : objDir(sel, tt);
    let e1: Vec3 = [-d[1], d[0], 0];
    const n = Math.hypot(e1[0], e1[1]) || 1;
    e1 = [e1[0] / n, e1[1] / n, 0];
    const e2: Vec3 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    // Offsets are applied with the telescope convention (east to the left).
    const { a, b } = aim.current;
    return unit([d[0] - a * e1[0] + b * e2[0], d[1] - a * e1[1] + b * e2[1], d[2] - a * e1[2] + b * e2[2]]);
  };

  const relayKnown = !!s.relayTag || s.logs.includes('relay');
  const selLabel = (sl: Sel | null) => {
    if (!sl) return 'Nothing selected';
    if (sl.kind === 'star') return 'The star (our sun)';
    if (sl.kind === 'target' && s.identified) return `The blue planet · ${skyCode(sys.seed, sl)}`;
    if (sl.kind === 'relay' && relayKnown) return `The Halcyon relay · ${skyCode(sys.seed, sl)}`;
    return skyCode(sys.seed, sl);
  };

  const frameNow = localFrame(sys, t, sys.site);
  const altOf = (sl: Sel) => toHorizontal(objDir(sl, t), frameNow).alt;
  const filter = sel?.kind === 'star';
  const sightStatus = (sl: Sel, at: number, dir = objDir(sl, at)) => {
    const position = toHorizontal(dir, localFrame(sys, at, sys.site));
    return opticalStatus(sys, useGame.getState(), at, sl.kind === 'star' ? 'filtered-view' : sl.kind === 'catalog' ? 'night-view' : 'view',
      { direction: dir, horizon: skyline(land, position.az) });
  };
  const inspectable = (sl: Sel | null, at: number) => {
    if (!sl) return false;
    const dir = objDir(sl, at);
    if (!sightStatus(sl, at, dir).ok) return false;
    if (sl.kind === 'relay' && !relayVisible(at)) return false;
    if (mode === 'sky') return visibleSkyLights(sys, catalog, at, { ...cam.current, w: viewSize.current.w, h: viewSize.current.h }, land).some((light) => light.key === skyKey(sl));
    const center = pointing(at);
    if (!center) return false;
    const p = scopeProjector({ center, fov, w: viewSize.current.w, h: viewSize.current.h }).project(dir);
    return !!p && p.x >= 0 && p.y >= 0 && p.x <= viewSize.current.w && p.y <= viewSize.current.h;
  };
  function centrePhase(micrometer = false) {
    const r = Math.asin(sys.target.radius / Math.hypot(...topocentric(sys, 'target', clock.t, sys.site)));
    const { w, h } = viewSize.current;
    const aspect = micrometer ? Math.max(1, w / Math.max(h, 1)) : 1;
    const fitInField = 3.3 * r / ARCSEC * aspect;
    const stops = [7.2, 14.4, 28.8, 57.6, 115.2, 230.4, 460.8, 921.6, 1843.2, 3686.4, 7200];
    const fieldArcsec = stops.find((value) => value >= fitInField) ?? stops.at(-1)!;
    pointAt('target', fieldArcsec / 3600);
    aim.current = { a: 0, b: 0 };
    if (micrometer) {
      const start = Math.tan(fieldArcsec * ARCSEC * 0.22 / aspect);
      calip.current = { ...calip.current, x1: -start, x2: start };
    }
  }
  function readPhase(at: number): PhaseView {
    const center = pointing(at);
    if (!center || mode !== 'scope' || sel?.kind !== 'target') return { sighting: null, reason: 'Centre the telescope on the planet.' };
    const target = topocentric(sys, 'target', at, sys.site), star = topocentric(sys, 'star', at, sys.site);
    const phase = planetPhase(target, star);
    const position = toHorizontal(target, localFrame(sys, at, sys.site));
    const status = opticalStatus(sys, useGame.getState(), at, 'view', { direction: target, horizon: skyline(land, position.az) });
    if (!status.ok) return { sighting: null, reason: status.reason };
    const r = Math.asin(sys.target.radius / Math.hypot(...target));
    if (phase.elongation <= r + Math.asin(sys.star.radius / Math.hypot(...star))) return { sighting: null, reason: 'The planet overlaps the star’s disk in this field.' };
    const { w, h, dpr } = viewSize.current;
    const projection = scopeProjector({ center, fov: phaseWatching ? watchField(fov, w, h) : fov, w, h });
    const p = projection.project(target), radius = r * projection.k;
    if (!p || p.x < radius || p.x > w - radius || p.y < radius || p.y > h - radius) {
      return { sighting: null, reason: 'Centre and frame the full planetary disk.' };
    }
    const seeing = SEEING * status.seeing;
    if (!phaseReadable(phase, 2 * r, seeing, 2 * radius / dpr)) {
      return { sighting: null, reason: 2 * radius / dpr < 8 ? 'Increase magnification to see the phase.' : 'The phase blends into the seeing blur. Try a steadier view or a different date.' };
    }
    return { sighting: { at, phase, separation: phaseElongation(angleBetween(center, star)), seeing: seeing / (2 * r) }, reason: '' };
  }
  function centreWatch(kind: 'occultation' | 'eclipse') {
    pointAt('target', kind === 'eclipse' ? .006 : .025);
    aim.current = { a: 0, b: 0 };
  }
  function readWatch(at: number): WatchView {
    const center = pointing(at);
    if (mode !== 'scope' || sel?.kind !== 'target' || !center) return { image: null, reason: 'Centre the telescope on the blue planet.' };
    const { planet, moon, planetRadius, moonRadius, light } = apparentMoonDisks(sys, at);
    const frame = localFrame(sys, at, sys.site);
    const targetPosition = toHorizontal(planet, frame), moonPosition = toHorizontal(moon, frame);
    const status = opticalStatus(sys, useGame.getState(), at, 'moon-watch', { direction: planet, horizon: skyline(land, targetPosition.az) });
    if (!status.ok) return { image: null, reason: status.reason };
    if (moonPosition.alt <= skyline(land, moonPosition.az)) return { image: null, reason: 'The ridge obscures the moon’s field.' };
    const { w, h, dpr } = viewSize.current;
    const projection = scopeProjector({ center, fov: watchField(fov, w, h), w, h });
    const fullDisk = (dir: Vec3, margin: number) => {
      const p = projection.project(dir);
      return !!p && p.x >= margin && p.x <= w - margin && p.y >= margin && p.y <= h - margin;
    };
    if (!fullDisk(planet, planetRadius * projection.k) || !fullDisk(moon, Math.max(2 * dpr, moonRadius * projection.k))) {
      return { image: null, reason: 'Keep the planet and the moon’s field inside the eyepiece. Try widening the field.' };
    }
    if (light > 0 && lunarExposure(lunarLight(sys, at), unit(moon)).fraction < .45) {
      return { image: null, reason: 'Eclipse dimming makes this frame unsuitable for timing an occultation.' };
    }
    return { image: light === 0 ? 'dark' : light === 1 ? 'visible' : 'fading', reason: '' };
  }
  function readEclipse(at: number): EclipseView {
    const center = pointing(at);
    if (!center || mode !== 'scope') return { image: null, reason: 'Centre the telescope on the moon.' };
    const { moon, moonRadius, light: unoccluded } = apparentMoonDisks(sys, at);
    const position = toHorizontal(moon, localFrame(sys, at, sys.site));
    const status = opticalStatus(sys, useGame.getState(), at, 'moon-watch', { direction: moon, horizon: skyline(land, position.az) });
    if (!status.ok) return { image: null, reason: status.reason };
    const { w, h } = viewSize.current;
    const field = scopeProjector({ center, fov: watchField(fov, w, h), w, h });
    const point = field.project(moon), r = moonRadius * field.k;
    if (!point || point.x < r || point.x > w - r || point.y < r || point.y > h - r) {
      return { image: null, reason: 'Keep the whole moon in the eyepiece. Try centring or widening the field.' };
    }
    if (unoccluded < 1) return { image: null, reason: 'The planet blocks part or all of our view of the moon.' };
    const lighting = lunarLight(sys, at), direction = unit(moon);
    if (dot(unit(lighting.toStar), direction) > .97) return { image: null, reason: 'The moon presents too little sunlit surface to time a shadow here.' };
    const { fraction, darkEdge } = lunarExposure(lighting, direction);
    const image = lighting.shadow === 'total' ? 'dark' : fraction > .94 ? 'steady' : darkEdge ? 'shadow' : 'dim';
    return { image, reason: '' };
  }
  function closeWatch() {
    const button = eclipseWatching ? eclipseButton : watchButton;
    setWatchOpen(null);
    setFovLog(Math.log10(.025));
    requestAnimationFrame(() => button.current?.focus());
  }
  const available = inspectable(sel, t);
  const yearReady = mode === 'scope' && sel?.kind === 'star';
  const yearStatus = opticalStatus(sys, s, t, sys.features.locked ? 'locked-year' : 'solar-year', {
    horizon: sys.features.locked ? 0 : skyline(land, toHorizontal(topocentric(sys, 'star', t, sys.site), frameNow).az),
    inField: sys.features.locked || yearReady && available,
  });
  const diameterStatus = opticalStatus(sys, s, t, 'diameter', {
    horizon: skyline(land, toHorizontal(topocentric(sys, 'target', t, sys.site), frameNow).az),
    inField: mode === 'scope' && sel?.kind === 'target' && available,
  });
  const innerDiameter = tab === 'micro' && sys.features.inner && sel?.kind === 'target' ? readPhase(t) : null;
  const notebookStatus = opticalStatus(sys, s, t, 'night-view', {
    direction: sel ? objDir(sel, t) : undefined,
    horizon: sel ? skyline(land, toHorizontal(objDir(sel, t), frameNow).az) : 0,
    inField: available,
  });
  const watchRelay = s.chapter === 1 && !s.tutorial.active && sel?.kind === 'relay';
  const relayAimLimit = Math.min(0.10 * DEG, fov * 0.12);
  function relayPointingIssue(at: number) {
    if (sel?.kind !== 'relay') return 'Select the moving light.';
    if (!relayVisible(at)) return 'The light is below the horizon, in shadow, or lost in daylight.';
    const condition = sightStatus(sel, at);
    if (!condition.ok) return condition.reason;
    if (mode !== 'scope') return 'Follow the light in the telescope to keep a sighting.';
    const center = pointing(at);
    if (!center || !inspectable(sel, at) || angleBetween(center, objDir(sel, at)) > relayAimLimit) return 'Bring the light close to the crosshair.';
    return '';
  }
  const relayReason = watchRelay ? relayPointingIssue(t) : '';
  const relayEvidence = useMemo(() => relayMotion(s.skySightings ?? []), [s.skySightings]);
  const relayReadIssue = relayReason || (fov > RELAY_TAG_FIELD * DEG ? 'Narrow the field to about 200″ or less.'
    : !clock.paused && clock.rate > 1 ? 'Pause or slow to 1× to read the signal.' : '');
  function relayCanWait(at: number) {
    return !clock.realtime && !Number.isFinite(clock.stopAt)
      && at + RELAY_SIGHTING_STEP < lifeSupportEnd(useGame.getState(), sys);
  }
  function stepRelayWatch() {
    if (!watchRelay || relayWait.current || useGame.getState().phase !== 'play' || !relayCanWait(clock.t)) return;
    relayWait.current = spendTime(RELAY_SIGHTING_STEP, () => { relayWait.current = null; }, { pauseOnArrival: true });
  }
  function followRelay() {
    if (!Number.isFinite(clock.stopAt)) {
      clock.paused = true;
      clock.emit();
    }
    pointAt('relay', 0.45);
  }
  function readRelayTag() {
    const current = useGame.getState();
    if (!watchRelay || current.relayTag || relayPointingIssue(clock.t) || fov > RELAY_TAG_FIELD * DEG
      || !clock.paused && clock.rate > 1 || !relayMotion(current.skySightings ?? []).motion) return;
    const tag = captureRelayTag(clock.t, seeingFactor(current, clock.t));
    if (!tag) return toast('The glints are too blurred. Try again under steadier seeing.');
    current.set({ relayTag: tag });
    sfx('unlock');
    unlockLog('relay');
  }

  const notebookAllowed = sel?.kind !== 'star' && notebookStatus.ok && (!watchRelay || !relayReason);
  const logSighting = (note: string) => {
    if (!sel || sel.kind === 'star') return false;
    if (watchRelay) {
      const issue = relayPointingIssue(clock.t);
      if (issue) { toast(issue); return false; }
    }
    const position = toHorizontal(objDir(sel, clock.t), localFrame(sys, clock.t, sys.site));
    const live = opticalStatus(sys, useGame.getState(), clock.t, 'night-view', { direction: objDir(sel, clock.t), horizon: skyline(land, position.az), inField: inspectable(sel, clock.t) });
    if (!live.ok) { toast(live.reason); return false; }
    const ray = pointing(clock.t);
    if (!ray) return false;
    const sighting = makeSkySighting(skyKey(sel), skyCode(sys.seed, sel), clock.t, ray, mode === 'scope' ? 'scope' : 'wide', note);
    if (!sighting) return false;
    if (watchRelay) sighting.relayPrecision = relayAimLimit / DEG + sighting.step;
    const current = useGame.getState(), previous = (current.skySightings ?? []).at(-1);
    if (watchRelay && (current.skySightings ?? []).some((note) => note.key === 'relay' && note.at === sighting.at && note.relayPrecision !== undefined)) {
      toast('This instant is already in your watch. Wait for another sighting.'); return false;
    }
    if (previous && previous.key === sighting.key && previous.at === sighting.at && previous.lon === sighting.lon && previous.lat === sighting.lat && previous.note === sighting.note) { toast('That paused pointing is already in your notebook.'); return false; }
    const field = current.surface.outpost;
    const surface = fieldSite && field ? fieldNote({ ...current.surface, outpost: { ...field, sights: field.sights + 1 } }, clock.t, 'Overlook sighting', 'Kept a sky observation from the portable instrument.') : current.surface;
    current.set({ surface, skySightings: [...(current.skySightings ?? []), { ...sighting, observer: fieldSite ?? currentObservationSite() }] });
    toast(`${sighting.code}: sighting logged`); sfx('shutter'); return true;
  };
  const focusWide = () => {
    if (!sel || obscured(clock.t)) return;
    const p = toHorizontal(objDir(sel, clock.t), localFrame(sys, clock.t, sys.site));
    if (p.alt <= skyline(land, p.az)) return;
    cam.current.az = p.az; cam.current.alt = Math.max(-5 * DEG, Math.min(85 * DEG, p.alt)); refreshCamera((n) => n + 1);
  };
  const nudgeImage = (x: number, y: number) => { aim.current = { a: aim.current.a + x * fov * (s.accessibility.steadyPointing ? .015 : .06), b: aim.current.b + y * fov * (s.accessibility.steadyPointing ? .015 : .06) }; lastMotion.current = presentationNow(); refreshCamera((n) => n + 1); };
  const adjustWire = (direction: number, fine = false) => {
    const selected = wireRef.current;
    if (selected === 'pan') return;
    const key = selected === 'A' ? 'x1' : 'x2';
    calip.current[key] = nudgeWire(calip.current[key], direction * wireStep * (fine || s.accessibility.steadyPointing ? .1 : 1), microAxis.current.field || fov);
    lastMotion.current = presentationNow(); refreshCamera((n) => n + 1);
  };
  useEffect(() => {
    const release = () => { scopePointer.current = null; calip.current.dragging = 0; };
    window.addEventListener('blur', release); return () => window.removeEventListener('blur', release);
  }, []);

  const selectionCue = () => {
    if (sel && mode === 'scope') {
      const status = sightStatus(sel, t);
      if (status.code === 'solar-glare' || status.ok && (status.solarGlare ?? 0) >= GLARE_NOTICE) return status.reason;
    }
    if (!sel || !available) return 'The selected light is outside the observable field or obscured.';
    const variation = sel.kind === 'catalog' ? 'Brightness variation is visible (also provided as a text cue).' : 'Brightness is comparatively steady.';
    if (mode === 'sky') { const light = skyLights.find((v) => v.key === skyKey(sel)); return `${light?.tint ?? 'Selected light'} · ${light?.variation ?? ''}.`; }
    const center = pointing(t)!;
    const projection = scopeProjector({ center, fov, w: viewSize.current.w, h: viewSize.current.h }), point = projection.project(objDir(sel, t))!;
    const dx = point.x - viewSize.current.w / 2, dy = point.y - viewSize.current.h / 2, tolerance = Math.max(12 * viewSize.current.dpr, viewSize.current.w * .04);
    const alignment = Math.abs(dx) < tolerance && Math.abs(dy) < tolerance ? 'Near the crosshair.' : `${Math.abs(dx) >= tolerance ? dx < 0 ? 'Left of crosshair. ' : 'Right of crosshair. ' : ''}${Math.abs(dy) >= tolerance ? dy < 0 ? 'Above crosshair.' : 'Below crosshair.' : ''}`;
    if (sel.kind === 'star') return `Solar-filter disk. ${alignment}`;
    let image = 'Point-like image at this scale.';
    if (sel.kind === 'target' || sel.kind === 'giant') {
      const body = sel.kind === 'giant' ? sys.giant! : sys.target;
      const radius = Math.asin(body.radius / Math.hypot(...topocentric(sys, sel.kind, t, sys.site))) * projection.k;
      image = radius >= Math.max(1.5 * viewSize.current.dpr, SEEING * seeingFactor(s, t) * projection.k) ? 'Resolved disk at this scale.' : 'A point-like or blurred image at this scale.';
    }
    return `${image} ${variation} ${alignment}`;
  };

  // Pick the light nearest a tap in the wide view.
  const pick = (px: number, py: number, w: number, h: number) => {
    let best: Sel | null = null;
    let bd = 30 * canvasDpr(window.devicePixelRatio || 1) * (s.accessibility.largeTargets ? 1.5 : 1);
    for (const light of visibleSkyLights(sys, catalog, clock.t, { ...cam.current, w, h }, land, obscured(clock.t))) { const distance = Math.hypot(light.x - px, light.y - py); if (distance < bd) [bd, best] = [distance, light.ref]; }
    if (best) selectLight(best);
  };

  /** The relay shows only in a dark sky while it is still in sunlight, above the horizon. */
  function relayVisible(tt: number) {
    const f = localFrame(sys, tt, sys.site);
    if (toHorizontal(topocentric(sys, 'star', tt, sys.site), f).alt > -6 * DEG) return false;
    if (toHorizontal(relayTopocentric(sys, tt, sys.site), f).alt < 3 * DEG) return false;
    return relaySunlit(sys, tt);
  }

  const identify = () => {
    if (!inspectable(sel, clock.t)) return toast('Bring an observable light into the telescope first.');
    if (sel?.kind === 'target') {
      useGame.setState({ identified: true });
      useGame.getState().unlock('codex', 'twinkle');
      sfx('unlock');
      checkMissions();
      useGame.getState().say(ECHO.track);
    } else {
      toast(sel?.kind === 'giant' ? 'An extended disk, but this candidate has different visible features. Keep comparing your observations.' : 'Target not confirmed. Compare the point-like image, brightness variation and your recorded sightings.');
      sfx('detent');
    }
  };

  return (
    <div className={`tool science-tool ${wideWatch ? 'moon-watch-active wide-sky-watch-active' : watching || phaseWatching ? 'moon-watch-active' : tab === 'moon' && moonChartFocus ? 'moon-analysis-focus' : tab === 'orbit' ? 'orbit-analysis-focus' : ''}${flareWatching || tab === 'stars' ? ' flare-watch-active' : ''}${tab === 'stars' ? ' wide-sky-watch-active stellar-watch-active' : ''}`}>
      {tab !== 'orbit' && <div className={`tool-stage${mode === 'scope' && tab === 'micro' ? ' micrometer-stage' : ''}`} data-tut="obs-stage">
        {mode === 'sky' ? (
          <CanvasView photoSource="Observing-site sky" photoLocation={`${sys.site.lat / DEG}° latitude · ${sys.site.lon / DEG}° longitude${s.surface.outpost?.active ? " · field observatory" : " · camp"}`} photoConditions={obscured(clock.t) ? "Obscured by the observing conditions" : "Visible sky at the exposure time"}
            tabIndex={0} role="img" aria-label="Wide sky; arrow keys pan and plus or minus zoom"
            onKeyDown={(e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_'].includes(e.key)) { e.preventDefault(); if (e.key === 'ArrowLeft') panSky(-5, 0); else if (e.key === 'ArrowRight') panSky(5, 0); else if (e.key === 'ArrowUp') panSky(0, 5); else if (e.key === 'ArrowDown') panSky(0, -5); else zoomSky(e.key === '+' || e.key === '=' ? .8 : 1.25); } }}
            onPointerDown={(e) => {
              (e.target as Element).setPointerCapture(e.pointerId);
              ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              const pts = [...ptr.current.values()];
              gesture.current = { ...cam.current, x: e.clientX, y: e.clientY, dist: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0 };
            }}
            onPointerMove={(e) => {
              if (gesture.current) lastMotion.current = presentationNow();
              if (!ptr.current.has(e.pointerId)) return;
              ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              const g = gesture.current;
              if (!g) return;
              const pts = [...ptr.current.values()];
              const dpr = e.currentTarget.width / Math.max(1, e.currentTarget.getBoundingClientRect().width);
              if (pts.length > 1 && g.dist > 0) {
                const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                cam.current.fov = Math.max(15 * DEG, Math.min(120 * DEG, (g.fov * g.dist) / d));
              } else {
                cam.current.az = g.az - ((e.clientX - g.x) * dpr) / cam.current.scale;
                cam.current.alt = Math.max(-5 * DEG, Math.min(85 * DEG, g.alt + ((e.clientY - g.y) * dpr) / cam.current.scale));
              }
            }}
            onPointerUp={(e) => {
              const g = gesture.current;
              ptr.current.delete(e.pointerId);
              if (g && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6 && ptr.current.size === 0) {
                const p = canvasPoint(e);
                const c = e.currentTarget;
                pick(p.x, p.y, c.width, c.height);
              }
              gesture.current = null;
            }}
            onPointerCancel={(e) => { ptr.current.delete(e.pointerId); gesture.current = null; }}
            onWheel={(e) => (cam.current.fov = Math.max(15 * DEG, Math.min(120 * DEG, cam.current.fov * (e.deltaY > 0 ? 1.1 : 0.9))))}
            draw={({ ctx, w, h, dpr, now, canvas, photograph }) => {
              viewSize.current = { w, h, dpr };
              setInstrument('scope', now - lastMotion.current < 120 ? 0.6 : 0);
              const camera = { az: cam.current.az, alt: cam.current.alt, fov: cam.current.fov, w, h };
              const at = clock.t;
              const meteors = s.tutorial.active ? [] : visibleMeteorTrails(sys, useGame.getState(), at);
              auroraPhase.current = reducedAuroraMotion ? 0 : now / 1000;
              const aurora = s.tutorial.active || !auroraStorm(sys, at) ? [] : auroraView(sys, useGame.getState(), land, at, auroraPhase.current).ribbons;
              const { scene, P } = paintSky(ctx, camera, sys, catalog, land, at, now, dpr, { showEcliptic: !photograph && showEcl && !wideWatch, reduceFlicker: (s.accessibility.reducedFlicker || s.accessibility.reducedMotion || !!s.settings.skyReducedFlicker), meteors, aurora });
              if (obscured(clock.t)) {
                ctx.fillStyle = flareAt(sys, clock.t) ? 'rgba(40,8,12,.92)' : 'rgba(54,61,73,.97)'; ctx.fillRect(0, 0, w, h);
                if (photograph) return;
                ctx.fillStyle = '#e2e8f3'; ctx.textAlign = 'center'; ctx.font = `600 ${14 * dpr}px Inter`;
                ctx.fillText(flareAt(sys, clock.t) ? 'Flare glare — wait for clear observing conditions' : 'Cloud cover — comparison lights are obscured', w / 2, h / 2); return;
              }
              if (photograph) {
                if (relayVisible(clock.t)) {
                  const rd = toLocalDir(relayTopocentric(sys, clock.t, sys.site), scene.frame), rp = P.project(rd);
                  if (rp && Math.asin(Math.max(-1, Math.min(1, rd[2]))) > skyline(land, Math.atan2(rd[0], rd[1]))) { ctx.fillStyle = 'rgba(235,240,255,.85)'; ctx.beginPath(); ctx.arc(rp.x, rp.y, 1.4 * dpr, 0, Math.PI * 2); ctx.fill(); }
                }
                return;
              }
              // Let Flight School point at the blue planet.
              const tp = P.project(scene.target);
              if (tp && scene.target[2] > 0 && tp.x > 0 && tp.y > 0 && tp.x < w && tp.y < h) {
                const r = canvas.getBoundingClientRect();
                setAnchor('planet', r.left + tp.x / dpr, r.top + tp.y / dpr);
              }
              cam.current.scale = P.scale;
              // Historical two-coordinate measurements, fixed against the star chart.
              if (wideWatch) { cam.current.scale = P.scale; return; }
              if (s.settings.skyTrackTrail && tab === 'track') {
                ctx.strokeStyle = '#ffc46b'; ctx.lineWidth = 1.2 * dpr;
                for (const measurement of s.track.filter((o) => o.at <= clock.t)) {
                  const ray = savedSkyDirection(measurement);
                  if (!ray) continue;
                  const local = toLocalDir(ray, scene.frame), horizontal = toHorizontal(ray, scene.frame), point = P.project(local);
                  if (!point || horizontal.alt <= skyline(land, horizontal.az) || point.x < 0 || point.x > w || point.y < 0 || point.y > h) continue;
                  ctx.beginPath(); ctx.arc(point.x, point.y, 3 * dpr, 0, Math.PI * 2); ctx.stroke();
                }
              }
              // Selection ring and labels.
              const label = (d: [number, number, number], text: string, color: string) => {
                const p = P.project(d);
                if (!p || Math.asin(Math.max(-1, Math.min(1, d[2]))) <= skyline(land, Math.atan2(d[0], d[1]))) return;
                ctx.strokeStyle = color;
                ctx.lineWidth = 1.5 * dpr;
                ctx.beginPath();
                ctx.arc(p.x, p.y, 12 * dpr, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = color;
                ctx.font = `600 ${12 * dpr}px Inter`;
                ctx.textAlign = 'left';
                ctx.fillText(text, p.x + 16 * dpr, p.y + 4 * dpr);
              };
              if (tab === 'stars' && nearby[stellarIndex] && scene.sun[2] < Math.sin(-12 * DEG)) {
                const star = nearby[stellarIndex];
                label(toLocalDir(catalog[star.index].dir, scene.frame), star.name, '#76dccc');
              }
              const visible = visibleSkyLights(sys, catalog, clock.t, camera, land);
              if (s.identified && sel?.kind !== 'target' && visible.some((v) => v.ref.kind === 'target')) label(scene.target, 'Blue planet', 'rgba(108,196,255,0.9)');
              if (labels) for (const light of visible.filter((v) => (!sel || v.key !== skyKey(sel)) && !(s.identified && v.ref.kind === 'target') && !(relayKnown && v.ref.kind === 'relay'))) label(toLocalDir(light.dir, scene.frame), `${light.variation === 'steadier' ? '—' : '≈'} ${light.code}`, 'rgba(218,229,248,.85)');
              // The Halcyon relay: a faint light that moves across the sky in minutes.
              if (relayVisible(clock.t)) {
                const rd = toLocalDir(relayTopocentric(sys, clock.t, sys.site), scene.frame);
                const rp = P.project(rd);
                if (rp && Math.asin(Math.max(-1, Math.min(1, rd[2]))) > skyline(land, Math.atan2(rd[0], rd[1]))) {
                  ctx.fillStyle = 'rgba(235,240,255,0.85)';
                  ctx.beginPath();
                  ctx.arc(rp.x, rp.y, 1.4 * dpr, 0, Math.PI * 2);
                  ctx.fill();
                  if (relayKnown && sel?.kind !== 'relay') label(rd, 'Halcyon relay', 'rgba(181,156,255,0.9)');
                }
              }
              if (sel && visible.some((v) => v.key === skyKey(sel))) label(toLocalDir(objDir(sel, clock.t), scene.frame), skyCode(sys.seed, sel), 'rgba(255,196,107,0.95)');
              // Compass.
              ctx.fillStyle = 'rgba(255,255,255,0.55)';
              ctx.font = `600 ${12 * presentation.textSize * dpr}px Inter`;
              ctx.textAlign = 'center';
              for (const [name, az] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) {
                const p = P.project([Math.sin(az * DEG), Math.cos(az * DEG), 0]);
                if (p && p.z > 0) ctx.fillText(name, p.x, p.y + 16 * dpr);
              }
            }}
          />
        ) : (
          <CanvasView
            tabIndex={0} role="img" aria-label={tab === 'micro' ? 'Micrometer. 1 selects wire A, 2 selects wire B, 0 selects image pan. Left and right move the selected wire, Shift makes finer adjustments. Up and down aim; plus and minus zoom.' : 'Telescope; arrow keys nudge the image and plus or minus zoom'}
            onKeyDown={(e) => {
              if (e.ctrlKey || e.metaKey || e.altKey) return;
              if (tab === 'micro' && ['0', '1', '2'].includes(e.key)) { e.preventDefault(); chooseWire(e.key === '0' ? 'pan' : e.key === '1' ? 'A' : 'B'); if (!e.repeat) sfx('detent'); return; }
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_'].includes(e.key)) return;
              e.preventDefault();
              if (tab === 'micro' && wireRef.current !== 'pan' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { adjustWire(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey); if (!e.repeat) sfx('detent'); }
              else if (e.key === 'ArrowLeft') nudgeImage(1, 0);
              else if (e.key === 'ArrowRight') nudgeImage(-1, 0);
              else if (e.key === 'ArrowUp') nudgeImage(0, -1);
              else if (e.key === 'ArrowDown') nudgeImage(0, 1);
              else setFovLog((v) => Math.max(Math.log10(minScopeFov), Math.min(Math.log10(4), v + (e.key === '+' || e.key === '=' ? -.1 : .1))));
            }}
            onPointerDown={(e) => {
              if (e.button !== 0 || scopePointer.current !== null) return;
              scopePointer.current = e.pointerId; e.currentTarget.focus();
              e.currentTarget.setPointerCapture(e.pointerId);
              const p = canvasPoint(e);
              const c = e.currentTarget;
              const C = calip.current;
              C.start = { x: p.x, a: aim.current.a, b: aim.current.b };
              C.dragging = 3;
              if (tab === 'micro') {
                const axis = microAxis.current;
                const along = (p.x - c.width / 2) * axis.x + (p.y - c.height / 2) * axis.y;
                const x1 = C.x1 * scopeK.current, x2 = C.x2 * scopeK.current;
                const selected = wireRef.current === 'pan' ? 'pan' : pickWire(along, x1, x2, canvasDpr(window.devicePixelRatio || 1) * (s.accessibility.largeTargets ? 1.5 : 1), wireRef.current);
                chooseWire(selected); wireGrab.current = selected === 'A' ? along - x1 : selected === 'B' ? along - x2 : 0;
                C.dragging = selected === 'A' ? 1 : selected === 'B' ? 2 : 3;
              }
              (C.start as { y?: number }).y = p.y;
            }}
            onPointerMove={(e) => {
              if (calip.current.dragging) lastMotion.current = presentationNow();
              const C = calip.current;
              if (!C.dragging || scopePointer.current !== e.pointerId) return;
              const p = canvasPoint(e);
              const c = e.currentTarget;
              const k = scopeK.current;
              if (C.dragging === 1 || C.dragging === 2) {
                const axis = microAxis.current;
                const raw = ((p.x - c.width / 2) * axis.x + (p.y - c.height / 2) * axis.y - wireGrab.current) / k;
                const limit = Math.tan((axis.field || fov) / 2);
                C[C.dragging === 1 ? 'x1' : 'x2'] = Math.max(-limit, Math.min(limit, raw));
              } else {
                // Fine pointing: drag moves the telescope by a quarter of the screen motion.
                const sy = (C.start as { y?: number }).y ?? p.y;
                aim.current = { a: C.start.a - ((p.x - C.start.x) / k) * (s.accessibility.steadyPointing ? .06 : .25), b: C.start.b + ((p.y - sy) / k) * (s.accessibility.steadyPointing ? .06 : .25) };
              }
            }}
            onPointerUp={(e) => { if (scopePointer.current === e.pointerId) { scopePointer.current = null; calip.current.dragging = 0; } }}
            onPointerCancel={(e) => { if (scopePointer.current === e.pointerId) { scopePointer.current = null; calip.current.dragging = 0; } }}
            onWheel={(e) => setFovLog((v) => Math.max(Math.log10(minScopeFov), Math.min(Math.log10(4), v + (e.deltaY > 0 ? 0.05 : -0.05))))}
            draw={({ ctx, w, h, dpr, now }) => {
              viewSize.current = { w, h, dpr };
              setInstrument('scope', now - lastMotion.current < 120 ? 0.5 : 0);
              const tt = clock.t;
              const center = pointing(tt) ?? [1, 0, 0];
              const { planet: tgtV, moon: moonV, planetRadius: targetRadius, moonRadius, light } = apparentMoonDisks(sys, tt);
              const sunV = topocentric(sys, 'star', tt, sys.site);
              const f = localFrame(sys, tt, sys.site);
              const sunAltitude = toHorizontal(sunV, f).alt;
              const sunRadius = Math.asin(sys.star.radius / Math.hypot(...sunV));
              const ts = now / 1000;
              // Outer planets have phases too. Use the observer/star geometry
              // for their illumination rather than painting an always-full disk.
              const targetPhase = !filter ? planetPhase(tgtV, sunV) : undefined;
              const giantV=sys.giant?topocentric(sys,'giant',tt,sys.site):null;
              const P = drawScope(
                ctx,
                { center, fov: watching || phaseWatching ? watchField(fov, w, h) : fov, w, h },
                {
                  seed: sys.seed,
                  sunDir: unit(sunV),
                  sunRadius,
                  glareSource: filter ? undefined : solarGlareSource(sunV, sunRadius, sys.star.luminosity, sunAltitude),
                  starColor: starRGB(sys),
                  targetDir: unit(tgtV),
                  targetRadius, targetPhase, phasePaused: clock.paused,
                  moonDir: sys.features.moon ? unit(moonV) : null,
                  moonRadius,
                  moonLight: light,
                  lunarLighting: sys.features.moon && !filter ? { light: lunarLight(sys, tt), at: tt, closeUp: eclipseWatching, paused: clock.paused } : undefined,
                  skyBrightness: Math.max(0, Math.min(1, (sunAltitude / DEG + 10) / 14)),
                  seeing: SEEING * seeingFactor(useGame.getState(), tt),
                  realTime: now,
                  brightStars: catalog,
                  reduceFlicker: (s.accessibility.reducedFlicker || s.accessibility.reducedMotion || !!s.settings.skyReducedFlicker),
                  extraLights: [
                    ...(sys.giant && giantV ? [{ dir: unit(giantV), radius: Math.asin(sys.giant.radius / Math.hypot(...giantV)), phase: planetPhase(giantV,sunV), style: 'giant' as const, color: [255, 236, 200] as [number, number, number] }] : []),
                    ...(relayVisible(tt) ? [{ dir: unit(relayTopocentric(sys, tt, sys.site)), radius: 0, color: [235, 240, 255] as [number, number, number] }] : []),
                  ],
                  filter,
                  solarDiscs: filter ? campSolarDiscs(sys, tt, sunV, tgtV, moonV) : undefined,
                  shimmer: { x: 0.35 * ARCSEC * seeingFactor(useGame.getState(), tt) * Math.sin(ts * 2.1) * Math.sin(ts * 0.7), y: 0.35 * ARCSEC * seeingFactor(useGame.getState(), tt) * Math.sin(ts * 1.7 + 1) },
                },
                dpr,
              );
              scopeK.current = P.k;
              const crossPhase = tab === 'micro' && sys.features.inner && sel?.kind === 'target' && targetPhase;
              const sign = crossPhase && crossPhase.limbX < 0 ? -1 : 1;
              const ax = crossPhase ? -crossPhase.limbY * sign : 1, ay = crossPhase ? crossPhase.limbX * sign : 0;
              const half = Math.min(w / (2 * Math.max(Math.abs(ax), 1e-6)), h / (2 * Math.max(Math.abs(ay), 1e-6)));
              const wireField = crossPhase ? 2 * Math.atan(half / P.k) : fov;
              microAxis.current = { x: ax, y: ay, field: wireField };
              scopeSample.current = { at: tt, realTime: now, seeing: seeingFactor(useGame.getState(), tt), field: wireField, target: sel?.kind === 'target', observable: inspectable(sel, tt) };
              if (obscured(tt)) {
                ctx.fillStyle = 'rgba(10,8,6,0.94)';
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = '#c9a';
                ctx.font = `600 ${15 * dpr}px Inter`;
                ctx.textAlign = 'center';
                ctx.fillText('Observing conditions obscure the field', w / 2, h / 2);
              } else {
                // Mask the actual ridge through the field, including when the
                // crosshair is above it but an object is below it.
                const below = (x: number, y: number) => { const p = toHorizontal(P.unproject(x, y), f); return p.alt <= skyline(land, p.az); };
                const ridge: { x: number; y: number }[] = [];
                if (toHorizontal(center, f).alt < Math.atan(sys.hillHeight / 5200) + 4 * DEG + fov * h / w) for (let i = 0; i <= 24; i++) {
                  const x = w * i / 24;
                  let lo = 0, hi = h;
                  if (below(x, 0)) hi = 0;
                  else if (!below(x, h)) lo = h;
                  else for (let j = 0; j < 11; j++) { const mid = (lo + hi) / 2; if (below(x, mid)) hi = mid; else lo = mid; }
                  ridge.push({ x, y: (lo + hi) / 2 });
                }
                if (ridge.some((p) => p.y < h)) { ctx.fillStyle = '#100e0e'; ctx.beginPath(); ctx.moveTo(0, h); for (const p of ridge) ctx.lineTo(p.x, p.y); ctx.lineTo(w, h); ctx.closePath(); ctx.fill(); }
              }
              if (!eclipseWatching && !phaseWatching) {
                // Reticle.
                ctx.strokeStyle = s.accessibility.highContrast ? '#ffe5a8' : 'rgba(255,90,90,0.85)';
                ctx.lineWidth = (s.accessibility.largeTargets ? 2 : 1) * dpr;
                const g = 10 * dpr;
                ctx.beginPath();
                ctx.moveTo(w / 2 - 60 * dpr, h / 2);
                ctx.lineTo(w / 2 - g, h / 2);
                ctx.moveTo(w / 2 + g, h / 2);
                ctx.lineTo(w / 2 + 60 * dpr, h / 2);
                ctx.moveTo(w / 2, h / 2 - 60 * dpr);
                ctx.lineTo(w / 2, h / 2 - g);
                ctx.moveTo(w / 2, h / 2 + g);
                ctx.lineTo(w / 2, h / 2 + 60 * dpr);
                ctx.stroke();
              }
              // Calipers (filar micrometer).
              if (tab === 'micro') {
                for (const [key, x, color] of [['A', calip.current.x1, '#6cf0ff'], ['B', calip.current.x2, '#78ffaa']] as const) {
                  const X = w / 2 + x * P.k * ax, Y = h / 2 + x * P.k * ay, active = wire === key;
                  const span = (crossPhase ? Math.min(w, h) : h) * .34;
                  ctx.strokeStyle = active ? '#ffc46b' : color; ctx.lineWidth = (active ? 1.8 : 1) * dpr;
                  ctx.beginPath(); ctx.moveTo(X - ay * span, Y + ax * span); ctx.lineTo(X + ay * span, Y - ax * span); ctx.stroke();
                  const tagX = X - ay * span * .55, tagY = Y + ax * span * .55;
                  ctx.fillStyle = active ? '#ffc46b' : color;
                  ctx.beginPath(); ctx.arc(tagX, tagY, (s.accessibility.largeTargets ? 14 : 9) * dpr, 0, TAU); ctx.fill();
                  ctx.fillStyle = '#07101d'; ctx.font = `700 ${12 * presentation.textSize * dpr}px Inter`; ctx.textAlign = 'center'; ctx.fillText(key, tagX, tagY + 4 * dpr);
                }
              }
              const activeWire = wire === 'B' ? calip.current.x2 : calip.current.x1;
              pixelSample.current={canvas:ctx.canvas,x:w/2+activeWire*P.k*ax,y:h/2+activeWire*P.k*ay};
              // Scale bar.
              const bar = pickBar(w / P.k / 4);
              ctx.fillStyle = 'rgba(255,255,255,0.8)';
              ctx.fillRect(16 * dpr, h - 24 * dpr, bar.rad * P.k, 2 * dpr);
              ctx.font = `${12 * presentation.textSize * dpr}px JetBrains Mono`;
              ctx.textAlign = 'left';
              ctx.fillText(bar.label, 16 * dpr, h - 30 * dpr);
            }}
          />
        )}
        {tab !== 'micro' && !watching && !wideWatch && !phaseWatching && (
        <div className="obs-stage-controls">
          <div className="row obs-mode-switch">
            <button className={`btn small ${mode === 'sky' ? 'primary' : ''}`} onClick={() => setMode('sky')}>
              Wide sky
            </button>
            <button
              data-tut="obs-scope-btn"
              className={`btn small ${mode === 'scope' ? 'primary' : ''}${mode === 'sky' && sel && sel.kind !== 'star' && !s.identified ? ' quest-pulse' : ''}`}
              onClick={() => (sel ? setMode('scope') : toast('Tap a light in the sky first'))}
            >
              Telescope
            </button>
          </div>
          <button className={`camp-bubble obs-bubble${showEcl ? ' on' : ''}`} aria-pressed={showEcl} aria-label="Show the ecliptic" title="Ecliptic: the path of the star across the sky. In the telescope, ecliptic north is up and east is left." onClick={() => setShowEcl(!showEcl)}><Icon name="sun" size={18}/><span className="obs-bubble-text">Ecliptic</span></button>
          <button className={`camp-bubble obs-bubble${labels ? ' on' : ''}`} aria-pressed={labels} aria-label="Show light labels" title="Neutral labels on the visible lights" onClick={() => setLabels(!labels)}><Icon name="layers" size={18}/><span className="obs-bubble-text">Labels</span></button>
          {tab === 'sky' && !fieldSite && !s.tutorial.active && <button className={`camp-bubble obs-bubble${watchMenu ? ' on' : ''}${auroraActive || meteorActive ? ' alert' : ''}`} aria-expanded={watchMenu} aria-label="Sky watches" title="Meteor, aurora and other watches" onClick={() => setWatchMenu(!watchMenu)}><Icon name="moon" size={18}/><span className="obs-bubble-text">Watches</span>{(auroraActive || meteorActive) && <span className="camp-bubble-dot" aria-hidden="true"/>}</button>}
          {tab === 'sky' && watchMenu && !fieldSite && !s.tutorial.active && <div className="camp-bubble-menu obs-watch-menu panel">
            {sys.features.locked && <button className="btn small ghost" ref={flareButton} onClick={() => { setWatchMenu(false); setMode('sky'); setWatchOpen('flare'); }}>Flare monitor</button>}
            {sys.features.inner && s.identified && <button className="btn small ghost" ref={phaseButton} onClick={() => { setWatchMenu(false); centrePhase(); setWatchOpen('phase'); }}>Planet phase watch</button>}
            <button className="btn small ghost" ref={meteorButton} onClick={() => { setWatchMenu(false); setMode('sky'); setWatchOpen('meteors'); }}>Meteor watch{meteorActive ? ' · active' : ''}</button>
            {!sys.features.real && <button className="btn small ghost" ref={auroraButton} onClick={() => { setWatchMenu(false); setMode('sky'); setWatchOpen('aurora'); }}>Aurora watch{auroraActive ? ' · visible' : ''}</button>}
            <ArchiveButton />
          </div>}
        </div>
        )}
        {mode === 'scope' && tab !== 'micro' && !watching && !phaseWatching && (
          <div className="panel panel-pad stage-bottom obs-fov" data-tut="obs-fov" style={{ width: 'min(440px, calc(100% - 16px))', padding: '8px 12px' }}>
            {sel && sel.kind !== 'star' && sel.kind !== 'relay' && !s.identified && <button className="btn primary obs-identify" disabled={!available} onClick={identify} data-tut="obs-identify">This is the blue planet</button>}
            <div className="row between">
              <span className="muted" style={{ fontSize: 13 }}>Field of view</span>
              <span className="mono">{fov > 0.1 * DEG ? `${fmt(fov / DEG, 2)}°` : `${fmt(fov / ARCSEC, 0)}″`}</span>
            </div>
            <input type="range" aria-label="Telescope field of view" aria-valuetext={`${Math.pow(10, fovLog).toFixed(3)} degrees`} min={Math.log10(0.015)} max={Math.log10(4)} step={0.01} value={fovLog} onChange={(e) => setFovLog(Number(e.target.value))} />
            <div className="row sky-pan"><button className="btn small" aria-label="Move telescope image left" onClick={() => nudgeImage(1, 0)}>◀</button><button className="btn small" aria-label="Move telescope image up" onClick={() => nudgeImage(0, -1)}>▲</button><button className="btn small" aria-label="Move telescope image down" onClick={() => nudgeImage(0, 1)}>▼</button><button className="btn small" aria-label="Move telescope image right" onClick={() => nudgeImage(-1, 0)}>▶</button></div>
            <div className="faint hide-phone" style={{ fontSize: 12 }}>Drag to fine-tune the pointing. The drive keeps tracking your target.</div>
          </div>
        )}

      </div>}

      <div className="tool-side">
        {!watching && !wideWatch && !phaseWatching && tab === 'sky' && <ScienceTask step="Sky" action={mode === 'sky' ? 'Tap a light, then look at it through the telescope' : 'Is it a disk or a point? Compare it with the stars around it'} state="live" />}
        {mode === 'scope' && tab === 'micro' && <div className="panel micrometer-controls" role="group" aria-label="Micrometer wire controls">
          <div className="row">{(['A', 'B', 'pan'] as const).map((value) => <button key={value} className="btn small" aria-pressed={wire === value} onClick={() => { chooseWire(value); sfx('detent'); }}>{value === 'pan' ? 'Pan image' : `Wire ${value}`}</button>)}</div>
          <div className="row"><button className="btn small" aria-label={sys.features.inner ? 'Decrease selected wire position' : 'Move selected wire left'} disabled={wire === 'pan'} onClick={() => { adjustWire(-1); sfx('detent'); }}>{sys.features.inner ? '− Wire' : '← Wire'}</button><button className="btn small" aria-label={sys.features.inner ? 'Increase selected wire position' : 'Move selected wire right'} disabled={wire === 'pan'} onClick={() => { adjustWire(1); sfx('detent'); }}>{sys.features.inner ? '+ Wire' : 'Wire →'}</button><select className="input" aria-label="Wire step in arcseconds" value={wireStep} onChange={(e) => setWireStep(Number(e.target.value))}><option value={1}>1″</option><option value={.1}>0.1″</option><option value={.01}>0.01″</option></select></div>
          <div className="row"><button className="btn small" aria-label="Magnify micrometer image" onClick={() => setFovLog((v) => Math.max(Math.log10(minScopeFov), v - .1))}>Zoom +</button><button className="btn small" aria-label="Widen micrometer image" onClick={() => setFovLog((v) => Math.min(Math.log10(4), v + .1))}>Zoom −</button><span className="faint">{wire === 'pan' ? 'Image pan selected' : `Wire ${wire} selected`}</span></div>
          <div className="science-precision"><div><b>{wire === 'pan' ? 'Image pointing' : `Active wire ${wire}`}</b><span className="mono">Step {wireStep}″</span><button className="btn small" aria-expanded={pixelLoupe} onClick={()=>setPixelLoupe(!pixelLoupe)}>{pixelLoupe ? 'Close pixel inspection' : 'Inspect visible pixels'}</button></div>{pixelLoupe && <><CanvasView className="science-pixel-canvas" role="img" aria-label="Four times magnified crop of the current telescope pixels around the selected wire" style={{height:110,width:'100%',border:'1px solid #637582',borderRadius:5}} maxFps={15} draw={({ctx,w,h,dpr})=>{ctx.fillStyle='#020509';ctx.fillRect(0,0,w,h);const sample=pixelSample.current;if(!sample)return;const ratio=sample.canvas.width/Math.max(1,sample.canvas.clientWidth),sw=w/dpr*ratio/4,sh=h/dpr*ratio/4;ctx.imageSmoothingEnabled=false;ctx.drawImage(sample.canvas,sample.x-sw/2,sample.y-sh/2,sw,sh,0,0,w,h);}} /><span className="faint">4× crop of the current pixels · no added resolving power. Your selected wire supplies the centre.</span></>}</div>
        </div>}
        {auroraWatching ? <AuroraWatch land={land} phase={() => auroraPhase.current}
          camera={() => ({ az: cam.current.az, alt: cam.current.alt, fov: cam.current.fov, w: viewSize.current.w, h: viewSize.current.h })}
          orient={(az, alt) => { cam.current = { ...cam.current, az, alt, fov: Math.max(cam.current.fov, 75 * DEG) }; refreshCamera((n) => n + 1); }}
          close={() => { setWatchOpen(null); requestAnimationFrame(() => auroraButton.current?.focus()); }} /> :
          meteorWatching ? <MeteorWatch land={land} pan={panSky} zoom={zoomSky}
          camera={() => ({ az: cam.current.az, alt: cam.current.alt, fov: cam.current.fov, w: viewSize.current.w, h: viewSize.current.h })}
          close={() => { setWatchOpen(null); requestAnimationFrame(() => meteorButton.current?.focus()); }} /> :
          flareWatching ? <FlareMonitor onClose={() => {
            setWatchOpen(null); requestAnimationFrame(() => flareButton.current?.focus());
          }} /> :
          phaseWatching ? <PhaseWatch read={readPhase} onFrame={() => centrePhase()}
            onClose={() => { setWatchOpen(null); setMode('sky'); setFovLog(Math.log10(2)); requestAnimationFrame(() => phaseButton.current?.focus()); }} /> :
          watching === 'eclipse' ? <EclipseWatch read={readEclipse} centre={() => centreWatch('eclipse')}
          widen={() => setFovLog((v) => Math.min(Math.log10(4), v + .28))} close={closeWatch} /> :
          watching === 'occultation' ? <OccultationWatch read={readWatch} onCentre={() => centreWatch('occultation')}
            onWiden={() => setFovLog((v) => Math.min(Math.log10(4), v + .28))} onClose={closeWatch} /> : <>
        {fieldSite && <section className="panel panel-pad surface-card" aria-label="Portable observatory">
          <strong>{REGIONAL_SITES.find(site=>site.id===fieldSite.id)?.label ?? 'Field observatory'}</strong>
          <p className="muted">{fmt(fieldSite.height ?? 0,0)} m elevation. The portable scope sees over more of the local horizon. Automated trackers stay at camp.</p>
          <button className="btn small" onClick={() => {const live=useGame.getState();useGame.setState({screen:'map',surface:{...live.surface,outpost:live.surface.outpost && {...live.surface.outpost,active:false}}});}}>Return to surface map</button>
        </section>}
        <div className="science-optical-status"><ViewLabel kind="live">{clock.paused ? 'Held sky · expedition paused' : 'Live sky'}</ViewLabel><span>Ecliptic north ↑ · east ← in telescope</span></div>
        <ToolHeader practice="sky" title="Observatory" sub={fieldSite || s.camp?.coordinate
          ? `Sky from ${fieldSite ? 'the outpost' : 'camp'} · ${fmt(Math.abs(sys.site.lat / DEG), 2)}° ${sys.site.lat < 0 ? 'S' : 'N'} · ${fmt(Math.abs(sys.site.lon / DEG), 2)}° ${sys.site.lon < 0 ? 'W' : 'E'}`
          : 'Tracker + telescope. Positions are measured against the background stars.'} />
        {tab === 'moon' && <button className="btn small" onClick={() => setMoonChartFocus(!moonChartFocus)}>{moonChartFocus ? 'Show sky beside the chart' : 'Focus on the moon chart'}</button>}
        {mode === 'scope' && tab !== 'orbit' && <SeeingConditions />}
        {!fieldSite && <div className="panel panel-pad obs-tabs" style={{ padding: 6 }}>
          <div className="row" style={{ gap: 4 }}>
            {TABS.filter((tb) => (tb.id !== 'transit' || sys.features.inner) && (tb.id !== 'orbit' || !!sys.target.e || !!sys.giant) && (tb.id !== 'giant' || !!sys.giant) && (tb.id !== 'stars' || !!sys.features.stars)).map((tb) => (
              <button
                key={tb.id}
                data-tut={`obs-tab-${tb.id}`}
                className={`btn small ${tab === tb.id ? 'primary' : 'ghost'}`}
                onClick={() => {
                  setTab(tb.id);
                  if (tb.id === 'stars') pointStar(stellarIndex);
                  if (tb.id === 'micro') { calip.current = { ...calip.current, x1: -Math.tan(fov / 10), x2: Math.tan(fov / 10) }; chooseWire('A'); }
                }}
                style={{ flex: 1 }}
              >
                {tb.label}
              </button>
            ))}
          </div>
        </div>}

        {tab === 'sky' && (
          <>
          <SkyExplorer lights={skyLights} selected={sel} known={s.identified} wide={mode === 'sky'} az={cam.current.az} alt={cam.current.alt} field={cam.current.fov} labels={labels} onLabels={() => setLabels(!labels)} pan={panSky} zoom={zoomSky} select={selectLight} focus={focusWide} coaching={rules.coaching} />
          <div className="panel panel-pad stack" aria-label="Selected light observations">
            <b>{selLabel(sel)}</b>
            {sel && available && <div className="muted" style={{ fontSize: 13 }}>Altitude {fmt(altOf(sel) / DEG, 1)}°</div>}
            {sel && <div className="callout tip" role="status">{selectionCue()}</div>}
            <div className="muted" style={{ fontSize: 13 }}>
              {watchRelay && mode === 'scope' ? 'The mount follows the selected light. Use the aim controls to centre it.' : !sel ? 'Tap a light in the sky, or pick one from Lights in this view.' : mode === 'sky' ? 'Now press Telescope to look closer.' : !s.identified && sel.kind !== 'star' ? 'Does it look like the blue planet? If so, press This is the blue planet on the image.' : 'Drag to look around, pinch or scroll to zoom.'}
            </div>
            {watchRelay && <RelayWatch scope={mode === 'scope'} canKeep={notebookAllowed} canStep={relayCanWait(t)}
              canRead={relayEvidence.motion && !relayReadIssue}
              followLabel={clock.paused || Number.isFinite(clock.stopAt) ? 'Follow in telescope' : 'Pause and follow in telescope'}
              reason={relayEvidence.motion ? relayReadIssue : relayReason}
              coaching={rules.coaching && (s.settings.difficulty !== 'cadet' || s.settings.cadetGuidance !== false)}
              onScope={followRelay} onKeep={() => logSighting('')}
              onStep={stepRelayWatch} onZoom={() => pointAt('relay', 0.05)} onRead={readRelayTag} />}
            {s.identified && sel?.kind !== 'target' && (
              <button
                className="btn"
                onClick={() => {
                  setSel({ kind: 'target' });
                  aim.current = { a: 0, b: 0 };
                }}
              >
                Select the blue planet
              </button>
            )}
          </div>
          <details className="panel panel-pad obs-notebook"><summary><b>Observation notebook</b> <span className="faint">optional</span></summary>
          <SkyNotebook selectedKey={sel ? skyKey(sel) : undefined} code={sel ? skyCode(sys.seed, sel) : ''} canLog={notebookAllowed} reason={!sel ? 'Select a comparison light to begin.' : sel.kind === 'star' ? 'Use the Year tab for solar-filter star-position observations.' : relayReason || notebookStatus.reason} onLog={logSighting} />
          </details>
          </>
        )}

        {tab === 'year' && sys.features.locked && (
          <YearPanel
            locked
            onPoint={() => {}}
            canLog={yearStatus.ok}
            reason={yearStatus.reason}
            status={yearStatus}
            onLog={() => {
              const current = useGame.getState(), live = opticalStatus(sys, current, clock.t, 'locked-year');
              if (!live.ok) return toast(live.reason);
              const lastObs = useGame.getState().starObs.at(-1);
              if (lastObs && clock.t - lastObs.at < 0.5 * DAY) return toast('Already logged today. Log again on another day, so the sky has moved on.');
              // The reference star's hour angle: how far the sky has turned (with a small reading error).
              const v = (((meridianAngle(sys, clock.t, sys.site) + (Math.random() - 0.5) * 0.04 * DEG) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
              useGame.setState((st) => ({ starObs: [...st.starObs, { at: clock.t, v, observer: fieldSite ?? currentObservationSite(), source: 'tracker', environment: { instrument: 'telescope', at: clock.t, rawValue: v, seeing: { factor: live.seeing, frozen: false } } }] }));
              toast('Sky position logged');
              sfx('shutter');
            }}
          />
        )}
        {tab === 'year' && !sys.features.locked && (
          <YearPanel
            onPoint={() => (pointAt('star', 2), flag('scope-star'))}
            canLog={yearReady && yearStatus.ok}
            reason={!yearReady ? 'Select the star and open the telescope (the solar filter fits automatically).' : yearStatus.reason}
            status={yearReady ? yearStatus : undefined}
            onLog={() => {
              const c = pointing(clock.t);
              if (!c || mode !== 'scope' || sel?.kind !== 'star') return;
              const position = toHorizontal(topocentric(sys, 'star', clock.t, sys.site), localFrame(sys, clock.t, sys.site));
              const live = opticalStatus(sys, useGame.getState(), clock.t, 'solar-year', { horizon: skyline(land, position.az), inField: inspectable(sel, clock.t) });
              if (!live.ok) return toast(live.reason);
              const lastObs = useGame.getState().starObs.at(-1);
              if (lastObs && clock.t - lastObs.at < 0.5 * DAY) return toast('Already logged today. Log again on another day, so the sky has moved on.');
              const v = eclLon(c);
              const observation = { at: clock.t, v, observer: fieldSite ?? currentObservationSite(), source: 'manual' as const, environment: { instrument: 'telescope' as const, at: clock.t, rawValue: v, seeing: { factor: live.seeing, frozen: false } } };
              useGame.setState((st) => ({ starObs: [...st.starObs, observation] }));
              compareStarTrial(observation);
              toast('Star position logged');
              sfx('shutter');
            }}
          />
        )}

        {tab === 'track' && <TrackerPanel onWide={() => setMode('sky')} onFind={() => { setTab('sky'); if (!sel || sel.kind === 'star') setMode('sky'); }} />}
        {tab === 'transit' && <TransitPanel onPoint={() => pointAt('star', 1.2)} onTracker={() => { setTab('track'); setMode('sky'); }} />}

        {tab === 'micro' && (
          <div className="panel panel-pad stack micro-main">
            <b>Angular size</b>
            <div className="row"><button className={`btn small ${mode === 'sky' ? 'primary' : ''}`} onClick={() => setMode('sky')}>Wide sky</button><button data-tut="obs-scope-btn" className={`btn small ${mode === 'scope' ? 'primary' : ''}`} onClick={() => sel ? setMode('scope') : toast('Point at a light first')}>Telescope</button></div>
            <div className="muted" style={{ fontSize: 13 }}>
              {sys.features.inner ? 'Point at the planet, then drag the two wires onto the two tips of the lit crescent.' : 'Point at the planet, then drag wire A onto one edge of the disk and wire B onto the other.'} The edge is blurry: put each wire where the brightness falls to about half, not out at the faint glow.
            </div>
            <span className="sr-only">Keyboard 1/2 selects a wire, 0 pans the image, and Shift makes smaller adjustments.</span>
            <button className="btn" data-tut="micro-point" onClick={() => { centrePhase(true); flag('micro-ready'); }} disabled={!s.identified}>
              Point at the blue planet
            </button>
            <details className="measurement-help" open={s.tutorial.active || undefined}><summary>Zoom and nudge</summary><div className="stack" data-tut="obs-fov">
              <label className="field">Field of view · {fmt(fov / ARCSEC, 1)}″<input type="range" aria-label="Telescope field of view" aria-valuetext={`${Math.pow(10, fovLog).toFixed(3)} degrees`} min={Math.log10(sys.features.inner ? .001 : .015)} max={Math.log10(4)} step={.01} value={fovLog} onChange={(e) => setFovLog(Number(e.target.value))} /></label>
              <div className="row sky-pan"><button className="btn small" aria-label="Move telescope image left" onClick={() => nudgeImage(1, 0)}>◀</button><button className="btn small" aria-label="Move telescope image up" onClick={() => nudgeImage(0, -1)}>▲</button><button className="btn small" aria-label="Move telescope image down" onClick={() => nudgeImage(0, 1)}>▼</button><button className="btn small" aria-label="Move telescope image right" onClick={() => nudgeImage(-1, 0)}>▶</button></div>
            </div></details>
            <MicroReadout calip={calip} />
            <button
              data-tut="micro-log"
              className="btn primary"
              disabled={!(mode === 'scope' && sel?.kind === 'target' && s.identified && diameterStatus.ok && (!innerDiameter || !!innerDiameter.sighting))}
              onClick={() => {
                const a = wireDiameter(calip.current.x1, calip.current.x2), sample = scopeSample.current;
                if (!sample || !sample.target || !sample.observable || sel?.kind !== 'target' || !useGame.getState().identified) return toast('Bring an observable target into the current field first.');
                const { system: sysNow } = currentWorld();
                const position = toHorizontal(topocentric(sysNow, 'target', clock.t, sysNow.site), localFrame(sysNow, clock.t, sysNow.site));
                const live = opticalStatus(sysNow, useGame.getState(), clock.t, 'diameter', { horizon: skyline(land, position.az), inField: mode === 'scope' && inspectable(sel, clock.t) });
                if (!live.ok) return toast(live.reason);
                if (sysNow.features.inner) {
                  const view = readPhase(clock.t);
                  if (!view.sighting) return toast(view.reason);
                }
                if (a === null || a < 0.3 * ARCSEC) return toast('The wires are on top of each other. Set them on opposite edges of the disk.');
                const limit = Math.tan(sample.field / 2);
                if (Math.abs(calip.current.x1) > limit || Math.abs(calip.current.x2) > limit) return toast('Both wires must be visible in the field.');
                const sightingId = `${s.runId}:${sample.at}`, prior = s.readings.find((r) => r.key === 'alpha2' && r.micrometer?.sightingId === sightingId);
                const reading = { key: 'alpha2' as const, value: a, at: sample.at, note: `day ${fmt(sample.at / DAY, 4)} · manual micrometer`,
                  micrometer: { sightingId, wireA: calip.current.x1, wireB: calip.current.x2, field: sample.field, stepArcsec: wireStep, realSampleMs: sample.realTime, revisions: prior ? prior.micrometer!.revisions + 1 : 0 },
                  environment: { instrument: 'telescope' as const, at: sample.at, rawValue: a, seeing: { factor: sample.seeing, frozen: false } } };
                if (prior) {
                  s.set({ readings: s.readings.map((r) => r.id === prior.id ? { ...r, ...reading, kept: true } : r) });
                  acknowledgeObservation(s.readings, useGame.getState().readings, s.runId);
                }
                else s.addReading(reading);
                const trueSize = 2 * Math.asin(Math.min(1, sysNow.target.radius / norm(topocentric(sysNow, 'target', sample.at, sysNow.site))));
                const sizeWarn = s.tutorial.active || Math.abs(a / trueSize - 1) <= 0.2 ? '' : (a > trueSize ? 'Logged, but it looks too wide. The blur makes the disk look bigger than it is: move the wires in to where the brightness drops to half, then log again.' : 'Logged, but it looks too narrow. Move the wires out to the edges of the disk, then log again.');
                const warn = outlierNote(a, s.readings.filter((r) => r.key === 'alpha2' && r.kept && r.id !== prior?.id).map((r) => r.value), 0.15);
                toast(sizeWarn || (warn ? `${prior ? 'Revised' : 'Logged'} ${fmt(a / ARCSEC, 2)}″ — far from your other sightings. Check the wires.` : `${prior ? 'Sighting revised' : 'Diameter logged'}: ${fmt(a / ARCSEC, 2)}″`));
                sfx('shutter');
              }}
            >
              Log diameter
            </button>
            {mode === 'scope' && sel?.kind === 'target' && s.identified ? <ObservingStatus status={diameterStatus} /> : <div className="faint">Point the telescope at the identified blue planet to measure its diameter.</div>}
            {innerDiameter?.reason && mode === 'scope' && <div className="faint">{innerDiameter.reason}</div>}
            <details className="measurement-help"><summary>Optional: diameter, distance and repeat observations</summary><p>At a paused observation time, logging again updates that sighting.</p><p>Separate sights after the image changes can test repeatability. Re-marking the same observation time updates one reading. Shared blur, limb judgement and alignment offsets remain even with many dates. Fine wire steps improve control; they do not certify that precision.</p><p>Use the distance at the diameter’s date to infer radius. Distance uncertainty and angular uncertainty both matter; Flight School offers optional practice with their contributions.</p></details>
            <Formula>R₂ = d(t) · sin(α₂/2)</Formula>
            <ReadingsTable k="alpha2" render={(v) => `${fmt(v / ARCSEC, 2)}″`} />
            <SendReadings k="alpha2" tut="micro-send" />
            <AngularSizeInvestigation />
          </div>
        )}

        {tab === 'orbit' && <OrbitPanel />}
        {tab === 'giant' && <GiantPanel />}
        {tab === 'stars' && <StarsPanel selected={stellarIndex} point={pointStar} choose={index => { setStellarIndex(index); pointStar(index); }} />}
        {tab === 'moon' && <>
          {s.identified && sys.features.moon && !s.tutorial.active && <div className="row moon-watch-controls">
            <button ref={watchButton} className="btn" onClick={() => { centreWatch('occultation'); setWatchOpen('occultation'); }}>Open occultation watch</button>
            <button ref={eclipseButton} className="btn" onClick={() => { centreWatch('eclipse'); setWatchOpen('eclipse'); }}>Open eclipse watch</button>
          </div>}
          <MoonPanel />
        </>}
        </>}
      </div>
    </div>
  );
}

// In a watch, preserve the close-up field along the shorter side so a
// shallow landscape viewport can still show the whole limb.
const watchField = (fov: number, w: number, h: number) => fov * Math.max(1, w / Math.max(1, h));

function pickBar(maxRad: number) {
  const opts = [0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1800, 3600].map((a) => a * ARCSEC);
  let r = opts[0];
  for (const o of opts) if (o <= maxRad) r = o;
  const label = r >= 3600 * ARCSEC ? `${r / DEG}°` : r >= 60 * ARCSEC ? `${r / ARCSEC / 60}′` : `${r / ARCSEC}″`;
  return { rad: r, label };
}

function MicroReadout({ calip }: { calip: React.MutableRefObject<{ x1: number; x2: number }> }) {
  const [, refresh] = useState(0);
  useEffect(() => { const timer = setInterval(() => refresh((n) => n + 1), 80); return () => clearInterval(timer); }, []);
  return <div className="stack"><div className="readout" aria-label="Measured angular diameter">{fmt((wireDiameter(calip.current.x1, calip.current.x2) ?? 0) / ARCSEC, 3)}″</div><div className="faint">A <output aria-label="Wire A position">{fmt(Math.atan(calip.current.x1) / ARCSEC, 3)}</output>″ · B <output aria-label="Wire B position">{fmt(Math.atan(calip.current.x2) / ARCSEC, 3)}</output>″ relative to the optical axis.</div></div>;
}

function YearPanel({ canLog, reason, onLog, onPoint, locked = false, status }: { canLog: boolean; reason: string; onLog: () => void; onPoint: () => void; locked?: boolean; status?: ReturnType<typeof opticalStatus> }) {
  const obs = useGame((s) => s.starObs);
  const [band, setBand] = useState<[number, number] | null>(null);
  const manual = hasChallenge(useGame.getState(), 'handFit');
  const analysis = analyzeYear(obs, band), { fit } = analysis, pts = analysis.points;
  const auto = useGame((s) => !!s.yearAuto);
  const lesson = useGame((s) => s.tutorial.active);
  const simple = !locked && !lesson;
  const skipDays = (days: number) => { clock.stopAt = clock.t + days * DAY; clock.pauseAtStop = true; clock.warpIndex = WARPS.length - 1; clock.paused = false; clock.emit(); };
  const days = new Set(obs.map((o) => Math.floor(o.at / DAY))).size;
  const span = obs.length > 1 ? (obs.at(-1)!.at - obs[0].at) / DAY : 0;
  return (
    <div className="panel panel-pad stack">
      <b>Length of the year</b>
      {simple && (!auto ? <>
        <div className="muted" style={{ fontSize: 13 }}>The star slides a little against the background stars every day. One full lap is one year. ECHO can log it at every clear sunrise or sunset for you.</div>
        <button className="btn primary guide-glow" onClick={() => useGame.setState({ yearAuto: true })}>Start the year log</button>
      </> : <>
        <div className="year-auto-status"><b>Year log running ✓</b><span>{days} day{days === 1 ? '' : 's'} logged · {fmt(span, 0)}-day baseline</span></div>
        <progress max={30} value={Math.min(30, span)} aria-label="Year log baseline" />
        <div className="muted" style={{ fontSize: 13 }}>{fit && span >= 20 ? 'Enough to estimate the year. Send it below, or let it run longer for a better value.' : 'About 30 days of baseline gives a good line. Clear skies only; you can do other work meanwhile.'}</div>
        <div className="row cruise-wrap"><button className="btn small" onClick={() => skipDays(5)}>Skip 5 days</button><button className="btn small ghost" onClick={() => useGame.setState({ yearAuto: false })}>Stop the log</button></div>
      </>)}
      {simple && <details className="measurement-help"><summary>Log by hand instead</summary><div className="stack">
        <button className="btn" data-tut="year-point" onClick={onPoint}>Point at the star (solar filter)</button>
        <button className="btn" disabled={!canLog} onClick={onLog} data-tut="year-log">Log star position</button>
        {status ? <ObservingStatus status={status} /> : !canLog && <div className="amber" style={{ fontSize: 13 }}>{reason}</div>}
      </div></details>}
      {!simple && (locked ? (
        <div className="muted" style={{ fontSize: 13 }}>
          The star never moves here — this planet keeps one face to it. But it still turns once per orbit, so the whole starry sky wheels overhead
          once a year. Log where a reference star stands (its hour angle) now and again over days or weeks: it turns 360° per year.
        </div>
      ) : (
        <div className="muted" style={{ fontSize: 13 }}>
          At sunrise or sunset, centre the star in the telescope and log its position against the background stars. Come back days or weeks later.
          The star drifts east by 360° per year.
        </div>
      ))}
      {!simple && !locked && (
        <button className="btn" data-tut="year-point" onClick={onPoint}>
          Point at the star (solar filter)
        </button>
      )}
      {!simple && <button className="btn primary" disabled={!canLog} onClick={onLog} data-tut="year-log">
        {locked ? 'Log the sky’s turn' : 'Log star position'}
      </button>}
      {!simple && (status ? <ObservingStatus status={status} /> : !canLog && <div className="amber" style={{ fontSize: 13 }}>{reason}</div>)}
      {locked && <MeasurementSources instrument="locked-year" />}
      {(!simple || obs.length > 0) && <div id="year-observations" tabIndex={-1} data-tut="year-fit" className="stack">
      <YearPlot analysis={analysis} manual={manual} band={band} onBand={setBand} />
      {pts.length > 0 && <>
        <div className="faint">Drag across the chart to select dates, or use these range fields. Excluded observations remain visible.</div>
        <div className="row year-date-range"><label className="field">From day<input className="input" type="number" step="any" value={Number((band?.[0] ?? pts[0].x).toFixed(4))} onChange={(e) => { if (e.target.value !== '' && Number.isFinite(Number(e.target.value))) setBand([Number(e.target.value), band?.[1] ?? pts.at(-1)!.x]); }} /></label><label className="field">To day<input className="input" type="number" step="any" value={Number((band?.[1] ?? pts.at(-1)!.x).toFixed(4))} onChange={(e) => { if (e.target.value !== '' && Number.isFinite(Number(e.target.value))) setBand([band?.[0] ?? pts[0].x, Number(e.target.value)]); }} /></label></div>
        <button className="btn small" onClick={() => setBand(null)}>Use all observing dates</button>
        <details className="measurement-help"><summary>Observation log and conditions</summary><table className="log"><thead><tr><th>Day</th><th>Chart position (°)</th><th>Image / source</th></tr></thead><tbody>{pts.map((p, i) => <tr key={`${p.x}:${i}`}><td>{fmt(p.x, 3)}</td><td>{fmt(p.y, 3)}</td><td>{p.observation.environment?.seeing ? p.observation.environment.seeing.factor > 1.5 ? 'Turbulent' : 'Steadier' : 'Not recorded'}{p.observation.source === 'echo' ? ' · ECHO supplied' : p.observation.source === 'manual' ? ' · manual' : p.observation.source === 'tracker' ? ' · tracker sample' : ' · source not recorded'}</td></tr>)}</tbody></table></details>
      </>}
      <YearFitDetails analysis={analysis} manual={manual} send />
      <details className="measurement-help"><summary>What can these dates establish?</summary><p>One date provides no time baseline. Two dates define an early line but cannot establish scatter. More separated dates can test that line; extra readings at the same instant do not provide more time coverage.</p><p>The fitted rate assumes approximately steady angular drift over the selected interval. Curvature, shared centring offsets and changing image quality can make a straight line inadequate. The shortest-turn unwrap also assumes no unobserved extra revolutions between successive dates; very long gaps can hide a turn.</p><p>Keep your observations and choose another date if the drift is small relative to your aiming uncertainty. More observations do not guarantee a narrower or more accurate result.</p></details>
      <Formula>{locked ? 'P₁ = 360° / (sky turn rate)' : 'P₁ = 360° / (daily drift)'}</Formula>
      </div>}
      {!simple && <YearInvestigation observations={obs} locked={locked} manual={manual} />}
      {!locked && simple && fit && span >= 20 && <ForecastOffer what="the length of the year" />}
      {!locked && forecastsOn(useGame.getState()) && <ReadingPredictionPractice kind="star" />}
      {!locked && forecastsOn(useGame.getState()) && <StarPrediction pts={analysis.used} ready={manual ? analysis.baseline >= .5 : !!fit} fit={manual ? null : fit} />}
    </div>
  );
}

/** "Extend the line": where will the star be against the stars on a future day? */
function StarPrediction({ pts, fit, ready }: { pts: { x: number; y: number }[]; fit: { slope: number; intercept: number } | null; ready: boolean }) {
  const s = useGame();
  const t = useGameTime(1);
  const [ahead, setAhead] = useState(7);
  const pending = pendingOf(s, 'star'), last = lastOf(s, 'star');
  const latest = s.predictions.filter((p) => p.kind === 'star').at(-1);
  if (s.tutorial.active || (!ready && !pending && !latest)) return null;
  const xT = Math.floor(t / DAY) + ahead;
  const own = fit ? { value: fit.intercept + fit.slope * xT, line: [pts[0].x, xT].map((x) => ({ x, y: fit.intercept + fit.slope * x })) } : null;
  return <details className="measurement-help"><summary>Optional · Plan a star sighting{pending?.fieldTrial ? ' · forecast logged' : latest?.missed ? ' · window passed' : latest?.result && latest.fieldTrial ? ' · comparison ready' : ''}</summary>
    <div className="stack">
      {latest?.missed && <p>The observing window passed without a kept sighting. You can pick another date when you have a usable drift record.</p>}
      {last?.fieldTrial && <FieldTrialResult prediction={last} />}
      {forecastsOn(useGame.getState()) && <ForecastLog kind="star" exclude={last?.fieldTrial ? last.id : undefined} />}
      {pending?.fieldTrial ? <div className="stack">
        <b>Forecast logged</b>
        <div>{fmt(pending.value, 2)}° ± {fmt(pending.sigma, 2)}° · elapsed day {pending.at}</div>
        <div className="muted">Centre and log the star during that day to compare. Visibility still depends on your observing conditions.</div>
        <button className="btn small ghost" onClick={() => s.set({ predictions: s.predictions.filter((p) => p.id !== pending.id) })}>End forecast</button>
      </div> : (ready || pending) && <PredictCard key={xT} kind="star" fieldTrial
        question={<>Choose a position for <b>elapsed day {xT}</b>, then return to log it during that day.</>}
        helper="Follow the drift in your recorded positions. Allow more room in your range if the positions scatter or the forecast reaches far beyond your log."
        extra={<div className="row">{[1, 7, 14, 30].map((d) => <button key={d} aria-pressed={ahead === d} className={`btn small ${ahead === d ? 'primary' : ''}`} onClick={() => setAhead(d)}>{d === 1 ? 'Tomorrow' : `In ${d} days`}</button>)}</div>}
        pts={pts} axis="y" xT={xT} xMax={xT + 2} xLabel="elapsed days" yLabel="star longitude (°)"
        ownFit={own} sigma0={1} sigmaMax={20} pending={pending}
        onCommit={(value, sigma) => {
          if (xT * DAY <= clock.t || pendingOf(useGame.getState(), 'star')) return;
          makePrediction({ kind: 'star', made: clock.t, due: xT * DAY, value, sigma, at: xT, fieldTrial: true });
        }} />}
    </div>
  </details>;
}

function TrackerPanel({ onWide, onFind }: { onWide: () => void; onFind: () => void }) {
  const s = useGame();
  const t = useGameTime(4);
  const [cursor, setCursor] = useState<number | null>(null);
  const obs = targetObservable(t);
  const { system: sysT } = currentWorld();
  const inner = sysT.features.inner;
  const transformed = inner ? s.track.map((o) => ({ ...o, v: (((o.v - starLongitude(sysT, o.at, sysT.site)) / DEG + 540) % 360 - 180) * DEG })) : s.track;
  const cadence = sysT.features.locked ? DAY / 8 : currentWorld().solarDay;
  const replay = observedMotion(transformed, cadence), pts = replay.map(({ x, y }) => ({ x, y }));
  const picks = [...new Set(s.oppPicks.filter(Number.isFinite))].sort((a, b) => a - b);
  const turns = s.turnPicks ?? [];
  const waitingForSecondTurn = !inner && turns.length % 2 === 1;
  const markTurn = (day: number) => {
    const at = day * DAY;
    if (turns.some((x) => Math.abs(x - at) < DAY / 2)) return;
    if (!waitingForSecondTurn) { s.set({ turnPicks: [...turns, at] }); toast('Turning point marked. Now mark where it turns forward again.'); return; }
    const first = turns.at(-1)!;
    const [a, b] = first < at ? [first, at] : [at, first];
    const inside = pts.filter((p) => p.x >= a / DAY && p.x <= b / DAY);
    if (inside.length >= 2 && inside.at(-1)!.y >= inside[0].y) return toast('Between these two points the planet moves forward. Pick the two ends of the backward stretch.');
    const opp = (a + b) / 2;
    s.set({ turnPicks: [...turns, at], oppPicks: [...s.oppPicks, opp] });
    toast(`Opposition ≈ day ${fmt(opp / DAY, 0)}, the middle of the backward stretch`);
    sfx('good');
    setTimeout(checkMissions, 0);
  };
  const S = picks.length >= 2 && picks.at(-1)! > picks[0] ? (picks.at(-1)! - picks[0]) / (picks.length - 1) : null;
  return (
    <div className="panel panel-pad stack">
      <b>{sysT.features.real ? 'Earth tracker' : 'Blue planet tracker'}</b>
      {inner && (
        <div className="muted" style={{ fontSize: 13 }}>
          This planet orbits inside ours, so it never strays far from the star. The tracker logs its elongation — its angle east (+) or west (−)
          of the star — in twilight. Its largest value is the greatest elongation, sin ε = a₂/a₁. Time its transits in the Transit tab.
        </div>
      )}
      {!s.identified ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="amber" style={{ fontSize: 13 }}>The tracker needs to know which light is the blue planet. Find it first: tap a light, open the Telescope, then confirm it.</div>
          <button className="btn primary" onClick={onFind}>Find the blue planet</button>
        </div>
      ) : (
        <>
          <button data-tut="track-toggle" className={`btn ${s.trackOn ? '' : 'primary'}`} onClick={() => (s.set({ trackOn: !s.trackOn }), checkMissions())}>
            {s.trackOn ? 'Auto-log: ON' : sysT.features.locked ? 'Turn on auto-log' : 'Turn on nightly auto-log'}
          </button>
          <ObservingStatus status={obs} />
          <div className="faint">{sysT.features.locked ? `The tracker checks for a usable view every ${cadence / (DAY / 24)} expedition hours in this locked sky.` : 'The tracker keeps one usable sighting per local solar day.'}</div>
        </>
      )}
      <label className="row" style={{ fontSize: 13 }}><input type="checkbox" checked={!!s.settings.skyTrackTrail} onChange={(e) => { s.set({ settings: { ...s.settings, skyTrackTrail: e.target.checked } }); if (e.target.checked) onWide(); }} />Show saved sightings on the wide sky</label>
      {s.settings.skyTrackTrail && <div className="faint">Gold rings are past recorded pointings in the current clear field. Only logs with a saved latitude can be placed here; older longitude-only records stay available in the chart replay. Pan the wide view to inspect them.</div>}
      <div id="tracker-observations" tabIndex={-1} data-tut="track-chart" className="stack">
      {pts.length > 1 && (
        <Chart
          series={[{ pts, color: '#6cc4ff', kind: 'dots' }]}
          markers={[...picks.map((p, i) => ({ x: p / DAY, color: '#5be3a4', label: `${inner ? 'alignment' : 'opposition'} ${i + 1}` })), ...(inner ? [] : turns.map((p) => ({ x: p / DAY, color: '#9aa7b8', label: '' })))]}
          cursor={cursor}
          onCursor={setCursor}
          xLabel="elapsed days"
          yLabel={inner ? 'elongation from the star (°)' : 'longitude vs stars (°)'}
          xFmt={(x) => x.toFixed(0)}
          yFmt={(y) => y.toFixed(1)}
        />
      )}
      {pts.length > 1 && (
        <div className="faint" style={{ fontSize: 12 }}>
          {inner
            ? 'Chart dates start at zero. Drag to zoom or tap a date. Successive alignments of the same type occur about one synodic period apart.'
            : waitingForSecondTurn ? 'Now tap where the line turns upward again, the end of the backward stretch.' : 'When the line starts going down, the planet is moving backward. Tap the day it turns down, then the day it turns up again. Opposition is the middle.'}
        </div>
      )}
      {inner && pts.length > 1 && (
        <div className="faint" style={{ fontSize: 12 }}>
          When the planet passes in front of the star it vanishes from the twilight for a while. The middle of that gap is the moment it passed the
          star (a rougher alternative to timing a transit).
        </div>
      )}
      {pts.length > 0 && <><ObservationReplay points={replay} inner={inner} onCursor={setCursor} /><label className="field">Chart cursor day<input className="input" type="number" step="any" value={cursor ?? ''} min={pts[0].x} max={pts.at(-1)!.x} onChange={(e) => { const v = Number(e.target.value); setCursor(e.target.value !== '' && Number.isFinite(v) && v >= pts[0].x && v <= pts.at(-1)!.x ? v : null); }} /></label></>}
      {cursor !== null && (
        <div className="row between">
          <span className="mono">elapsed day {fmt(cursor, 2)}</span>
          <button
            className="btn primary small"
            onClick={() => {
              if (!inner) { markTurn(cursor); setCursor(null); return; }
              if (s.oppPicks.some((at) => Math.abs(at - cursor * DAY) < 1)) return;
              s.set({ oppPicks: [...s.oppPicks, cursor * DAY] });
              setCursor(null);
              sfx('good');
              setTimeout(checkMissions, 0);
            }}
          >
            {inner ? 'Mark candidate alignment' : waitingForSecondTurn ? 'Mark where it turns forward' : 'Mark where it turns backward'}
          </button>
        </div>
      )}
      </div>
      {waitingForSecondTurn && <div className="row between"><span>Turned backward: <span className="mono">day {fmt(turns.at(-1)! / DAY, 0)}</span></span><button className="btn small ghost" aria-label="Remove" onClick={() => s.set({ turnPicks: turns.slice(0, -1) })}>✕</button></div>}
      {picks.length > 0 && (
        <div className="stack">
          {picks.map((p, i) => (
            <div key={p} className="row between">
              <span>
                {inner ? 'Candidate alignment' : 'Opposition'} {i + 1}: <span className="mono">elapsed day {fmt(p / DAY, 2)}</span>
              </span>
              <button className="btn small ghost" aria-label="Remove" onClick={() => s.set({ oppPicks: s.oppPicks.filter((x) => x !== p), turnPicks: inner ? s.turnPicks : (() => { const k = turns.findIndex((x, j) => j % 2 === 0 && turns[j + 1] !== undefined && Math.abs((x + turns[j + 1]) / 2 - p) < 1); return k < 0 ? turns : turns.filter((_, j) => j !== k && j !== k + 1); })() })}>
                ✕
              </button>
            </div>
          ))}
          <b style={{ marginTop: 6 }}>{inner ? 'Date of passing the star t₀ (latest candidate)' : 'Date of opposition t₀ (latest)'}</b>
          <SendToSheet k="tOpp" value={picks[picks.length - 1]} tut="track-send-t0" />
          {S && (
            <>
              <b style={{ marginTop: 6 }}>Synodic period S = {fmt(S / DAY, 2)} days</b>
              <Formula>{inner ? '1/P₂ = 1/P₁ + 1/S' : '1/P₂ = 1/P₁ − 1/S'}</Formula>
              <SendToSheet k="S2" value={S} tut="track-send-S" />
            </>
          )}
        </div>
      )}
      <OutingPlanner />
      {!inner && picks.length > 0 && <ForecastOffer what="an opposition date" />}
      {!inner && <><RetroInvestigation />{forecastsOn(s) && <><ForecastLog kind="retro" /><RetroPrediction pts={pts} /></>}</>}
    </div>
  );
}

/** "Bracket it": near-circular orbits can place opposition near the middle of the loop. */
function RetroPrediction({ pts }: { pts: { x: number; y: number }[] }) {
  const s = useGame();
  const t = useGameTime(1);
  const pending = pendingOf(s, 'retro');
  const last = lastOf(s, 'retro');
  if (s.tutorial.active || pts.length < 5) return null;
  const n = pts.length;
  // Going backwards now: the last few nightly logs decrease.
  const backwards = pts[n - 1].y < pts[Math.max(0, n - 4)].y;
  const recent = last && t - last.made < 150 * DAY;
  if (!pending && (!backwards || recent)) return null;
  // When did it turn back? The last maximum of the track.
  let iMax = n - 1;
  while (iMax > 0 && pts[iMax - 1].y >= pts[iMax].y) iMax--;
  const start = pts[iMax].x;
  const opp = [...s.oppPicks].map((p) => p / DAY).filter((p) => p > start).pop();
  const own = opp !== undefined ? { value: opp + (opp - start) } : null;
  return (
    <PredictCard
      kind="retro"
      question={
        <>
          The blue planet is moving <b>backwards</b> (retrograde). On which day will it stop and move forwards again?
        </>
      }
      helper={`Bracket it: it can't be before opposition. A near-circular symmetry model gives a rough forecast, not an exact rule. It turned back around day ${start.toFixed(0)}; ${opp !== undefined ? `you marked opposition on day ${opp.toFixed(0)}, so mirror the gap.` : 'find the middle of the loop (opposition) and mirror the gap.'}`}
      pts={pts.slice(Math.max(0, iMax - 30))}
      axis="x"
      xMax={t / DAY + 120}
      xLabel="elapsed days"
      yLabel="longitude (°)"
      ownFit={hasChallenge(s, 'handFit') ? null : own}
      sigma0={5}
      sigmaMax={40}
      pending={pending}
      onCommit={(value, sigma) => {
        const st = nextStationary(currentWorld().system, clock.t);
        if (st === null) return;
        makePrediction({ kind: 'retro', made: clock.t, due: st + DAY, value, sigma });
      }}
    />
  );
}


function MoonPanel() {
  return <MoonAnalysisPanel renderPrediction={(pts, fit) => <MoonPrediction pts={pts} fit={fit} />} />;
}

/** "Use a ratio": peak to peak is one moon period. */
function MoonPrediction({ pts, fit }: { pts: { x: number; y: number }[]; fit: { model: (x: number) => number; period: number } | null }) {
  const s = useGame();
  const t = useGameTime(1);
  const pending = pendingOf(s, 'moon');
  if (s.tutorial.active || pts.length < 8) return null;
  const nowDay = t / DAY;
  const recent = pts.filter((p) => p.x > nowDay - 20);
  if (recent.length < 8 && !pending) return null;
  // The player's own fit gives the next peak after now.
  let own: { value: number } | null = null;
  if (fit) {
    let best = -Infinity;
    for (let x = nowDay; x < nowDay + fit.period * 1.05; x += fit.period / 400) {
      const y = fit.model(x);
      if (y > best) {
        best = y;
        own = { value: x };
      }
    }
  }
  const span = fit ? Math.max(4, fit.period * 1.6) : 12;
  return (
    <PredictCard
      kind="moon"
      question="When will the moon next be at its farthest point east of the planet (the top of the swing)?"
      helper="Use a ratio: from one top of the swing to the next is one full moon period. Measure it peak to peak on your chart, then add it to the latest peak."
      pts={recent}
      axis="x"
      xMax={nowDay + span}
      xLabel="elapsed days"
      yLabel="moon offset (″)"
      ownFit={own}
      sigma0={0.5}
      sigmaMax={5}
      pending={pending}
      onCommit={(value, sigma) => {
        const e = nextMoonEast(currentWorld().system, clock.t);
        if (e === null) return;
        makePrediction({ kind: 'moon', made: clock.t, due: e + 0.05 * DAY, value, sigma });
      }}
    />
  );
}

/**
 * Chapter 5: time transits of the inner planet. The solar camera logs the
 * planet's offset from the star's centre every hour while the star is up; the
 * offset changes steadily, so a straight-line fit gives the moment it crossed
 * the centre — even if that happened at night.
 */
function TransitPanel({ onPoint, onTracker }: { onPoint: () => void; onTracker: () => void }) {
  const s = useGame();
  const manual=!automaticFitsAllowed(s);
  const [manualMid,setManualMid]=useState<number|null>(null);
  const t = useGameTime(2);
  const { system: sys } = currentWorld();
  const [band, setBand] = useState<[number, number] | null>(null);
  const pts = s.sunLog.map((o) => ({ x: o.at / DAY, y: o.v / ARCSEC }));
  const used = band ? pts.filter((p) => p.x >= band[0] && p.x <= band[1]) : [];
  const oneEvent = used.length >= 3 && used.at(-1)!.x - used[0].x <= 3;
  const fit = oneEvent && !manual ? linearFit(used.map((p) => p.x), used.map((p) => p.y)) : null;
  const cross = fit && fit.slope !== 0 ? -fit.intercept / fit.slope : NaN;
  const mid = Number.isFinite(cross) && cross >= used[0].x - 1 && cross <= used.at(-1)!.x + 1 ? cross : null;
  // Uncertainty of the zero crossing from the line's scatter (simple propagation).
  const midSigma = fit && mid !== null && used.length > 2
    ? (() => {
        const n = used.length;
        const mx = used.reduce((a, p) => a + p.x, 0) / n;
        const sxx = used.reduce((a, p) => a + (p.x - mx) ** 2, 0);
        const resid = Math.sqrt(used.reduce((a, p) => a + (p.y - fit.intercept - fit.slope * p.x) ** 2, 0) / Math.max(1, n - 2));
        return (resid / Math.abs(fit.slope)) * Math.sqrt(1 / n + (mid - mx) ** 2 / sxx);
      })()
    : null;
  const picks = [...s.oppPicks].sort((a, b) => a - b);
  const S = picks.length >= 2 ? (picks[picks.length - 1] - picks[0]) / (picks.length - 1) : null;
  const sv = topocentric(sys, 'star', t, sys.site);
  const tv = topocentric(sys, 'target', t, sys.site);
  const now = angleBetween(tv, sv) < Math.asin(sys.star.radius / Math.hypot(...sv)) && Math.hypot(...tv) < Math.hypot(...sv);
  const mode = useMode();
  return (
    <div className="panel panel-pad stack">
      <b>{sys.features.real ? 'Earth transit timer' : 'Transit timer'}</b>
      <ViewLabel kind="live">{clock.paused ? 'Held solar view' : 'Live solar view'} · hourly camera readings</ViewLabel>
      {sys.features.real && <p className="muted route-comparison-note">In this circular, coplanar model, Earth can cross the Sun at inferior conjunction. Real transits also need Earth and Mars to align in latitude.</p>}
      <div className="muted" style={{ fontSize: 13 }}>
        When the inner planet passes exactly between us and the star, it crosses the star’s face as a small black dot. The solar camera logs where the
        dot is every hour while the star is up.
      </div>
      <button className="btn" onClick={onPoint}>
        Look at the star (solar filter)
      </button>
      <button className={`btn ${s.sunCamOn ? '' : 'primary'}`} onClick={() => s.set({ sunCamOn: !s.sunCamOn })}>
        {s.sunCamOn ? 'Solar camera: ON (hourly)' : 'Turn on the solar camera'}
      </button>
      <ObservingStatus status={opticalStatus(sys, s, t, 'solar-camera')} />
      <details className="measurement-help"><summary>Other ways to time the alignment</summary>
        <p>A transit can happen at night or behind clouds. The planet tracker records elongation during usable sessions. Compare equivalent features on successive cycles, or bracket a star-passing gap with surrounding sightings. The two types of alignment are not two full cycles; check the track's direction. A weather gap alone does not establish an alignment. Keep candidate dates and state an uncertainty that covers your method.</p>
        <button className="btn small" onClick={onTracker}>Open planet tracker</button>
      </details>
      {(mode.coaching || mode.missions === 'goals') && now && opticalStatus(sys, s, t, 'solar-camera').ok && <div className="green" style={{ fontSize: 13 }}>A transit is happening now.</div>}
      {pts.length > 1 && (
        <>
          <Chart
            ariaLabel="Solar-camera transit readings"
            cursor={manual?manualMid:null} onCursor={manual?setManualMid:undefined}
            series={[
              { label:'Recorded solar-camera offsets',meaning:'observations',pts, color: '#ffc46b', kind: 'dots', faded: (p) => !!band && (p.x < band[0] || p.x > band[1]) },
              ...(fit && used.length ? [{ label:'Candidate crossing fit',meaning:'model' as const,pts: [used[0].x, used[used.length - 1].x, mid ?? used[0].x].sort((a, b) => a - b).map((x) => ({ x, y: fit.intercept + fit.slope * x })), color: 'rgba(108,196,255,0.8)', kind: 'line' as const }] : []),
            ]}
            band={band}
            onBand={setBand}
            brushMode="band"
            xLabel="elapsed days"
            yLabel="offset from the star’s centre (″)"
            yFmt={(y) => y.toFixed(0)}
          />
          <div className="faint" style={{ fontSize: 12 }}>Drag across one transit’s logs. The line’s zero crossing is mid-transit.</div>
          {manual?<><p>Fit by hand: click the chart at your estimated zero crossing. No line or midpoint is fitted automatically. Use your surrounding sightings to justify the date and its uncertainty.</p><button className="btn small" disabled={manualMid===null} onClick={()=>{if(manualMid!==null){s.set({oppPicks:[...s.oppPicks,manualMid*DAY]});setManualMid(null);}}}>Log hand-estimated transit{manualMid===null?'':` · day ${fmt(manualMid,3)}`}</button></>:<button className="btn small" onClick={() => { const last = pts.at(-1)!.x; setBand([last - 3, last]); }}>Fit latest transit</button>}
          {band && used.length < 3 && <div className="muted route-comparison-note">A fit needs at least three readings from one transit.</div>}
          {!manual && mode.sanity && used.length >= 3 && mid === null && <div className="amber route-comparison-note">Select readings around one solar crossing for a usable fit.</div>}
        </>
      )}
      {mid !== null && (
        <>
          <dl className="kv">
            <dt>Mid-transit (line crosses zero)</dt>
            <dd className="blue">day {fmt(mid, 3)}</dd>
            <dt>Scatter estimate (selected fit)</dt>
            <dd>{midSigma !== null ? `± ${fmt(midSigma * 24 * 60, 0)} min` : '—'}</dd>
          </dl>
          <button
            className="btn primary small"
            onClick={() => {
              const at = mid * DAY;
              const saved = useGame.getState().oppPicks;
              s.set({ oppPicks: [...saved.filter(p => Math.abs(p - at) > 3 * DAY), at] });
              setBand(null);
              sfx('good');
              setTimeout(checkMissions, 0);
            }}
          >
            Log this transit
          </button>
        </>
      )}
      {picks.length > 0 && (
        <div className="stack">
          <ViewLabel kind="model">Your alignment estimates · derived from recorded sightings</ViewLabel>
          <ObservationStrip label="Kept alignment estimates" entries={picks.map(at=>({at,label:'Player alignment estimate'}))} />
          {picks.map((p, i) => (
            <div key={p} className="row between">
              <span>
                Alignment candidate {i + 1}: <span className="mono">day {fmt(p / DAY, 3)}</span>
              </span>
              <button className="btn small ghost" onClick={() => s.set({ oppPicks: s.oppPicks.filter((x) => x !== p) })}>
                ✕
              </button>
            </div>
          ))}
          <b style={{ marginTop: 6 }}>Alignment date t₀ (latest candidate)</b>
          <SendToSheet k="tOpp" value={picks[picks.length - 1]} />
          {S && (
            <>
              <b style={{ marginTop: 6 }}>Synodic period S = {fmt(S / DAY, 2)} days</b>
              <Formula>1/P₂ = 1/P₁ + 1/S</Formula>
              <SendToSheet k="S2" value={S} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
