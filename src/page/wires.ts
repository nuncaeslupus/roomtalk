/** The arrows between the steps of a stage. They are drawn over the real boxes, whose text changes all the time. */

const SVG = 'http://www.w3.org/2000/svg';
const POINT = 7;
/** Between a line and the corner of its box, and between two lines. */
const EDGE = 12;

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>): SVGElementTagNameMap[K] {
  const made = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

const isCalm = matchMedia('(prefers-reduced-motion: reduce)');

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  state: string;
}

/** Where each line leaves or enters a box: in front of the other box if it can, and never two at the same place. */
function doorsOf({ top, bottom }: Box, others: Box[]): number[] {
  const [first, last] = [top + EDGE, bottom - EDGE];
  if (others.length === 1) return [(top + bottom) / 2];
  const doors = others.map((other) => Math.min(last, Math.max(first, (other.top + other.bottom) / 2)));
  const isFree = doors.every((door, index) => index === 0 || door - doors[index - 1]! >= EDGE);
  return isFree ? doors : others.map((_, index) => first + ((last - first) * index) / (others.length - 1));
}

function drawWires(flow: HTMLElement): void {
  flow.querySelector('.wires')?.remove();
  const around = flow.getBoundingClientRect();
  if (!around.width) return;
  // In the pixels of the screen, so that it fits at any zoom.
  const wires = shape('svg', { class: 'wires', viewBox: `0 0 ${around.width} ${around.height}`, 'aria-hidden': 'true' });
  const phases = [...flow.querySelectorAll('.phase')].map((phase) => [...phase.children].map((task): Box => {
    const { left, right, top, bottom } = task.getBoundingClientRect();
    const state = ['done', 'active', 'held'].find((name) => task.classList.contains(`is-${name}`)) ?? 'left';
    return { left: left - around.left, right: right - around.left, top: top - around.top, bottom: bottom - around.top, state };
  }));
  phases.slice(1).forEach((targets, index) => {
    const sources = phases[index]!;
    for (const [at, to] of targets.entries()) {
      for (const [place, from] of sources.entries()) {
        let start = doorsOf(from, targets)[at]!;
        let end = doorsOf(to, sources)[place]!;
        // A small step looks like a mistake: who has only this line takes it straight.
        if (Math.abs(start - end) <= 2 * EDGE) {
          if (targets.length === 1) start = end;
          else end = start;
        }
        // Those that go furthest turn first when they part, and last when they meet, so that no line crosses another.
        const isParting = targets.length > 1;
        const far = isParting ? Math.min(at, targets.length - 1 - at) : sources.length - 1 - Math.min(place, sources.length - 1 - place);
        const turn = from.right + ((to.left - POINT - from.right) * (far + 1)) / (Math.max(targets.length, sources.length) + 1);
        const path = `M${from.right} ${start}H${turn}V${end}H${to.left - POINT}`;
        // The answers of those who finished are ready, although the next step waits for everybody.
        const state = to.state === 'left' && from.state === 'done' ? 'ready' : to.state;
        wires.append(
          shape('path', { class: `wire is-${state}`, d: path }),
          shape('path', { class: `point is-${state}`, d: `M${to.left - POINT - 1} ${end - POINT + 1}L${to.left} ${end}L${to.left - POINT - 1} ${end + POINT - 1}Z` }),
        );
        if (to.state !== 'active' || isCalm.matches) continue;
        for (const begin of ['0s', '-1.2s']) {
          const ball = shape('circle', { class: 'ball', r: '4.5' });
          ball.append(shape('animateMotion', { path, dur: '2.4s', begin, repeatCount: 'indefinite' }));
          wires.append(ball);
        }
      }
    }
  });
  flow.append(wires);
}

const sizes = new ResizeObserver((entries) => {
  for (const flow of new Set(entries.map(({ target }) => target.closest<HTMLElement>('.flow')))) if (flow) drawWires(flow);
});

let wired: Element[] = [];

/** Draws the arrows of every open stage, now and each time that a box changes its size. */
export function wire(map: HTMLElement): void {
  const boxes = [...map.querySelectorAll('.flow, .flow .task')];
  // With the same boxes, the balls go on where they are.
  if (boxes.length === wired.length && boxes.every((box, index) => box === wired[index])) return;
  wired = boxes;
  sizes.disconnect();
  for (const box of boxes) sizes.observe(box);
}
