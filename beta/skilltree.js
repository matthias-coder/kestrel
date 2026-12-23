// skilltree.js – Der Skilltree: Skills ansehen, freischalten und auf die Tasten legen
import { ABILITIES, BRANCHES, SKILLS } from './skills.js';
import { icon } from './icons.js';

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const STATES = { owned: 'freigeschaltet', open: 'freischaltbar', poor: 'zu wenig Punkte', locked: 'gesperrt', soon: 'kommt bald' };
const points = count => `${count} ${count === 1 ? 'Punkt' : 'Punkte'}`;

// Platz jeder Stufe im Ast: Spalte 0 bis 2, Reihe 0 bis 4
const SPOTS = { 1: [1, 0], 2: [0, 1], 3: [1.5, 1], 7: [0, 2], 4: [1, 2], 5: [2, 2], 6: [2, 3], ult: [1, 4] };
const [COLUMNS, ROWS] = [3, 5];
const ORDER = Object.keys(BRANCHES);
const placeOf = skill => {
  const [x, y] = SPOTS[skill.step];
  return { x: x + ORDER.indexOf(skill.branch) * COLUMNS, y };
};

export class SkillTree {
  // suit() liefert { name, slots } des getragenen Anzugs
  constructor(root, { progress, suit, onBuy, onAssign, onReset, onClose }) {
    Object.assign(this, { root, progress, suit, onBuy, onAssign, onReset, onClose, open: false, chosen: SKILLS[0] });
  }

  show() {
    this.open = true;
    this.root.hidden = false;
    this.render();
    this.focus(`[data-id="${this.chosen.id}"]`);
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.onClose();
  }

  focus(selector) { this.root.querySelector(selector)?.focus({ preventScroll: selector.includes('slot') }); }

  choose(skill) {
    this.chosen = skill;
    this.render();
    this.focus(`[data-id="${skill.id}"]`);
  }

  // Vom markierten Knoten zum nächsten in dieser Richtung
  move(dx, dy) {
    const focused = document.activeElement?.dataset.id;
    const from = placeOf(SKILLS.find(skill => skill.id === focused) ?? this.chosen);
    let best = null;
    let least = Infinity;
    for (const skill of SKILLS) {
      const { x, y } = placeOf(skill);
      const along = (x - from.x) * dx + (y - from.y) * dy;
      const aside = Math.abs((x - from.x) * dy) + Math.abs((y - from.y) * dx);
      if (along <= 0 || (dx && aside > 1)) continue;
      const cost = along + aside * 1.5;
      if (cost < least) { least = cost; best = skill; }
    }
    if (best) this.choose(best);
  }

  render() {
    const { progress } = this;
    const head = element('header', {},
      element('h2', { textContent: 'Skilltree' }),
      element('p', { textContent: progress.points ? `${points(progress.points)} zu verteilen` : 'Punkte gibt es für jeden Aufstieg' }),
      element('button', { type: 'button', className: 'quiet', textContent: 'Schließen', onclick: () => this.close() }));
    const tree = element('div', { className: 'tree' }, ...ORDER.map(branch => this.branch(branch)));
    const scroll = this.root.scrollTop;
    this.root.replaceChildren(head, tree, this.sheet(), this.foot());
    this.root.scrollTop = scroll;
  }

  branch(branch) {
    const list = SKILLS.filter(skill => skill.branch === branch);
    const lines = list.filter(skill => skill.needs).map(skill => {
      const [x, y] = SPOTS[skill.step];
      const parent = list.find(other => other.id === skill.needs);
      const [a, b] = SPOTS[parent.step];
      const lit = this.progress.has(parent.id) && this.progress.has(skill.id);
      return `<path class="${lit ? 'lit' : ''}" d="M${a + 0.5} ${b + 0.3}V${y - 0.08}H${x + 0.5}V${y + 0.3}"/>`;
    });
    const field = element('div', { className: 'field' });
    field.innerHTML = `<svg viewBox="0 0 ${COLUMNS} ${ROWS}" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>`;
    field.append(...list.map(skill => this.node(skill)));
    const section = element('section', { className: 'branch' }, element('h3', { textContent: BRANCHES[branch] }), field);
    section.dataset.branch = branch;
    return section;
  }

