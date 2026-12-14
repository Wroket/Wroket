/** Cross-component refresh when a timer starts/stops (banner, list badges, modal). */
export const ACTIVE_TIMER_EVENT = "wroket:active-timer-changed";

export function broadcastActiveTimerChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ACTIVE_TIMER_EVENT));
}
