/** The arrows between the steps of a stage. They are drawn over the real boxes, whose text changes all the time. */

const SVG = 'http://www.w3.org/2000/svg';
const POINT = 7;

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>): SVGElementTagNameMap[K] {
  const made = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

const isCalm = matchMedia('(prefers-reduced-motion: reduce)');

function drawWires(flow: HTMLElement): void {
  flow.querySelector('.wires')?.remove();
  const around = flow.getBoundingClientRect();
  if (!around.width) return;
  // In the pixels of the screen, so that it fits at any zoom.
  const wires = shape('svg', { class: 'wires', viewBox: `0 0 ${around.width} ${around.height}`, 'aria-hidden': 'true' });
  const phases = [...flow.querySelectorAll('.phase')].map((phase) => [...phase.children].map((task) => {
    const { left, right, top, height } = task.getBoundingClientRect();
    const state = ['done', 'active', 'held'].find((name) => task.classList.contains(`is-${name}`)) ?? 'left';
    return { left: left - around.left, right: right - around.left, middle: top - around.top + height / 2, state };
  }));
  phases.slice(1).forEach((targets, index) => {
    for (const to of targets) {
      for (const from of phases[index]!) {
        const [start, end] = [from.right, to.left - POINT];
        const half = (start + end) / 2;
        const path = `M${start} ${from.middle}C${half} ${from.middle} ${half} ${to.middle} ${end} ${to.middle}`;
        // The answers of those who finished are ready, although the next step waits for everybody.
        const state = to.state === 'left' && from.state === 'done' ? 'ready' : to.state;
        wires.append(shape('path', { class: `wire is-${state}`, d: path }));
        if (to.state !== 'active' || isCalm.matches) continue;
        for (const begin of ['0s', '-1.2s']) {
          const ball = shape('circle', { class: 'ball', r: '4.5' });
          ball.append(shape('animateMotion', { path, dur: '2.4s', begin, repeatCount: 'indefinite', calcMode: 'spline', keyTimes: '0;1', keySplines: '0.4 0 0.6 1' }));
          wires.append(ball);
        }
      }
      wires.append(shape('path', { class: `point is-${to.state}`, d: `M${to.left - POINT - 1} ${to.middle - POINT + 1}L${to.left} ${to.middle}L${to.left - POINT - 1} ${to.middle + POINT - 1}Z` }));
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
