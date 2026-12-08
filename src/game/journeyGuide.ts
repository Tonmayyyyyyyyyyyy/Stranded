import type { GameState } from './store';
import { shouldIntroduceCrew } from './crewProfiles';

/** First journey only: after the crew introductions, ECHO sends the player to the
 * Sheet once, before any measurement, so they know what the constellation is for. */
export function sheetStepActive(s: GameState) {
  return s.journeyDiscovery && !s.journeySheetSeen && s.readings.length === 0 &&
    !s.narrative.active && !shouldIntroduceCrew(s);
}
