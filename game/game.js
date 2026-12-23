// Sunpetal Grand Prix — game state, input, items and the main loop.
import { TRACKS, buildTrack, scatterDecor, offsetPoint } from './track.js';
import { Kart, collideKarts, rollItem, ITEMS } from './kart.js';
import { SoundBank } from './audio.js';
import {
  VIEW_W, VIEW_H, drawWorld, drawHUD, drawTitle, drawCountdown,
  drawResults, drawPause, ordinal,
} from './render.js';

const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

class Game {
  constructor() {
    this.sound = new SoundBank();
    this.tracks = TRACKS;
    this.selectedTrack = 0;
    this.cupPoints = [null, null, null];
    this.karts = [];
    for (let i = 0; i < 8; i++) this.karts.push(new Kart(i, i === 0));
    this.player = this.karts[0];
    this.state = 'title'; // title | countdown | race | results
    this.paused = false;
    this.time = 0;
    this.raceTime = 0;
    this.countdown = 0;
    this.lastBeep = 99;
    this.cam = { x: 0, y: 0 };
    this.particles = [];
    this.itemBoxes = [];
    this.peels = [];
    this.acorns = [];
    this.banner = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.lastLap = 1;
    this.keys = {};
    this.touch = { gas: false, brake: false, left: false, right: false, drift: false, item: false };
    this.itemQueued = false;
    this.loadTrack(0);
    this.bindInput();
    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this.frame(ts));
  }

  pointsFor(position) { return POINTS[position - 1] || 0; }

  loadTrack(index) {
    this.selectedTrack = index;
    this.track = buildTrack(TRACKS[index]);
    this.decor = scatterDecor(this.track, 1234 + index * 777, 340);
    this.mapBounds = null;
    this.placeOnGrid();
    this.placeItemBoxes();
    this.peels = [];
    this.acorns = [];
    this.particles = [];
  }

  placeOnGrid() {
    // Two-wide grid behind the start line; player starts at the back for drama.
    const order = [1, 2, 3, 4, 5, 6, 7, 0];
    order.forEach((kartId, slot) => {
      const kart = this.karts[kartId];
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const idx = this.track.samples.length - 14 - row * 13;
      const lateral = (col === 0 ? -1 : 1) * this.track.width * 0.24;
      const pos = offsetPoint(this.track, idx, lateral);
      kart.reset(pos.x, pos.y, pos.ang);
      kart.sampleIdx = ((idx % this.track.samples.length) + this.track.samples.length) % this.track.samples.length;
      kart.prevDist = this.track.samples[kart.sampleIdx].dist;
      kart.progress = kart.prevDist - this.track.total; // negative until the line
      kart.position = slot + 1;
    });
    const p = this.player;
    this.cam.x = p.x; this.cam.y = p.y;
  }

  placeItemBoxes() {
    this.itemBoxes = [];
    const n = this.track.samples.length;
    const rows = 7;
    for (let r = 0; r < rows; r++) {
      const idx = Math.floor(((r + 0.55) / rows) * n);
      for (const lat of [-0.3, 0, 0.3]) {
        const pos = offsetPoint(this.track, idx, lat * this.track.width);
        this.itemBoxes.push({ x: pos.x, y: pos.y, active: true, respawn: 0, phase: Math.random() * 6 });
      }
    }
  }

  startRace() {
    this.sound.ensure();
    this.loadTrack(this.selectedTrack);
    this.state = 'countdown';
    this.countdown = 3.6;
    this.lastBeep = 99;
    this.raceTime = 0;
    this.bestLap = null;
    this.lapStart = 0;
    this.lastLap = 1;
    this.banner = null;
    this.rocketWindow = false;
    this.sound.stopMusic();
    this.sound.startEngine();
  }

  bindInput() {
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys[k] = true;
      this.sound.ensure();
      if (k === 'm') this.sound.toggleMute();
      if (this.state === 'title') {
        if (k === '1' || k === '2' || k === '3') { this.selectedTrack = Number(k) - 1; this.loadTrack(this.selectedTrack); }
        if (k === 'arrowleft' || k === 'a') { this.selectedTrack = (this.selectedTrack + 2) % 3; this.loadTrack(this.selectedTrack); }
        if (k === 'arrowright' || k === 'd') { this.selectedTrack = (this.selectedTrack + 1) % 3; this.loadTrack(this.selectedTrack); }
        if (k === 'enter') this.startRace();
      } else if (this.state === 'results') {
        if (k === 'enter') this.nextAfterResults();
      } else {
        if (k === 'p' || k === 'escape') this.paused = !this.paused;
        if (k === 'r' && this.paused) { this.paused = false; this.startRace(); }
        if (k === 'q' && this.paused) { this.paused = false; this.toTitle(); }
        if (k === 'e' || k === 'control') this.itemQueued = true;
      }
    });
    addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });

    canvas.addEventListener('pointerdown', (e) => {
      this.sound.ensure();
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (VIEW_W / rect.width);
      const y = (e.clientY - rect.top) * (VIEW_H / rect.height);
      if (this.state === 'title') {
        for (const card of this.trackCards || []) {
          if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) {
            this.selectedTrack = card.index;
            this.loadTrack(card.index);
            return;
          }
        }
        const b = this.startButton;
        if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) this.startRace();
      } else if (this.state === 'results') {
        const b = this.resultsButton;
        if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) this.nextAfterResults();
      }
    });

    const bindTouch = (id, prop) => {
      const el = document.getElementById(id);
      if (!el) return;
      const on = (e) => { e.preventDefault(); this.sound.ensure(); this.touch[prop] = true; el.classList.add('on'); if (prop === 'item') this.itemQueued = true; };
      const off = (e) => { e.preventDefault(); this.touch[prop] = false; el.classList.remove('on'); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    };
    bindTouch('t-gas', 'gas');
    bindTouch('t-brake', 'brake');
    bindTouch('t-left', 'left');
    bindTouch('t-right', 'right');
    bindTouch('t-drift', 'drift');
    bindTouch('t-item', 'item');
  }

  toTitle() {
    this.state = 'title';
    this.sound.stopEngine();
    this.sound.startMusic();
    this.loadTrack(this.selectedTrack);
  }

  nextAfterResults() {
    if (this.selectedTrack < this.tracks.length - 1) {
      this.selectedTrack++;
      this.startRace();
    } else {
      this.toTitle();
    }
  }

  playerInput() {
    const k = this.keys;
    const steer = ((k['arrowright'] || k['d'] || this.touch.right) ? 1 : 0)
                - ((k['arrowleft'] || k['a'] || this.touch.left) ? 1 : 0);
    return {
      gas: !!(k['arrowup'] || k['w'] || this.touch.gas),
      brake: !!(k['arrowdown'] || k['s'] || this.touch.brake),
      steer,
      drift: !!(k['shift'] || k[' '] || this.touch.drift),
    };
  }

  showBanner(text, colour = '#ffd23e', secs = 2.2) {
    this.banner = { text, colour, until: this.time + secs };
  }

  frame(ts) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (SHOT) dt = 1 / 60;
    if (!this.paused) {
      this.time += dt;
      this.update(dt);
    }
    this.draw();
  }

  update(dt) {
    if (this.state === 'title') {
      // Slow parade camera around the circuit behind the menu is overkill;
      // the title art carries itself. Just keep particles tidy.
      return;
    }
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const beep = Math.ceil(this.countdown);
      if (beep !== this.lastBeep && beep >= 1 && beep <= 3) {
        this.lastBeep = beep;
        this.sound.countBeep(false);
      }
      // Rocket start: gas held in the final half-second.
      if (this.countdown < 0.55 && this.playerInput().gas) this.rocketWindow = true;
      this.updateCamera(dt);
      if (this.countdown <= 0) {
        this.state = 'race';
        this.sound.countBeep(true);
        this.sound.startMusic();
        if (this.rocketWindow) {
          this.player.boostTime = 1.1;
          this.showBanner('ROCKET START!', '#7CFC9A', 1.6);
          this.sound.boost();
        } else {
          this.showBanner('GO!', '#7CFC9A', 1.2);
        }
      }
      return;
    }
    if (this.state !== 'race' && this.state !== 'results') return;

    this.raceTime += dt;
    const input = this.playerInput();
    if (this.itemQueued) {
      this.itemQueued = false;
      if (this.state === 'race') this.useItem(this.player);
    }

    for (const kart of this.karts) {
      kart.applyRubberBand(this.player.progress);
      const inp = kart.isPlayer && this.state === 'race' ? input : kart.aiInput(this.track, this.karts);
      kart.update(dt, this.track, inp, this.raceTime);
      if (kart.justDriftBoosted) {
        if (kart.isPlayer) this.sound.driftBoost(kart.justDriftBoosted);
        this.burst(kart.x, kart.y, kart.justDriftBoosted >= 2 ? '#ff9f1c' : '#38bdf8', 16, 190);
        kart.justDriftBoosted = 0;
      }
      if (kart.justBumped) {
        kart.justBumped = false;
        if (kart.isPlayer) this.sound.bonk();
      }
      this.emitKartParticles(kart, dt);
      // Rivals use items on their own schedule.
      if (!kart.isPlayer && kart.item && this.state === 'race') {
        kart.itemTimer -= dt;
        if (kart.itemTimer <= 0) {
          this.useItem(kart);
          kart.itemTimer = 2.5 + Math.random() * 4;
        }
      }
    }
    collideKarts(this.karts);
    this.updateItems(dt);
    this.updatePositions();
    this.updateLapLogic();
    this.updateParticles(dt);
    this.updateCamera(dt);

    const p = this.player;
    this.sound.setEngine(Math.min(1, Math.abs(p.speed) / 420), input.gas);

    if (this.state === 'race' && p.finished) {
      this.state = 'results';
      this.cupPoints[this.selectedTrack] = this.pointsFor(p.position);
      this.sound.fanfare();
      this.confetti(p.x, p.y);
      // Give stragglers a projected finish so the table can rank everyone.
      for (const kart of this.karts) {
        if (!kart.finished) {
          const remaining = this.track.total * this.track.def.laps - kart.progress;
          kart.finishTime = this.raceTime + Math.max(0, remaining) / 240;
        }
      }
      this.updatePositions();
    }
  }

  updateLapLogic() {
    const p = this.player;
    if (p.lap !== this.lastLap && this.state === 'race') {
      const lapTime = this.raceTime - this.lapStart;
      if (this.lastLap >= 1 && lapTime > 8) {
        if (!this.bestLap || lapTime < this.bestLap) this.bestLap = lapTime;
      }
      this.lapStart = this.raceTime;
      this.lastLap = p.lap;
      if (p.lap === this.track.def.laps) {
        this.showBanner('FINAL LAP!', '#ff9f1c', 2.4);
        this.sound.finalLap();
      } else if (p.lap <= this.track.def.laps) {
        this.showBanner(`LAP ${p.lap}`, '#ffffff', 1.6);
        this.sound.lap();
      }
    }
  }

  updatePositions() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((kart, i) => { kart.position = i + 1; });
  }

  updateCamera(dt) {
    const p = this.player;
    const lookX = p.x + Math.cos(p.ang) * Math.min(90, Math.abs(p.speed) * 0.24);
    const lookY = p.y + Math.sin(p.ang) * Math.min(90, Math.abs(p.speed) * 0.24);
    const k = Math.min(1, dt * 4.2);
    this.cam.x += (lookX - this.cam.x) * k;
    this.cam.y += (lookY - this.cam.y) * k;
  }

  useItem(kart) {
    if (!kart.item || kart.spinTime > 0) return;
    const item = kart.item;
    kart.item = null;
    if (item === 'boost') {
      kart.boostTime = Math.max(kart.boostTime, 1.5);
      if (kart.isPlayer) { this.sound.boost(); this.showBanner(ITEMS.boost.label + '!', '#ffb703', 1.1); }
      this.burst(kart.x, kart.y, '#ffb703', 14, 170);
    } else if (item === 'peel') {
      const back = 34;
      this.peels.push({
        x: kart.x - Math.cos(kart.ang) * back,
        y: kart.y - Math.sin(kart.ang) * back,
        rot: Math.random() * Math.PI * 2,
        owner: kart.id,
        armTime: 1.2,
      });
      if (kart.isPlayer) this.showBanner(ITEMS.peel.label + ' dropped', '#f7d038', 1.1);
    } else if (item === 'shield') {
      kart.shieldTime = 9;
      if (kart.isPlayer) { this.sound.shieldUp(); this.showBanner(ITEMS.shield.label + '!', '#8ce8ff', 1.1); }
    } else if (item === 'acorn') {
      // Target the kart directly ahead in the standings.
      const target = this.karts.find((k) => k.position === kart.position - 1) || null;
      this.acorns.push({
        x: kart.x + Math.cos(kart.ang) * 30,
        y: kart.y + Math.sin(kart.ang) * 30,
        ang: kart.ang,
        speed: 430,
        target,
        owner: kart.id,
        life: 7,
      });
      if (kart.isPlayer) { this.sound.shellLaunch(); this.showBanner(ITEMS.acorn.label + ' away!', '#f4a259', 1.1); }
    } else if (item === 'star') {
      kart.starTime = 7;
      kart.boostTime = Math.max(kart.boostTime, 1.2);
      if (kart.isPlayer) { this.sound.fanfare(); this.showBanner('COMET STAR!', '#ffd23e', 1.4); }
      this.confetti(kart.x, kart.y);
    }
  }

  updateItems(dt) {
    for (const box of this.itemBoxes) {
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
        continue;
      }
      for (const kart of this.karts) {
        if (kart.item) continue;
        const d2 = (kart.x - box.x) ** 2 + (kart.y - box.y) ** 2;
        if (d2 < 40 * 40) {
          box.active = false;
          box.respawn = 6;
          kart.item = rollItem(kart.position, this.karts.length);
          kart.itemTimer = 1.6 + Math.random() * 3.4;
          if (kart.isPlayer) {
            this.sound.itemPickup();
            this.showBanner(ITEMS[kart.item].label + '!', '#8ce8ff', 1.2);
          }
          this.burst(box.x, box.y, '#7dd3fc', 12, 150);
          break;
        }
      }
    }

    for (const peel of this.peels) peel.armTime = Math.max(0, peel.armTime - dt);
    this.peels = this.peels.filter((peel) => {
      for (const kart of this.karts) {
        if (peel.armTime > 0 && kart.id === peel.owner) continue;
        const d2 = (kart.x - peel.x) ** 2 + (kart.y - peel.y) ** 2;
        if (d2 < 30 * 30) {
          const result = kart.hitByHazard();
          if (result === 'spun') {
            if (kart.isPlayer) { this.sound.slip(); this.showBanner('Slipped!', '#ff8a7a', 1.2); }
            this.burst(kart.x, kart.y, '#f7d038', 14, 170);
          } else if (result === 'blocked' && kart.isPlayer) {
            this.showBanner('Shield saved you!', '#8ce8ff', 1.2);
          }
          return false;
        }
      }
      return true;
    });

    this.acorns = this.acorns.filter((acorn) => {
      acorn.life -= dt;
      if (acorn.life <= 0) return false;
      if (acorn.target && !acorn.target.finished) {
        const want = Math.atan2(acorn.target.y - acorn.y, acorn.target.x - acorn.x);
        let diff = want - acorn.ang;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        acorn.ang += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff * 3.2 * dt * 3));
      }
      acorn.x += Math.cos(acorn.ang) * acorn.speed * dt;
      acorn.y += Math.sin(acorn.ang) * acorn.speed * dt;
      if (Math.random() < 0.7) {
        this.particles.push({
          x: acorn.x, y: acorn.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
          life: 0.4, maxLife: 0.4, size: 4, colour: '#f4a259', alpha: 0.8,
        });
      }
      for (const kart of this.karts) {
        if (kart.id === acorn.owner) continue;
        const d2 = (kart.x - acorn.x) ** 2 + (kart.y - acorn.y) ** 2;
        if (d2 < 32 * 32) {
          const result = kart.hitByHazard();
          if (result === 'spun') {
            this.burst(kart.x, kart.y, '#b06a2c', 18, 200);
            if (kart.isPlayer) { this.sound.slip(); this.showBanner('Acorned!', '#ff8a7a', 1.2); }
            else if (acorn.owner === 0) this.showBanner(`Acorn hit ${kart.look.name}!`, '#f4a259', 1.3);
          }
          return false;
        }
      }
      return true;
    });
  }

  emitKartParticles(kart, dt) {
    if (kart.drifting && Math.random() < 0.85) {
      const side = kart.driftDir;
      this.particles.push({
        x: kart.x - Math.cos(kart.ang) * 16 + Math.cos(kart.ang + Math.PI / 2) * side * 14,
        y: kart.y - Math.sin(kart.ang) * 16 + Math.sin(kart.ang + Math.PI / 2) * side * 14,
        vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70,
        life: 0.55, maxLife: 0.55, size: 6,
        colour: kart.driftCharge > 1.35 ? '#ff9f1c' : kart.driftCharge > 0.55 ? '#7dd3fc' : '#e8e4da',
        alpha: 0.75, grow: true,
      });
    }
    if (!kart.onRoad && Math.abs(kart.speed) > 90 && Math.random() < 0.6) {
      this.particles.push({
        x: kart.x - Math.cos(kart.ang) * 18, y: kart.y - Math.sin(kart.ang) * 18,
        vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90,
        life: 0.7, maxLife: 0.7, size: 7, colour: '#a98a5e', alpha: 0.55, grow: true,
      });
    }
    if (kart.starTime > 0 && Math.random() < 0.8) {
      this.particles.push({
        x: kart.x + (Math.random() - 0.5) * 40, y: kart.y + (Math.random() - 0.5) * 40,
        vx: 0, vy: -30, life: 0.5, maxLife: 0.5, size: 4.5, colour: '#ffe27a', alpha: 0.95,
      });
    }
  }

  burst(x, y, colour, count, power) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.55, maxLife: 0.55, size: 4.5, colour, alpha: 0.9,
      });
    }
  }

  confetti(x, y) {
    const cols = ['#e64533', '#ffd23e', '#3e9be6', '#43b581', '#ef476f', '#9b5de5'];
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 90 + Math.random() * 300;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120,
        life: 1.5, maxLife: 1.5, size: 5, colour: cols[i % cols.length], alpha: 1,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.25, dt);
      p.vy *= Math.pow(0.25, dt);
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw() {
    if (this.state === 'title') {
      drawTitle(ctx, this);
      return;
    }
    drawWorld(ctx, this);
    drawHUD(ctx, this);
    if (this.state === 'countdown') drawCountdown(ctx, this);
    if (this.state === 'results') drawResults(ctx, this);
    if (this.paused) drawPause(ctx);
  }
}

