/** Window event that opens the guided placement wizard (desktop host and mobile tab bar). */
export const OPEN_ADD_POSITION_WIZARD = 'open-add-position-wizard';

export function openAddPositionWizard(): void {
  window.dispatchEvent(new Event(OPEN_ADD_POSITION_WIZARD));
}
