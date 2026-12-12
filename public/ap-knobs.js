import {modeSelectors} from './ap-modes.mjs';

export function initModeKnobs(svg, altimeters) {
  // Keep native buttons in HTML. The main SVG may be letterboxed or change
  // viewBox when engine instruments are toggled.
  const main = svg.parentElement;
  const panel = document.createElement('div');
  panel.id = 'ap-modes';
  main.append(panel);
  function place() {
    if (panel.hidden) return;
    const matrix = svg.getScreenCTM();
    if (!matrix || !matrix.a) return;
    const bounds = main.getBoundingClientRect();
    const origin = new DOMPoint(653,112).matrixTransform(matrix);
    panel.style.left = (origin.x - bounds.left) + 'px';
    panel.style.top = (origin.y - bounds.top) + 'px';
    panel.style.transform = 'scale(' + matrix.a + ')';
  }
  new ResizeObserver(place).observe(svg);
  new MutationObserver(place).observe(svg,{attributes:true,attributeFilter:['viewBox']});
  const rack = document.createElement('div');
  rack.className = 'ap-rack';
  panel.append(rack);
  let snapshot = null, pending = null, timer;
  const plates = [];

  function draw() {
    for (const {selector, buttons, steps, output, pointer, note} of plates) {
      const current = snapshot?.values[selector.id];
      const index = selector.detents.findIndex(([value]) => value === current);
      output.textContent = index < 0 ? '—' : selector.detents[index][1];
      pointer.style.visibility = index < 0 ? 'hidden' : 'visible';
      pointer.style.transform = 'rotate(' + (-75 + index * 37.5) + 'deg)';
      buttons.forEach((button, i) => {
        const value = selector.detents[i][0];
        button.setAttribute('aria-pressed', String(index === i));
        button.disabled = Boolean(pending) || !snapshot?.available[selector.id]?.includes(value);
      });
      for (const [direction, button] of steps) {
        const adjacent = index < 0 ? null : selector.detents[index + direction];
        button.disabled = Boolean(pending) || !adjacent || !snapshot?.available[selector.id]?.includes(adjacent[0]);
      }
      if (pending?.id === selector.id) note.textContent = 'Selecting…';
    }
  }

  async function select(selector, value, note) {
    if (!snapshot || pending || !snapshot.available[selector.id]?.includes(value)) return;
    const expected = snapshot.values[selector.id];
    if (expected === value) return;
    const request = {session:snapshot.session, id:selector.id, expected, value};
    pending = request;
    draw();
    try {
      const response = await fetch('/ap/set', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(request),
        signal:AbortSignal.timeout(4500)
      });
      if (!response.ok) throw Error(await response.text() || 'Request rejected');
      if (pending === request) {
        timer = setTimeout(() => {
          pending = null;
          note.textContent = 'Check cockpit';
          draw();
        }, 2500);
      }
    } catch (error) {
      if (pending !== request) return;
      pending = null;
      note.textContent = 'Check cockpit';
      note.title = error.message;
      draw();
    }
  }

  for (const selector of modeSelectors) {
    const plate = document.createElement('section');
    plate.className = 'ap-plate';
    plate.setAttribute('aria-label',selector.label + ' selector');
    // Fixed artwork. Mode names and button targets come from the same catalogue as the bridge.
    plate.innerHTML = '<div class="ap-face"><i aria-hidden="true"></i></div>' +
      '<div class="ap-heading"><span></span><strong></strong><small role="status"></small></div>' +
      '<div class="ap-detents"></div>';
    const pointer = plate.querySelector('i'), output = plate.querySelector('strong');
    const note = plate.querySelector('small'), buttons = [];
    plate.querySelector('span').textContent = selector.label;
    for (const [value,label] of selector.detents) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', selector.label + ' ' + label);
      button.addEventListener('click', () => select(selector,value,note));
      plate.lastElementChild.append(button);
      buttons.push(button);
    }
    const steps = [-1,1].map(direction => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ap-step';
      button.title = selector.label + (direction < 0 ? ' previous detent' : ' next detent');
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', () => {
        const index = selector.detents.findIndex(([v]) => v === snapshot?.values[selector.id]);
        const next = index < 0 ? null : selector.detents[index + direction];
        if (next) select(selector, next[0], note);
      });
      plate.querySelector('.ap-face').append(button);
      return [direction, button];
    });
    plates.push({selector, buttons, steps, output, pointer, note});
    rack.append(plate);
  }

  function update(next) {
    if (next?.session !== snapshot?.session) {
      clearTimeout(timer);
      pending = null;
      for (const {note} of plates) {note.textContent = '';note.title = '';}
    } else if (pending && next?.values[pending.id] === pending.value) {
      clearTimeout(timer);
      pending = null;
    }
    if (!pending) {
      for (const {note} of plates) if (note.textContent === 'Selecting…') note.textContent = '';
    }
    snapshot = next;
    const wasHidden = panel.hidden;
    panel.hidden = !next;
    if (next && wasHidden) place();
    altimeters.setAttribute('transform',next ? 'translate(0 90)' : 'translate(0 0)');
    draw();
  }
  update(null);
  return update;
}
