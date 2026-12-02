import { useEffect, useRef, type RefObject } from 'react';

const dialogs: HTMLElement[] = [];
const subscribers = new Set<() => void>();
export const activeDialog = () => dialogs.at(-1) ?? null;
export const subscribeDialogs = (fn: () => void) => { subscribers.add(fn); return () => { subscribers.delete(fn); }; };
const focusable = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(
  'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
)).filter(e => !e.matches(':disabled,[aria-hidden="true"]') && e.getClientRects().length && !e.closest('[inert]'));
const originals = new Map<HTMLElement, boolean>();
function refresh() {
  for (const [el, was] of originals) el.inert = was;
  originals.clear();
  const active = dialogs.at(-1);
  if (!active) { subscribers.forEach(fn=>fn()); return; }
  for (const node of Array.from(document.body.children)) {
    if (!(node instanceof HTMLElement) || node.contains(active) || node.matches('script,style,[data-live-feedback]')) continue;
    originals.set(node, node.inert);
    node.inert = true;
  }
  dialogs.forEach((el, i) => { const layer = el.parentElement === document.body ? el : el.parentElement; if (layer) layer.style.zIndex = String(110 + i * 2); });
  subscribers.forEach(fn=>fn());
}
export const dialogOpen = () => dialogs.length > 0;

/** One topmost dialog owns Escape, focus and the background, including nested dialogs. */
export function useDialogFocus(ref: RefObject<HTMLElement | null>, onClose?: () => void) {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => manageDialog(ref.current!, () => close.current?.()), [ref]);
}
export function manageDialog(el: HTMLElement, onClose?: () => void) {
    let closed = false;
    const previous = document.activeElement as HTMLElement | null;
    dialogs.push(el); refresh();
    const explicitLabel = el.hasAttribute('aria-label');
    const label = () => {
      if (explicitLabel) return;
      const heading = el.querySelector<HTMLElement>('h1,h2,h3');
      if (heading) {
        heading.id ||= `dialog-title-${++titleSerial}`;
        el.removeAttribute('aria-label');
        el.setAttribute('aria-labelledby', heading.id);
      } else {
        el.removeAttribute('aria-labelledby');
        el.setAttribute('aria-label', 'Expedition dialog');
      }
    };
    const initialFocus = () => (el.querySelector<HTMLElement>('[autofocus]') ?? focusable(el).find(e => !e.matches('.modal-x,.dialog-access')) ?? el).focus({ preventScroll: true });
    label(); initialFocus();
    // A library can become an adventure inside the same dialog. Keep its name
    // and focus valid when the previous heading or focused control is removed.
    const observer = new MutationObserver(() => {
      label();
      if (dialogs.at(-1) === el && !el.contains(document.activeElement)) initialFocus();
    });
    observer.observe(el, { childList: true, subtree: true });
    const key = (e: KeyboardEvent) => {
      if (dialogs.at(-1) !== el) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onClose?.(); }
      if (e.key === 'Tab') {
        const all = focusable(el), first = all[0], last = all.at(-1);
        if (!first) { e.preventDefault(); el.focus(); }
        else if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
      }
    };
    const contain = (e: FocusEvent) => { if (dialogs.at(-1) === el && !el.contains(e.target as Node)) (focusable(el)[0] ?? el).focus(); };
    window.addEventListener('keydown', key, true);
    document.addEventListener('focusin', contain);
    return () => {
      if (closed) return; closed = true;
      observer.disconnect();
      window.removeEventListener('keydown', key, true); document.removeEventListener('focusin', contain);
      dialogs.splice(dialogs.indexOf(el), 1); refresh();
      const top = dialogs.at(-1);
      if (previous?.isConnected && !previous.closest('[inert]') && (!top || top.contains(previous))) previous.focus({ preventScroll: true });
      else if (top) (focusable(top)[0] ?? top).focus({ preventScroll: true });
    };
}
let titleSerial = 0;
