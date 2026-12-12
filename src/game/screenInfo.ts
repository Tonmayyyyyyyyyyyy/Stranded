import type { CrewId } from './narrativeState';
import type { GameState, Screen } from './store';
import { activeMission } from './missions';
import { modeOf } from './modes';
import { sheetStepActive } from './journeyGuide';
import { isCadetExpedition } from './cadetGuidance';

/** Who looks after each place, and what it is for, in plain words. */
export const SCREEN_INFO: Record<Screen, { lead: CrewId | 'echo'; title: string; features: string[] }> = {
  hub: { lead: 'vale', title: 'Camp', features: [
    'Your base. Each station here is a tool for measuring this world.',
    'Tap a label to go to that station. Drag to look around.',
    'The round buttons show station labels, the list of stations and the crew cabin.',
  ] },
  pendulum: { lead: 'tomas', title: 'Pendulum rig', features: [
    'Measures gravity (g) by timing a swinging weight.',
    'Read the length on the ruler, time several swings, then keep your reading.',
    'Timing more swings in one go makes your error smaller.',
  ] },
  observatory: { lead: 'june', title: 'Observatory', features: [
    'Look at the sky by eye (Wide sky) or through the Telescope.',
    'Find and confirm the blue planet first. Then track it, time the year, or measure its size with the micrometer.',
    'Ecliptic shows the path the star takes across the sky.',
  ] },
  sheet: { lead: 'echo', title: 'Sheet', features: [
    'Every number the flight home needs, drawn as a constellation.',
    'You measure some stars with the camp instruments. The Sheet works out the rest.',
    'When every star joined to LAUNCH is lit, you can plan the flight.',
  ] },
  launch: { lead: 'vale', title: 'Launch planner', features: [
    'Plans the flight home from the numbers on your Sheet.',
    'It needs every launch value first. The Sheet shows which ones are missing.',
  ] },
  crew: { lead: 'ada', title: 'Crew cabin', features: [
    'Your four crewmates, what each one is good at, and the watches they can take.',
    'The evidence bench keeps what you have found. Recorded introductions and crew adventures are here too.',
  ] },
  codex: { lead: 'echo', title: 'Archive', features: [
    'Your records: photos, named skies, field notes, crew logs and methods.',
    'Search here when you want to look something up again.',
  ] },
  rover: { lead: 'june', title: 'Rover', features: [
    'Send the rover away from camp, then photograph the blue planet from both places at the same moment.',
    'Its shift against the background stars gives its distance (parallax).',
  ] },
  drive: { lead: 'june', title: 'Rover drive', features: [
    'Drive the rover yourself. Watch its power, grip and route.',
  ] },
  hill: { lead: 'june', title: 'The hill', features: [
    'From the hilltop, measure how far the horizon dips below level.',
    'That dip, with your height, gives the size of this world.',
  ] },
  map: { lead: 'june', title: 'Surface map', features: [
    'The land around camp. Choose sites, plan drives and see what you have surveyed.',
  ] },
  gnomon: { lead: 'june', title: 'Shadow stick', features: [
    'Measure the noon shadow of a stick.',
    'Noon shadows from two sites far apart give the size of this world.',
  ] },
  resources: { lead: 'tomas', title: 'Camp resources', features: [
    'Power, water and supplies for camp.',
    'Aim the solar array, run the processing plant and keep the battery charged.',
  ] },
  workshop: { lead: 'tomas', title: 'Workshop', features: [
    'Oxygen, food and power for the crew. Fix problems before they run out.',
  ] },
  probe: { lead: 'tomas', title: 'Probe bay', features: [
    'Launch a probe and follow it past the planet to learn about it.',
  ] },
};

export interface NextStep { text: string; screen?: Screen }

/** The next thing to do, in the player's current mode, or null when guidance is off. */
export function nextStep(s: GameState): NextStep | null {
  if (s.settings.freeRoam && !s.settings.freeRoamGuidance) return null;
  if (sheetStepActive(s)) return { text: 'Open the Sheet to see what the flight home needs.', screen: 'sheet' };
  if (s.journeyDiscovery && !s.readings.length) return { text: 'Measure gravity at the pendulum rig.', screen: 'pendulum' };
  // A leak outranks any measurement: every day it runs costs half a day of air.
  if (s.settings.survival && s.survival.leak) return { text: 'Seal the oxygen leak in the Workshop.', screen: 'workshop' };
  if (modeOf(s.settings.difficulty).missions === 'off') return null;
  const m = activeMission(s);
  if (!m) return { text: 'Your model is ready. Choose your departure in the launch planner.', screen: 'launch' };
  return { text: m.short, screen: m.screen };
}

/** A player who left the first-journey guide early can bring it back. */
export function canRestoreGuide(s: GameState) {
  return !s.journeyDiscovery && s.chapter === 1 && !s.readings.length && !s.settings.freeRoam &&
    s.settings.campaignRun !== false && modeOf(s.settings.difficulty).coaching;
}

/** Where the yellow guide glow points, or nothing when the player has turned guidance off. */
export function glowScreen(s: GameState): Screen | undefined {
  if (s.tutorial.active || isCadetExpedition(s) && s.settings.cadetGuidance === false) return undefined;
  return nextStep(s)?.screen;
}
