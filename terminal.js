// terminal.js – Oberfläche des Anzug-Terminals: Auswahl links, Datenblatt rechts, dazwischen dreht sich die Figur
import { toHex } from './colorwheel.js';

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export class Terminal {
  // onSelect(i) bei jeder Wahl, onWear(i), onStrip() und onClose() schließen das Terminal vorher
  constructor(root, handlers) {
    Object.assign(this, { root, open: false, index: 0 }, handlers);
    root.addEventListener('keydown', e => {
      if (e.code === 'Enter' && e.target.role === 'option') { // Enter legt an, statt nur auszuwählen
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) this.wear();
        return;
      }
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
      if (!step) return;
      e.preventDefault();
      this.select((this.index + step + this.items.length) % this.items.length);
    });
  }

  // items: [{ title, name, note, colors: { armor, trim, glow }, stats: [{ label, value, text }], abilities: [name], tags: [..3] }]
  // worn: Nummer des getragenen Anzugs oder -1; dressed: trägt gerade irgendeinen
  show(items, worn, dressed) {
    Object.assign(this, { items, worn, dressed, open: true });
    this.root.hidden = false;
    this.list = element('div', { className: 'magazine', role: 'listbox' }, ...items.map((item, i) => {
      const { armor, trim, glow } = item.colors;
      const chips = element('i', { className: 'chips' });
      chips.style.background = `linear-gradient(115deg, ${toHex(armor)} 0 52%, ${toHex(trim)} 52% 80%, ${toHex(glow)} 80%)`;
      const row = element('button', { type: 'button', role: 'option', onclick: () => this.select(i), ondblclick: () => this.wear() },
        chips, element('b', { textContent: item.title }), element('span', { textContent: item.name ?? 'Werksfarben' }));
      if (i === worn) row.append(element('em', { textContent: 'angelegt' }));
      return row;
    }));
    this.list.setAttribute('aria-label', 'Anzüge');
    this.sheet = element('div', { className: 'sheet' });
    this.lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.lines.setAttribute('aria-hidden', 'true');
    this.tags = [0, 1, 2].map(() => element('div', { className: 'tag' }));
    this.paths = this.tags.map(() => this.lines.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path')));
    this.go = element('button', { type: 'button', className: 'go', onclick: () => this.wear() });
    const foot = element('div', { className: 'bar' });
    if (dressed) foot.append(element('button', { type: 'button', className: 'quiet', textContent: 'Anzug ablegen', onclick: () => this.leave(this.onStrip) }));
    foot.append(this.go, element('button', { type: 'button', className: 'quiet', textContent: 'Schließen', onclick: () => this.leave(this.onClose) }));
    this.root.replaceChildren(this.lines, ...this.tags,
      element('header', {}, element('h2', { textContent: 'Anzug-Terminal' }), element('p', { textContent: 'Nano-Anzüge wachsen aus ihrem Elektromagneten. Die Kerne liegen im Nano-Labor, links neben der Startbahn.' })),
      this.list, this.sheet, foot);
    this.select(Math.max(0, worn));
  }

  select(i) {
    this.index = i;
    const item = this.items[i];
    [...this.list.children].forEach((row, k) => {
      row.setAttribute('aria-selected', k === i);
      row.tabIndex = k === i ? 0 : -1;
    });
    this.list.children[i].focus();
    this.list.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.root.style.setProperty('--suit', toHex(item.colors.glow));
    const current = this.worn >= 0 && this.worn !== i ? this.items[this.worn] : null;
    this.sheet.replaceChildren(
      element('h3', { textContent: item.title }),
      element('p', { textContent: item.name ? `${item.name}, ${item.note}` : item.note }),
      element('dl', {}, ...item.stats.flatMap(({ label, value, text }, k) => {
        const bar = element('div', {}, element('i'));
        bar.firstChild.style.width = `${Math.round(Math.min(1, value) * 100)}%`;
        if (current) { // Strich: Wert des getragenen Anzugs
          const mark = element('u');
          mark.style.left = `${Math.round(Math.min(1, current.stats[k].value) * 100)}%`;
          bar.append(mark);
        }
        return [element('dt', { textContent: label }), element('dd', {}, bar, element('span', { textContent: text }))];
      })),
      element('p', { className: 'skills' }, ...item.abilities.map((name, k) => element('span', {}, element('kbd', { textContent: k + 1 }), name))));
    if (current) this.sheet.append(element('small', { textContent: `Weißer Strich: ${current.title}, gerade angelegt` }));
    this.tags.forEach((tag, k) => tag.replaceChildren(element('b', { textContent: item.tags[k][0] }), item.tags[k][1]));
    this.go.disabled = i === this.worn;
    this.go.textContent = i === this.worn ? 'Trägst du schon' : 'Anlegen';
    this.onSelect(i);
  }

  // Linien von den Schildern zu Punkten an der Figur, points: [{ x, y }] in Bildschirmpunkten
  aim(points) {
    if (!this.open) return;
    points.forEach(({ x, y }, k) => {
      const box = this.tags[k].getBoundingClientRect();
      const left = box.left + box.width / 2 < x;
      const from = left ? box.right : box.left;
      const level = box.top + box.height / 2;
      const bend = from + (left ? 18 : -18);
      this.paths[k].setAttribute('d', box.width ? `M${from} ${level}H${bend}L${x} ${y}m-4 0a4 4 0 108 0a4 4 0 10-8 0` : '');
    });
  }

  wear() {
    if (this.index === this.worn) return;
    this.leave(() => this.onWear(this.index));
  }

  leave(then) {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    then.call(this);
  }
}
