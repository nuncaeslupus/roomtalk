/** The width of the side, which the user can drag. */
import { byId } from './dom.ts';

const KEY = 'sideWidth';
const MIN = 240;
const MAX = 560;
const STEP = 24;

export function setUpSide(): void {
  const edge = byId('side-edge');
  let width = Number(localStorage.getItem(KEY)) || 304;
  const use = (wanted: number): void => {
    width = Math.round(Math.min(Math.max(wanted, MIN), MAX, Math.max(MIN, innerWidth / 2)));
    document.body.style.setProperty('--side-width', `${width}px`);
    edge.setAttribute('aria-valuenow', String(width));
    localStorage.setItem(KEY, String(width));
  };
  edge.setAttribute('aria-valuemin', String(MIN));
  edge.setAttribute('aria-valuemax', String(MAX));
  use(width);
  edge.addEventListener('pointerdown', (event) => {
    edge.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  edge.addEventListener('pointermove', (event) => {
    if (edge.hasPointerCapture(event.pointerId)) use(event.clientX);
  });
  edge.addEventListener('dblclick', () => use(304));
  edge.addEventListener('keydown', ({ key }) => {
    if (key === 'ArrowLeft' || key === 'ArrowRight') use(width + (key === 'ArrowLeft' ? -STEP : STEP));
  });
}
