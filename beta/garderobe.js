// garderobe.js – Menü für den eigenen Charakter, im Kleid der Werkstatt
import { CHARACTER, TABS, defaultCharacter, randomCharacter } from './charakter.js';

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const hex = value => `#${value.toString(16).padStart(6, '0')}`;

export class Wardrobe {
  // onChange(character) nach jeder Wahl, onClose() beim Verlassen
  constructor(root, { onChange, onClose }) {
    Object.assign(this, { root, onChange, onClose, open: false, tab: 'Körper' });
  }

  show(character) {
    this.open = true;
    this.character = { ...character };
    this.root.hidden = false;
    this.root.setAttribute('aria-label', 'Garderobe');
    this.root.style.setProperty('--suit', '#ffc98c');
    this.render();
    this.root.querySelector('[aria-selected=true]').focus();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Werkstatt');
    this.onClose();
  }

  changed(focus) {
    this.onChange({ ...this.character });
    const scroll = this.root.querySelector('.options').scrollTop;
    this.render();
    this.root.querySelector('.options').scrollTop = scroll;
    this.root.querySelector(focus)?.focus({ preventScroll: true });
  }

  row(key) {
    const { label, swatch, choices } = CHARACTER[key];
    const buttons = choices.map(({ value, name }) => {
      const button = element('button', { type: 'button', className: swatch ? 'swatch' : 'chip', textContent: swatch ? '' : name, title: name, onclick: () => {
        this.character[key] = value;
        this.changed(`[data-id="${key}-${value}"]`);
      } });
      button.dataset.id = `${key}-${value}`;
      button.setAttribute('aria-pressed', value === this.character[key]);
      if (swatch) {
        button.setAttribute('aria-label', name);
        button.style.background = hex(value);
      }
      return button;
    });
    const group = element('div', { className: 'choices', role: 'group' }, ...buttons);
    group.setAttribute('aria-label', label);
    return element('section', {}, element('h3', { textContent: label }), group);
  }

  render() {
    const tabs = element('div', { className: 'tabs four', role: 'tablist' }, ...Object.keys(TABS).map(name => {
      const button = element('button', { type: 'button', role: 'tab', textContent: name, onclick: () => {
        this.tab = name;
        this.render();
        this.root.querySelector('[aria-selected=true]').focus();
      } });
      button.setAttribute('aria-selected', name === this.tab);
      return button;
    }));
    const body = element('div', { className: 'options' }, ...TABS[this.tab].map(key => this.row(key)));
    const foot = element('div', { className: 'foot' },
      element('button', { type: 'button', className: 'quiet', textContent: 'Zurücksetzen', onclick: () => { this.character = defaultCharacter(); this.changed('.foot button'); } }),
      element('button', { type: 'button', className: 'quiet', textContent: 'Zufall', onclick: () => { this.character = randomCharacter(); this.changed('.foot button:nth-child(2)'); } }),
      element('button', { type: 'button', textContent: 'Fertig', onclick: () => this.close() }));
    this.root.replaceChildren(element('h2', { textContent: 'Garderobe' }), element('p', { textContent: 'So siehst du ohne Anzug aus, auch für deine Freunde. Ziehen mit der Maus dreht die Figur.' }), tabs, body, foot);
  }
}
