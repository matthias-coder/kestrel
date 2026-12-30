// leben.js – alles, was die Stadt bewohnt wirken lässt. main.js meldet hier, was die Figur tut
import * as THREE from 'three';
import { GROUND } from './city.js';
import { Menge } from './menge.js';
import { Wege } from './wege.js';

export class Leben {
  constructor({ world, camera, sound }) {
    Object.assign(this, { world, camera, sound });
    this.group = new THREE.Group();
    world.city.group.add(this.group);
    this.wege = new Wege(world);
    this.menge = new Menge(this.wege, this.group);
    // aktiv: Die Figur ist als Held draußen unterwegs und nicht im Menü
    this.held = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), speed: 0, flying: true, form: null, nacht: 0, aktiv: false, frieden: true };
  }

  setup(stufe) { this.menge.setup(stufe); }

  // Schuss, Einschlag, Explosion
  gefahr(ort, weite) { if (!this.world.underground) this.menge.erschrick(ort, weite); }

  gelandet(ort, staerke) { if (!this.world.underground && ort.y < GROUND + 3) this.menge.gelandet(ort, staerke, this.held); }

  freude(ort, weite) { if (!this.world.underground) this.menge.freuen(ort, weite); }

  gegner() {
    const { foes, drones } = this.world;
    return [...foes.filter(f => f.hp > 0), ...(this.held.frieden ? [] : drones.filter(d => d.respawn <= 0))].map(f => f.group.position);
  }

  update(dt, held) {
    Object.assign(this.held, held);
    this.held.speed = held.velocity.length();
    if (this.world.underground) return;
    this.menge.update(dt, this.held, this.camera, this.gegner());
  }
}
