// station.js – Menü der Werkstatt in der Garage
import { OPTIONS as BASIC, NANO_OPTIONS, randomNano } from './mods.js';
import { ABILITIES } from './abilities.js';
import { ColorWheel, toHex } from './colorwheel.js';

const OPTIONS = { ...BASIC, ...NANO_OPTIONS };
const COLORS = ['armor', 'trim', 'visor', 'glow'];

// Einfache Liniensymbole, 24er-Raster
const ICONS = {
  dash: 'M3 7l6 5-6 5M10 7l6 5-6 5M17 7l5 5-5 5',
  swarm: 'M12 21V12M12 12L4 4M12 12l8-8M12 12V3M4 9V4h5M15 4h5v5',
  nova: 'M12 9a3 3 0 100 6 3 3 0 000-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  slow: 'M6 3h12M6 21h12M7 3c0 5 10 13 10 18M17 3c0 5-10 13-10 18',
  core: 'M13 2L5 13h6l-1 9 9-12h-6z',
  magnet: 'M5 3v9a7 7 0 0014 0V3h-5v9a2 2 0 01-4 0V3zM5 7h5M14 7h5',
};
const icon = id => {
  const box = element('span', { className: 'icon' });
  box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`;
  return box;
};

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export class Station {
  // onChange(mods, done) nach jeder Wahl (done = false während des Ziehens) liefert die neuen Werte, onReset() liefert Werkseinstellungen, onClose() beim Verlassen
  constructor(root, { onChange, onReset, onClose }) {
    Object.assign(this, { root, onChange, onReset, onClose, open: false, tab: 'Farben', target: 'armor', slot: 0 });
  }

  // stats: [{ label, value (0..1), text }]
  // nano: dieser Anzug darf auch Form, Muster und Flugverhalten ändern
  show(name, mods, stats, nano = false) {
    this.open = true;
    this.nano = nano;
    if (!nano && this.tab === 'Form') this.tab = 'Farben';
    this.stats = stats;
    this.name = name;
    this.mods = structuredClone(mods);
    this.root.hidden = false;
    this.render();
    this.root.querySelector('[aria-selected=true]').focus();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.onClose();
  }

  choose(key, value) {
    this.mods[key] = value;
    this.changed(`${key}-${value}`);
  }

  // Legt die Fähigkeit auf die gewählte Taste; liegt sie schon auf der anderen, tauschen beide
  chooseAbility(id) {
    const abilities = [...this.mods.abilities];
    const other = 1 - this.slot;
    if (abilities[other] === id) abilities[other] = abilities[this.slot];
    abilities[this.slot] = id;
    this.mods.abilities = abilities;
    this.changed(`ability-${id}`);
  }

  changed(focus) {
    this.stats = this.onChange(structuredClone(this.mods), true);
    this.render();
    if (focus) this.root.querySelector(`[data-id="${focus}"]`)?.focus();
  }

  render() {
    this.root.style.setProperty('--suit', `#${this.mods.glow.toString(16).padStart(6, '0')}`);
    const tabs = element('div', { className: 'tabs', role: 'tablist' }, ...(this.nano ? ['Farben', 'Form', 'Fähigkeiten'] : ['Farben', 'Fähigkeiten']).map(name => {
      const button = element('button', { type: 'button', role: 'tab', textContent: name, onclick: () => {
        this.tab = name;
        this.render();
        this.root.querySelector('[aria-selected=true]').focus();
      } });
      button.setAttribute('aria-selected', name === this.tab);
      return button;
    }));
    const body = element('div', { className: 'options' }, ...(this.tab === 'Farben' ? this.colorControls() : this.tab === 'Form' ? this.formControls() : this.abilityCards()));
    const foot = element('div', { className: 'foot' },
      element('button', { type: 'button', className: 'quiet', textContent: 'Zurücksetzen', onclick: () => { this.mods = this.onReset(); this.changed(); } }),
      ...(this.nano ? [element('button', { type: 'button', className: 'quiet', textContent: 'Zufall', onclick: () => { this.mods = randomNano(this.mods); this.changed(); this.root.querySelector('.foot button:nth-child(2)').focus(); } })] : []),
      element('button', { type: 'button', textContent: 'Fertig', onclick: () => this.close() }));
    const stats = element('dl', { className: 'stats' }, ...this.stats.flatMap(({ label, value, text }) => {
      const bar = element('i');
      bar.style.width = `${Math.round(value * 100)}%`;
      return [element('dt', { textContent: label }), element('dd', {}, element('div', {}, bar), element('span', { textContent: text }))];
    }));
    this.root.replaceChildren(element('h2', { textContent: this.name }), stats, tabs, body, foot);
  }

  // Teil wählen, dann am Rad mischen
  colorControls() {
    const key = this.target;
    const parts = element('div', { className: 'parts', role: 'group' }, ...COLORS.map(name => {
      const dot = element('i');
      dot.style.background = toHex(this.mods[name]);
      const button = element('button', { type: 'button', onclick: () => {
        this.target = name;
        this.render();
        this.root.querySelector(`[data-id="part-${name}"]`).focus();
      } }, dot, OPTIONS[name].label);
      button.dataset.id = `part-${name}`;
      button.setAttribute('aria-pressed', name === key);
      return button;
    }));
    parts.setAttribute('aria-label', 'Teil');
    const wheel = new ColorWheel({
      label: OPTIONS[key].label,
      value: this.mods[key],
      minimum: key === 'glow' || key === 'visor' ? 0.7 : 0,
      // Nur Vorschau und Farbpunkte auffrischen: ein Neuaufbau würde das Ziehen abbrechen
      onInput: (value, done) => {
        this.mods[key] = value;
        parts.querySelector('[aria-pressed=true] i').style.background = toHex(value);
        this.root.style.setProperty('--suit', toHex(this.mods.glow));
        for (const button of this.root.querySelectorAll('.swatch')) button.setAttribute('aria-pressed', button.dataset.id === `${key}-${value}`);
        this.onChange(structuredClone(this.mods), done);
      },
    });
    return [parts, wheel.node, this.row(key), this.row('finish')];
  }

  row(key) {
    const { label, swatch, choices } = OPTIONS[key];

    const buttons = choices.map(({ value, name }) => {
      const button = element('button', { type: 'button', className: swatch ? 'swatch' : 'chip', textContent: swatch ? '' : name, title: name, onclick: () => this.choose(key, value) });
      button.dataset.id = `${key}-${value}`;
      button.setAttribute('aria-pressed', value === this.mods[key]);
      if (swatch) {
        button.setAttribute('aria-label', name);
        button.style.background = `#${value.toString(16).padStart(6, '0')}`;
      }
      return button;
    });
    const title = element('h3', { textContent: swatch ? 'Schnellwahl' : label });
    const group = element('div', { className: 'choices', role: 'group' }, ...buttons);
    group.setAttribute('aria-label', label);
    return element('section', {}, title, group);
  }

  formControls() {
    return ['plates', 'helm', 'bulk', 'pattern', 'growth'].map(key => this.row(key));
  }

  abilityCards() {
    const hint = element('p', { textContent: 'Wähle zuerst die Taste, dann die Fähigkeit dafür.' });
    const slots = element('div', { className: 'parts slots', role: 'group' }, ...this.mods.abilities.map((id, k) => {
      const button = element('button', { type: 'button', onclick: () => {
        this.slot = k;
        this.render();
        this.root.querySelector(`[data-id="slot-${k}"]`).focus();
      } }, `Taste ${k + 1}: ${ABILITIES[id].name}`);
      button.dataset.id = `slot-${k}`;
      button.setAttribute('aria-pressed', k === this.slot);
      return button;
    }));
    slots.setAttribute('aria-label', 'Taste');
    return [...(this.nano ? [this.row('flight')] : []), hint, slots, ...Object.entries(ABILITIES).map(([id, { name, note, cost, cooldown }]) => {
      const slot = this.mods.abilities.indexOf(id);
      const card = element('button', { type: 'button', className: 'card', onclick: () => this.chooseAbility(id) },
        icon(id),
        element('b', { textContent: name }),
        element('span', { textContent: note }),
        element('small', { textContent: `Energie ${cost}, Pause ${cooldown} s` }));
      if (slot >= 0) card.append(element('kbd', { textContent: `Taste ${slot + 1}` }));
      card.dataset.id = `ability-${id}`;
      card.setAttribute('aria-pressed', slot >= 0);
      return card;
    })];
  }
}
