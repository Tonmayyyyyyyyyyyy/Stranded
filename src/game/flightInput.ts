export type FlightAction = 'left' | 'right' | 'thrust';

/** Aggregate keyboard and multiple pointers; releasing one source keeps others held. */
export function createFlightInput() {
  const sources: Record<FlightAction, Set<string>> = { left: new Set(), right: new Set(), thrust: new Set() };
  const held = { left: false, right: false, thrust: false };
  let throttleSetting = 0;
  return {
    held,
    get throttleSetting() { return throttleSetting; },
    get throttle() { return held.thrust ? 1 : throttleSetting / 100; },
    setThrottle(percent: number) {
      if (Number.isFinite(percent)) throttleSetting = Math.round(Math.max(0, Math.min(100, percent)));
    },
    cutThrottle() {
      throttleSetting = 0;
      sources.thrust.clear();
      held.thrust = false;
    },
    set(action: FlightAction, source: string, on: boolean) {
      if (on) sources[action].add(source);
      else sources[action].delete(source);
      const next = sources[action].size > 0;
      const changed = held[action] !== next;
      held[action] = next;
      return changed;
    },
    toggle(action: FlightAction) {
      const next = !held[action];
      if (action !== 'thrust') {
        const opposite = action === 'left' ? 'right' : 'left';
        sources[opposite].clear(); held[opposite] = false;
      }
      sources[action].clear();
      if (next) sources[action].add('toggle');
      held[action] = next;
    },
    clear() {
      throttleSetting = 0;
      for (const action of ['left', 'right', 'thrust'] as const) {
        sources[action].clear();
        held[action] = false;
      }
    },
  };
}

export const flightSensitivity = (value?: number) => Number.isFinite(value) ? Math.max(0.5, Math.min(1.5, value!)) : 1;