  node(skill) {
    const state = this.progress.state(skill.id);
    const [x, y] = SPOTS[skill.step];
    const button = element('button', {
      type: 'button',
      className: `node ${state}${skill.step === 'ult' ? ' ult' : ''}`,
      onclick: () => this.choose(skill),
      onkeydown: event => { // Eingabetaste führt weiter zum Kaufen oder Belegen
        if (event.key !== 'Enter') return;
        event.preventDefault();
        this.choose(skill); // mit Tab erreichte Knoten sind noch nicht gewählt
        this.focus('.skill .go:enabled, .skill [data-slot]');
      },
    }, icon(skill.id), element('span', { textContent: skill.name }));
    button.dataset.id = skill.id;
    button.setAttribute('aria-label', `${skill.name}, ${STATES[state]}`);
    button.setAttribute('aria-pressed', skill === this.chosen);
    button.style.left = `${(x + 0.5) / COLUMNS * 100}%`;
    button.style.top = `${y / ROWS * 100}%`;
    return button;
  }

  sheet() {
    const { chosen: skill, progress } = this;
    const state = progress.state(skill.id);
    const data = ABILITIES[skill.ability];
    const sheet = element('article', { className: 'skill' }, icon(skill.id), element('h3', { textContent: skill.name }), element('p', { textContent: skill.note }));
    sheet.dataset.branch = skill.branch;
    if (data) sheet.append(element('p', { className: 'facts', textContent: `Energie ${data.cost}, Pause ${data.cooldown} s` }));
    if (state === 'owned') sheet.append(data ? this.keys(skill.ability) : element('p', { className: 'facts', textContent: 'Aktiv, wirkt ohne Taste' }));
    else {
      const text = {
        open: `Freischalten für ${points(skill.cost)}`,
        poor: `Dir ${skill.cost - progress.points === 1 ? 'fehlt' : 'fehlen'} ${points(skill.cost - progress.points)}`,
        locked: `Braucht zuerst: ${progress.missing(skill)}`,
        soon: 'Kommt bald',
      }[state];
      sheet.append(element('button', { type: 'button', className: 'go', disabled: state !== 'open', textContent: text, onclick: () => {
        this.onBuy(skill.id);
        this.render();
        this.focus(skill.ability ? '[data-slot]' : `[data-id="${skill.id}"]`);
      } }));
    }
    return sheet;
  }

  keys(ability) {
    const { name, slots } = this.suit();
    const group = element('div', { className: 'keys', role: 'group' }, ...slots.map((id, slot) => {
      const button = element('button', { type: 'button', onclick: () => {
        this.onAssign(slot, ability);
        this.render();
        this.focus(`[data-slot="${slot}"]`);
      } }, element('kbd', { textContent: slot + 1 }), ABILITIES[id]?.name ?? 'leer');
      button.dataset.slot = slot;
      button.setAttribute('aria-pressed', id === ability);
      return button;
    }));
    group.setAttribute('aria-label', 'Auf Taste legen');
    return element('div', {}, element('p', { className: 'facts', textContent: `Auf eine Taste legen (Anzug ${name})` }), group);
  }

  foot() {
    const { progress } = this;
    const bar = element('div', { className: 'xp' }, element('i'));
    bar.firstChild.style.transform = `scaleX(${progress.need ? progress.into / progress.need : 1})`;
    let sure = false;
    const reset = element('button', { type: 'button', className: 'quiet reset', textContent: 'Punkte zurücksetzen', disabled: progress.points === progress.level - 1, onclick: () => {
      if (!sure) { sure = true; reset.textContent = 'Wirklich zurücksetzen?'; return; }
      this.onReset();
      this.choose(this.chosen);
    }, onblur: () => { sure = false; reset.textContent = 'Punkte zurücksetzen'; } });
    return element('footer', {},
      element('b', { textContent: `Level ${progress.level}` }), bar,
      element('span', { textContent: progress.need ? `${progress.into} von ${progress.need} XP` : 'Höchstes Level' }), reset);
  }
}
