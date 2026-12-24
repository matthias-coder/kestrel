// station.js – Menü der Werkstatt in der Garage: welche Fähigkeit auf welcher Taste liegt
import { ABILITIES, placeSlot } from './skills.js';
import { icon } from './icons.js';

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export class Station {
  // onChange(mods) nach jeder Wahl, onReset() liefert die Grundbelegung, onClose() beim Verlassen, unlocked() die freigeschalteten Fähigkeiten
  constructor(root, { onChange, onReset, onClose, unlocked }) {
    Object.assign(this, { root, onChange, onReset, onClose, unlocked, open: false, slot: 0 });
  }

  // stats: [{ label, value (0..1), text }]
  show(name, mods, stats, glow) {
    this.open = true;
    this.root.style.setProperty('--suit', `#${glow.toString(16).padStart(6, '0')}`);
    this.stats = stats;
    this.name = name;
    this.mods = structuredClone(mods);
    this.root.hidden = false;
    this.render();
    this.root.querySelector('[aria-pressed=true]').focus();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.onClose();
  }

  chooseAbility(id) {
    this.mods.abilities = placeSlot(this.mods.abilities, this.slot, id);
    this.changed(`ability-${id}`);
  }

  changed(focus) {
    this.onChange(structuredClone(this.mods));
    this.render();
    if (focus) this.root.querySelector(`[data-id="${focus}"]`)?.focus();
  }

  render() {
    const body = element('div', { className: 'options' }, ...this.abilityCards());
    const foot = element('div', { className: 'foot' },
      element('button', { type: 'button', className: 'quiet', textContent: 'Zurücksetzen', onclick: () => { this.mods = this.onReset(); this.changed(); } }),
      element('button', { type: 'button', textContent: 'Fertig', onclick: () => this.close() }));
    const stats = element('dl', { className: 'stats' }, ...this.stats.flatMap(({ label, value, text }) => {
      const bar = element('i');
      bar.style.width = `${Math.round(Math.min(1, value) * 100)}%`;
      return [element('dt', { textContent: label }), element('dd', {}, element('div', {}, bar), element('span', { textContent: text }))];
    }));
    this.root.replaceChildren(element('h2', { textContent: this.name }), stats, body, foot);
  }

  abilityCards() {
    const hint = element('p', { textContent: 'Wähle zuerst die Taste, dann die Fähigkeit dafür. Mehr schaltest du im Skilltree frei (T).' });
    const slots = element('div', { className: 'parts slots', role: 'group' }, ...this.mods.abilities.map((id, k) => {
      const button = element('button', { type: 'button', onclick: () => {
        this.slot = k;
        this.render();
        this.root.querySelector(`[data-id="slot-${k}"]`).focus();
      } }, `Taste ${k + 1}: ${ABILITIES[id]?.name ?? 'leer'}`);
      button.dataset.id = `slot-${k}`;
      button.setAttribute('aria-pressed', k === this.slot);
      return button;
    }));
    slots.setAttribute('aria-label', 'Taste');
    return [hint, slots, ...this.unlocked().map(id => {
      const { name, note, cost, cooldown } = ABILITIES[id];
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
