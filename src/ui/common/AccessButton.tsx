/** Available in layouts and dialogs without covering live instrument controls. */
export function AccessButton() {
  return <button className="btn small dialog-access" title="Accessibility, audio & offline play (F2)" onClick={() => window.dispatchEvent(new Event('stranded-access'))}>Access</button>;
}
