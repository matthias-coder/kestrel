// kraftanzeige.js – die Fähigkeitenleiste von Sentry und Void: Wabenfassungen in Gold, zerrissene Schattenfassungen für Void
const SHAPES = {
  gold: 'M50 5 89 27.5 89 72.5 50 95 11 72.5 11 27.500z',
  void: 'M50 3 57 13 68 7 70 19 84 17 81 30 95 35 87 46 98 56 86 62 91 76 77 75 74 90 62 83 52 97 43 85 30 92 28 78 13 79 18 65 3 60 13 49 4 38 18 33 13 19 28 21 31 8 42 14z',
};
const ICONS = {
  ansturm: 'M2 8h6M1 12h8M2 16h6M11 4l11 8-11 8 3-8z',
  doppel: 'M12 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM8 22v-7l-1-4c1-2 9-2 10 0l-1 4v7M4 5a2 2 0 1 0 1.500 3.500M3 20v-5l-1-3 2-1.500M20 5a2 2 0 1 1-1.5 3.500M21 20v-5l1-3-2-1.500',
  speere: 'M12 1v17M9.5 15l2.5 7 2.500-7zM9 5h6M5 4v11M3.2 12.500L5 18l1.800-5.500zM19 4v11M17.2 12.500L19 18l1.800-5.500z',
  supernova: 'M12 1l2.2 6.600L20 4l-3.6 5.800L23 12l-6.6 2.200L20 20l-5.8-3.600L12 23l-2.2-6.600L4 20l3.6-5.800L1 12l6.6-2.200L4 4l5.8 3.600z',
  ranken: 'M12 23c0-8-8-6-8-13 0-4 4-5 5-2M12 23c0-9 8-6 8-14 0-4-4-5-5-2M12 23V9c0-4-1-5-1-8',
  nebel: 'M3 9c2-6 10-6 11-1 1 4-5 5-6 2M21 14c-1 6-10 7-12 2M2 14h6M16 9h6M13 21h7',
  entzug: 'M12 2c4 5 7 8 7 12.500a7 7 0 0 1-14 0C5 10 8 7 12 2zM12 9v9M9 15l3 3 3-3',
  nacht: 'M20 15.500A9 9 0 1 1 9.5 3a7 7 0 0 0 10.5 12.500zM17 3v4M15 5h4M21 9v2',
  gold: 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.200l2.2 2.200M17.6 17.600l2.2 2.200M4.2 19.800l2.2-2.200M17.6 6.400l2.2-2.2',
  void: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM16 5.500a8 8 0 0 0 0 13M3 3l2 2M21 3l-1.5 1.500M3 21l2-2M21 21l-1.5-1.5',
};
const KEYS = ['1', '2', '3'];

const plate = (id, key, big) => `
  <div class="plate${big ? ' big' : ''}" data-slot="${id}">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      ${['gold', 'void'].map(form => `<g class="${form}"><path class="back" d="${SHAPES[form]}"/><path class="track" d="${SHAPES[form]}"/><path class="ring" pathLength="100" d="${SHAPES[form]}"/></g>`).join('')}
      <path class="icon" transform="translate(50 50) scale(${big ? 2 : 1.9}) translate(-12 -12)"/>
    </svg>
    <b></b><kbd>${key}</kbd><span></span>
  </div>`;

export class Kraftanzeige {
  constructor(root, hud) {
    Object.assign(this, { root, hud, form: null, was: {} });
    root.innerHTML = `${plate('turn', 'Tab', false)}${KEYS.map((key, i) => plate(i, key, false)).join('')}${plate('ult', 'X', true)}<p></p><ul>${'<li></li>'.repeat(4)}</ul>`;
    this.plates = Object.fromEntries([...root.querySelectorAll('.plate')].map(node => [node.dataset.slot, {
      node, icon: node.querySelector('.icon'), rings: node.querySelectorAll('.ring'), time: node.querySelector('b'), name: node.querySelector('span'),
    }]));
    this.title = root.querySelector('p');
    this.pips = [...root.querySelectorAll('li')];
  }

  // status() aus goldkraft.js, null blendet aus
  draw(status) {
    this.root.hidden = !status;
    this.hud.classList.toggle('mighty', !!status);
    if (!status) { this.form = null; return; }
    if (this.form !== status.form) this.dress(status);
    status.powers.forEach((power, i) => this.fill(i, power));
    this.fill('ult', status.ult);
    this.fill('turn', { ...status.turn, active: false });
    // Punkte über dem Wechsel: so weit ist die ruhende Form schon wieder
    status.other.forEach((power, i) => this.pips[i].style.setProperty('--full', power.share));
  }

  dress({ form, name, powers, ult }) {
    this.form = form;
    this.was = {};
    this.root.className = form;
    this.title.textContent = name;
    const label = (slot, id, text) => {
      this.plates[slot].icon.setAttribute('d', ICONS[id]);
      this.plates[slot].name.textContent = text;
    };
    powers.forEach((power, i) => label(i, power.id, power.name));
    label('ult', ult.id, ult.name);
    const other = form === 'gold' ? 'void' : 'gold';
    label('turn', other, other === 'void' ? 'Void' : 'Sentry');
  }

  fill(slot, { left, share, active }) {
    const { node, rings, time } = this.plates[slot];
    const ready = left <= 0;
    for (const ring of rings) ring.style.strokeDashoffset = 100 - share * 100;
    const text = ready ? '' : left >= 10 ? String(Math.ceil(left)) : left.toFixed(1);
    if (time.textContent !== text) time.textContent = text;
    node.classList.toggle('ready', ready);
    node.classList.toggle('active', !!active);
    // Kurzer Lichtblitz, sobald etwas wieder bereit ist
    if (ready && this.was[slot] === false) { node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop'); }
    this.was[slot] = ready;
  }
}