const game = new Game();
window.__game = game;

// Screenshot staging: deterministic scenes for the dossier stills.
if (SHOT === 'start') {
  game.startRace();
  game.countdown = 2.4;
  game.lastBeep = 3;
  game.time = 4;
} else if (SHOT === 'play' || SHOT === 'drift' || SHOT === 'end') {
  game.startRace();
  game.state = 'race';
  // Fast-forward the whole field with AI driving so the still shows a real
  // mid-race pack: player included, items flying, positions live.
  const steps = SHOT === 'end' ? 60 * 95 : 60 * 33;
  for (let i = 0; i < steps; i++) {
    game.time += 1 / 60;
    game.raceTime += 1 / 60;
    for (const kart of game.karts) {
      kart.applyRubberBand(game.player.progress);
      kart.update(1 / 60, game.track, kart.aiInput(game.track, game.karts), game.raceTime);
      game.emitKartParticles(kart, 1 / 60);
      if (kart.item) {
        kart.itemTimer -= 1 / 60;
        if (kart.itemTimer <= 0) { game.useItem(kart); kart.itemTimer = 3; }
      }
    }
    collideKarts(game.karts);
    game.updateItems(1 / 60);
    game.updatePositions();
    game.updateParticles(1 / 60);
    if (SHOT === 'end' && game.player.progress > game.track.total * game.track.def.laps - 60) break;
    if (SHOT === 'play' && game.raceTime > 17 && game.player.position <= 3) break;
  }
  game.lastLap = game.player.lap;
  game.lapStart = game.raceTime;
  if (SHOT === 'play') {
    game.player.item = 'acorn';
    game.player.boostTime = 0.9;
    game.player.speed = Math.max(game.player.speed, 330);
    game.showBanner('LAP 2', '#ffffff', 99);
  }
  if (SHOT === 'drift') {
    game.player.drifting = true;
    game.player.driftCharge = 1.6;
    game.player.boostTime = 0.8;
    game.player.item = 'boost';
    game.showBanner('DRIFT BOOST!', '#ff9f1c', 99);
  }
  if (SHOT === 'end') {
    for (const kart of game.karts) {
      if (!kart.finished) {
        kart.finished = true;
        kart.finishTime = game.raceTime + Math.max(0, (game.track.total * game.track.def.laps - kart.progress)) / 240;
      }
    }
    game.updatePositions();
    game.state = 'results';
    game.cupPoints[game.selectedTrack] = game.pointsFor(game.player.position);
    game.confetti(game.player.x, game.player.y);
  }
  game.cam.x = game.player.x;
  game.cam.y = game.player.y;
  game.banner && (game.banner.until = game.time + 99);
}
