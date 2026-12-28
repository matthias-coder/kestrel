// konsole.js – Fenster der Entwicklerkonsole: Eingabe, Ausgabe, Spielerliste. Wer hinein darf, regelt ausweis.js, was die Befehle tun, befehle.js
import { shortKey } from './ausweis.js';

const LINES = 120;

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export class Konsole {
  // commands: { name: { hint, info, run(...worte) } }, quick: Befehle für die Knöpfe
  constructor(root, { pass, commands, quick, onClose }) {
    Object.assign(this, { root, pass, commands, quick, onClose, open: false, history: [], at: 0 });
    this.log = element('div', { className: 'log', role: 'log' });
    this.input = element('input', { type: 'text', autocomplete: 'off', spellcheck: false });
    this.form = element('form', { onsubmit: event => { event.preventDefault(); this.submit(); } }, this.input);
    this.bar = element('div', { className: 'quick' }, ...quick.map(line => element('button', { type: 'button', textContent: line, onclick: () => { this.run(line); this.input.focus(); } })));
    this.title = element('strong');
    this.search = element('input', { type: 'search', placeholder: 'Spieler suchen', ariaLabel: 'Spieler suchen', oninput: () => this.drawPeople() });
    this.list = element('div', { className: 'people' });
    this.people = element('div', {}, this.search, this.list);
    this.closed = element('div', { className: 'closed' });
    root.append(element('header', {}, this.title, element('button', { type: 'button', textContent: 'Schließen', onclick: () => this.close() })), this.closed, this.people, this.log, this.bar, this.form);
    this.input.addEventListener('keydown', event => this.key(event));
    this.draw();
  }

  // Auch bei neuen Rechten oder neuen Spielern
  draw() {
    const { allowed, isOwner } = this.pass;
    this.title.textContent = 'Entwicklerkonsole';
    for (const part of [this.log, this.bar, this.form]) part.hidden = !allowed;
    this.input.placeholder = 'Befehl, Tab ergänzt';
    this.input.setAttribute('aria-label', 'Befehl');
    this.closed.hidden = allowed;
    if (!allowed) this.drawClosed();
    this.people.hidden = !isOwner;
    if (isOwner) this.drawPeople();
  }

  drawClosed() {
    const { key } = this.pass;
    const copy = element('button', { type: 'button', textContent: 'Kennung kopieren', disabled: !key, onclick: async () => {
      try { await navigator.clipboard.writeText(key); copy.textContent = 'Kopiert'; } catch { getSelection().selectAllChildren(shown); }
    } });
    const shown = element('code', { textContent: key ?? 'Dieser Browser kann keine Kennung anlegen' });
    this.closed.replaceChildren(element('p', { textContent: 'Du hast noch keinen Zugriff. Geh mit dem Entwickler in einen Raum, dann kann er dich freischalten.' }), shown, copy);
  }

  drawPeople() {
    const { known, here } = this.pass;
    const online = new Set(here.values());
    const word = this.search.value.trim().toLowerCase();
    const rows = known.filter(p => p.name.toLowerCase().includes(word) || shortKey(p.key).toLowerCase().includes(word)).sort((a, b) => online.has(b.key) - online.has(a.key) || b.seen - a.seen).map(player => {
      const there = online.has(player.key);
      const when = there ? 'im Raum' : `zuletzt ${new Date(player.seen).toLocaleDateString('de-DE')}`;
      return element('div', { className: there ? 'here' : '' },
        element('b', { textContent: player.name }),
        element('small', { textContent: `${shortKey(player.key)}, ${when}${this.pass.isBlocked(player.key) ? ', gesperrt' : ''}` }), // Namen kann jeder frei wählen, das Ende der Kennung nicht
        element('button', { type: 'button', className: player.allowed ? 'on' : '', textContent: player.allowed ? 'Entziehen' : 'Freischalten', onclick: () => this.pass.allow(player, !player.allowed) }));
    });
    this.search.hidden = !known.length;
    this.list.replaceChildren(...(rows.length ? rows : [element('p', { textContent: known.length ? 'Kein Spieler mit diesem Namen.' : 'Noch niemand registriert. Wer zu dir in einen Raum kommt, erscheint hier.' })]));
  }

  show() {
    this.open = true;
    this.root.hidden = false;
    this.draw();
    if (this.pass.allowed) this.input.focus();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.input.blur();
    this.onClose();
  }

  print(text, kind = '') {
    this.log.append(element('p', { className: kind, textContent: text }));
    while (this.log.childElementCount > LINES) this.log.firstChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
  }

  submit() {
    const line = this.input.value.trim();
    this.input.value = '';
    if (line) this.run(line);
  }

  run(line) {
    if (!this.pass.allowed) return;
    this.history = [...this.history.filter(old => old !== line), line].slice(-40);
    this.at = this.history.length;
    this.print(`> ${line}`, 'said');
    const [name, ...words] = line.normalize('NFC').toLowerCase().replace(/^\//, '').split(/\s+/); // „/sentry“ geht so gut wie „sentry“
    if (name === 'hilfe') {
      const word = words.join(' ');
      const found = Object.entries(this.commands).filter(([id, { info }]) => `${id} ${info}`.toLowerCase().includes(word));
      if (!found.length) this.print(`Zu „${word}“ gibt es keinen Befehl`, 'bad');
      for (const [id, { hint = '', info }] of found) this.print(`${id.padEnd(10)} ${info}${hint && ` (${hint.replaceAll('|', ', ')})`}`);
      return;
    }
    if (!Object.hasOwn(this.commands, name)) { this.print(`„${name}“ kenne ich nicht. „hilfe“ zeigt alle Befehle.`, 'bad'); return; }
    // Ein Befehl antwortet mit Text; Fehler kommen als Error mit lesbarer Meldung
    Promise.resolve().then(() => this.commands[name].run(...words)).then(text => this.print(text, 'good'), error => this.print(error.message, 'bad'));
  }

  key(event) {
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = this.input.value.toLowerCase().trimStart().replace(/^\//, '');
      const [name] = start.split(' ');
      // Nach dem Befehl geht es mit seinen Möglichkeiten weiter
      const command = start.includes(' ') && Object.hasOwn(this.commands, name) ? this.commands[name] : null;
      const all = command ? (command.options?.() ?? command.hint?.split('|') ?? []).map(word => `${name} ${word}`) : Object.keys(this.commands);
      const hits = start ? all.filter(line => line.startsWith(start)) : [];
      if (hits.length === 1) this.input.value = command ? hits[0] : `${hits[0]} `;
      else if (hits.length) this.print((command ? hits.map(line => line.slice(name.length + 1)) : hits).join('  '));
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.at = Math.max(0, Math.min(this.history.length, this.at + (event.key === 'ArrowUp' ? -1 : 1)));
      this.input.value = this.history[this.at] ?? '';
    }
  }
}
