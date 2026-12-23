// board.js – Einsatzzentrale: Einsätze ansehen, annehmen und ablehnen
const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
export const questIcon = path => {
  const box = element('span', { className: 'quest-icon' });
  box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>`;
  return box;
};
const LEVELS = ['', 'leicht', 'mittel', 'schwer'];
export const metres = d => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);

export class Board {
  // drawSpot(canvas, offer) zeichnet den Kartenausschnitt, distance(offer) liefert Meter
  constructor(root, missions, { drawSpot, distance, onAccept, onClose }) {
    Object.assign(this, { root, missions, drawSpot, distance, onAccept, onClose, open: false, index: 0 });
  }

  show() {
    this.open = true;
    this.root.hidden = false;
    this.index = 0;
    this.render('go');
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.onClose();
  }

  move(step) {
    const { length } = this.entries;
    if (!length) return;
    this.index = (this.index + step + length) % length;
    this.render('go');
  }

  // Laufender Einsatz steht immer oben
  get entries() {
    const { active, offers } = this.missions;
    return active ? [active.offer, ...offers] : offers;
  }

  render(focus) {
    const { missions, entries } = this;
    this.index = Math.max(0, Math.min(this.index, entries.length - 1));
    const chosen = entries[this.index];
    const scroll = this.root.querySelector('.offers')?.scrollTop ?? 0;
    const list = element('div', { className: 'offers', role: 'group' }, ...entries.map((offer, i) => {
      const running = missions.active?.offer === offer;
      const card = element('button', { type: 'button', onclick: () => { this.index = i; this.render('card'); }, ondblclick: () => { if (!running) this.onAccept(offer); } },
        questIcon(offer.icon),
        element('b', { textContent: offer.plan.title }),
        element('span', { textContent: running ? 'Läuft gerade' : `${offer.place}, ${metres(this.distance(offer))}` }));
      card.style.setProperty('--c', offer.color);
      card.setAttribute('aria-pressed', i === this.index);
      return card;
    }));
    list.setAttribute('aria-label', 'Einsätze');

    const head = element('header', {},
      element('h2', { textContent: 'Einsatzzentrale' }),
      element('p', { textContent: missions.done ? `${missions.done} ${missions.done === 1 ? 'Einsatz' : 'Einsätze'} geschafft` : 'Die Stadt braucht dich. Such dir einen Einsatz aus.' }));
    const close = element('button', { type: 'button', className: 'quiet', textContent: 'Schließen', onclick: () => this.close() });
    head.append(close);

    this.root.replaceChildren(head, list, chosen ? this.sheet(chosen) : this.quiet());
    list.scrollTop = scroll;
    const pressed = list.querySelector('[aria-pressed=true]');
    pressed?.scrollIntoView({ block: 'nearest' });
    const canvas = this.root.querySelector('canvas');
    if (canvas) this.drawSpot(canvas, chosen);
    (focus === 'card' ? pressed : this.root.querySelector('.go') ?? close)?.focus({ preventScroll: true });
  }

  sheet(offer) {
    const { missions } = this;
    const running = missions.active?.offer === offer;
    const facts = [['Entfernung', metres(this.distance(offer))], ['Schwierigkeit', LEVELS[offer.level]]];
    if (offer.plan.limit) facts.push(['Zeit ab Abholung', `${offer.plan.limit} s`]);
    if (offer.armed) facts.push(['Ausrüstung', 'Anzug mit Pulsen']);
    const buttons = running
      ? [element('button', { type: 'button', className: 'go', textContent: 'Weitermachen', onclick: () => this.close() }),
        element('button', { type: 'button', className: 'quiet', textContent: 'Abbrechen', onclick: () => { missions.cancel(); this.render('go'); } })]
      : [element('button', { type: 'button', className: 'go', textContent: missions.active ? 'Stattdessen annehmen' : 'Annehmen', onclick: () => this.onAccept(offer) }),
        element('button', { type: 'button', className: 'quiet', textContent: 'Ablehnen', onclick: () => { missions.decline(offer); this.render('go'); } })];
    const sheet = element('article', {},
      element('div', { className: 'spot' }, element('canvas'), element('span', { textContent: running ? 'Laufender Einsatz' : offer.place })),
      element('div', { className: 'story' },
        element('div', { className: 'title' }, questIcon(offer.icon), element('h3', { textContent: offer.plan.title }), element('span', { textContent: offer.name })),
        element('p', { textContent: offer.plan.text }),
        element('ol', {}, ...offer.steps.map(textContent => element('li', { textContent }))),
        element('dl', {}, ...facts.map(([k, v]) => element('div', {}, element('dt', { textContent: k }), element('dd', { textContent: v })))),
        element('div', { className: 'actions' }, ...buttons)));
    sheet.style.setProperty('--c', offer.color);
    return sheet;
  }

  quiet() {
    return element('article', {}, element('div', { className: 'story' },
      element('h3', { textContent: 'Gerade ist alles ruhig' }),
      element('p', { textContent: 'Du hast alle Einsätze abgelehnt. Neue kommen von selbst, oder du suchst gleich welche.' }),
      element('div', { className: 'actions' }, element('button', { type: 'button', className: 'go', textContent: 'Neue Einsätze suchen', onclick: () => { this.missions.refill(); this.render('go'); } }))));
  }
}
