// Sunpetal Grand Prix — kart physics, rival AI and the item system.
import { nearestSample, offsetPoint } from './track.js';

export const RACERS = [
  { name: 'You',        body: '#e64533', suit: '#ffd23e', skin: '#f2c094', hair: '#5a3a22' },
  { name: 'Pippa',      body: '#3e9be6', suit: '#ffffff', skin: '#8a5a3b', hair: '#201612' },
  { name: 'Bram',       body: '#43b581', suit: '#123c2a', skin: '#f2c094', hair: '#c96a2c' },
  { name: 'Noor',       body: '#9b5de5', suit: '#ffe8f4', skin: '#a06a42', hair: '#14100e' },
  { name: 'Tiko',       body: '#f4a259', suit: '#5b2a86', skin: '#e8b088', hair: '#2e2e2e' },
  { name: 'Sable',      body: '#ef476f', suit: '#22223b', skin: '#f6d7b0', hair: '#e8e3d9' },
  { name: 'Otto',       body: '#ffd23e', suit: '#26547c', skin: '#c98a5e', hair: '#6b4a2a' },
  { name: 'Wren',       body: '#2ec4b6', suit: '#7f1d3a', skin: '#f2c094', hair: '#b03a2e' },
];

export const ITEMS = {
  boost:  { label: 'Turbo Pepper', icon: 'pepper' },
  peel:   { label: 'Banana Peel',  icon: 'peel' },
  shield: { label: 'Bubble Shield', icon: 'shield' },
  acorn:  { label: 'Homing Acorn', icon: 'acorn' },
  star:   { label: 'Comet Star',   icon: 'star' },
};

// Item odds lean kind to whoever is behind, like every good kart game.
export function rollItem(position, total) {
  const behind = total <= 1 ? 0 : (position - 1) / (total - 1); // 0 = leading, 1 = last
  const table = [
    ['boost', 26 + behind * 10],
    ['peel', 26 - behind * 8],
    ['shield', 20],
    ['acorn', 16 + behind * 14],
    ['star', 2 + behind * 16],
  ];
  let sum = 0;
  for (const [, w] of table) sum += w;
  let r = Math.random() * sum;
  for (const [id, w] of table) { r -= w; if (r <= 0) return id; }
  return 'boost';
}

const TOP_SPEED = 335;      // world units per second on tarmac
const OFFROAD_TOP = 150;
const ACCEL = 265;
const BRAKE = 420;
const REVERSE_TOP = -85;

export class Kart {
  constructor(id, isPlayer) {
    this.id = id;
    this.isPlayer = isPlayer;
    this.look = RACERS[id % RACERS.length];
    this.reset(0, 0, 0);
    this.skill = isPlayer ? 1 : 0.9 + Math.random() * 0.14;
    this.aggression = 0.4 + Math.random() * 0.6;
    this.laneBias = (Math.random() - 0.5) * 0.7;
    this.itemTimer = 2 + Math.random() * 4;
  }

  reset(x, y, ang) {
    this.x = x; this.y = y; this.ang = ang;
    this.vx = 0; this.vy = 0;
    this.speed = 0;
    this.steerVis = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.driftCharge = 0;
    this.boostTime = 0;
    this.spinTime = 0;
    this.shieldTime = 0;
    this.starTime = 0;
    this.item = null;
    this.sampleIdx = 0;
    this.lateral = 0;
    this.onRoad = true;
    this.lap = 1;
    this.progress = 0;       // total race distance in world units
    this.prevDist = 0;
    this.finished = false;
    this.finishTime = 0;
    this.position = this.id + 1;
    this.wrongWay = false;
    this.bumpCooldown = 0;
  }

  get topSpeed() {
    let top = this.onRoad ? TOP_SPEED : OFFROAD_TOP;
    if (this.boostTime > 0) top += 190;
    if (this.starTime > 0) top += 130;
    if (!this.isPlayer) top *= this.skill;
    return top;
  }

  // input: { gas, brake, steer (-1..1), drift }
  update(dt, track, input, raceTime) {
    if (this.finished) input = { gas: true, brake: false, steer: this.aiSteer(track), drift: false };

    const spinning = this.spinTime > 0;
    if (spinning) {
      this.spinTime -= dt;
      this.ang += dt * 11;
      this.speed *= Math.pow(0.12, dt);
    }

    // Drift: hold drift while steering at speed to charge a boost.
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && this.speed > 150 && !spinning;
    if (wantDrift && !this.drifting) {
      this.drifting = true;
      this.driftDir = Math.sign(input.steer);
      this.driftCharge = 0;
    }
    if (this.drifting) {
      if (!input.drift || this.speed < 110 || spinning) {
        if (this.driftCharge > 0.55 && !spinning) {
          this.boostTime = Math.max(this.boostTime, this.driftCharge > 1.35 ? 1.15 : 0.65);
          this.justDriftBoosted = this.driftCharge > 1.35 ? 2 : 1;
        }
        this.drifting = false;
        this.driftCharge = 0;
      } else {
        this.driftCharge += dt;
      }
    }

    // Steering: sharper at mid speed, gentler flat-out, extra bite while drifting.
    const speedFrac = Math.min(1, Math.abs(this.speed) / TOP_SPEED);
    let turnRate = 2.55 * (0.45 + 0.75 * Math.sin(Math.min(1, speedFrac * 1.25) * Math.PI * 0.62));
    if (this.drifting) turnRate *= 1.5;
    if (!spinning) {
      const dir = this.speed < -4 ? -1 : 1;
      this.ang += input.steer * turnRate * dt * dir;
    }
    this.steerVis += ((spinning ? 0 : input.steer) - this.steerVis) * Math.min(1, dt * 10);

    // Longitudinal forces.
    const top = this.topSpeed;
    if (!spinning) {
      if (input.gas) this.speed += ACCEL * dt * (this.speed < top ? 1 : 0.25);
      else if (this.boostTime > 0 || this.starTime > 0) this.speed += ACCEL * 0.8 * dt;
      if (input.brake) {
        if (this.speed > 12) this.speed -= BRAKE * dt;
        else this.speed = Math.max(REVERSE_TOP, this.speed - ACCEL * 0.7 * dt);
      }
    }
    // Drag toward the surface limit, rolling resistance otherwise.
    if (this.speed > top) this.speed = Math.max(top, this.speed - 300 * dt);
    if (!input.gas && !input.brake && this.boostTime <= 0) {
      const drag = 130 * dt;
      this.speed = Math.abs(this.speed) <= drag ? 0 : this.speed - Math.sign(this.speed) * drag;
    }
    if (this.drifting) this.speed -= 26 * dt;
    this.boostTime = Math.max(0, this.boostTime - dt);
    this.shieldTime = Math.max(0, this.shieldTime - dt);
    this.starTime = Math.max(0, this.starTime - dt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

    // Velocity follows the nose, with a sideways slide while drifting.
    const slide = this.drifting ? this.driftDir * 0.34 : 0;
    const moveAng = this.ang + slide * 0.55;
    this.vx = Math.cos(moveAng) * this.speed;
    this.vy = Math.sin(moveAng) * this.speed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Where are we on the circuit?
    const near = nearestSample(track, this.x, this.y, this.sampleIdx);
    this.sampleIdx = near.index;
    const s = near.sample;
    this.lateral = (this.x - s.x) * s.nx + (this.y - s.y) * s.ny;
    this.onRoad = Math.abs(this.lateral) < track.width / 2;

    // Race progress with lap wrap-around; ignore big backward jumps (respawn).
    let delta = s.dist - this.prevDist;
    if (delta < -track.total / 2) delta += track.total;
    if (delta > track.total / 2) delta -= track.total;
    this.progress += delta;
    this.prevDist = s.dist;
    this.lap = Math.max(1, Math.floor(this.progress / track.total) + 1);
    this.wrongWay = Math.cos(this.ang - s.ang) < -0.35 && this.speed > 60;

    if (!this.finished && this.progress >= track.total * track.def.laps) {
      this.finished = true;
      this.finishTime = raceTime;
    }
  }

  // Rival steering: aim at a point ahead on the centreline, offset to a
  // personal racing lane that wanders, and brake for the sharpest bends.
  aiInput(track, others) {
    const lookAhead = Math.round(16 + Math.abs(this.speed) * 0.11);
    const wobble = Math.sin(this.progress * 0.004 + this.id * 2.1) * 0.35;
    const lane = (this.laneBias + wobble) * track.width * 0.34;
    const target = offsetPoint(track, this.sampleIdx + lookAhead, lane);
    let want = Math.atan2(target.y - this.y, target.x - this.x);
    // Nudge away from a kart directly ahead so rivals overtake instead of queue.
    for (const o of others) {
      if (o === this) continue;
      const dx = o.x - this.x, dy = o.y - this.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 70 * 70 && Math.cos(Math.atan2(dy, dx) - this.ang) > 0.7) {
        want += (this.laneBias >= 0 ? 0.5 : -0.5) * this.aggression;
      }
    }
    let diff = want - this.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, diff * 2.4));
    // Corner speed from the bend ahead.
    const ahead = track.samples[(this.sampleIdx + 42) % track.samples.length];
    const here = track.samples[this.sampleIdx];
    let bend = Math.abs(ahead.ang - here.ang);
    if (bend > Math.PI) bend = Math.PI * 2 - bend;
    const cornerTop = TOP_SPEED * this.skill * (bend > 0.85 ? 0.52 : bend > 0.5 ? 0.68 : bend > 0.28 ? 0.84 : 1.02);
    const gas = this.speed < cornerTop || this.boostTime > 0;
    const brake = this.speed > cornerTop + 55;
    const drift = Math.abs(diff) > 0.55 && this.speed > 200;
    return { gas, brake, steer, drift };
  }

  aiSteer(track) {
    return this.aiInput(track, []).steer;
  }

  // Rubber-banding keeps the pack honest but beatable: rivals far behind get
  // a whisper of pace, runaway leaders ease off a touch.
  applyRubberBand(playerProgress) {
    if (this.isPlayer || this.finished) return;
    const gap = playerProgress - this.progress;
    const base = 0.9 + ((this.id * 37) % 13) / 100; // stable per-rival skill
    this.skill = Math.max(0.84, Math.min(1.05, base + gap * 0.000035));
  }

  hitByHazard() {
    if (this.starTime > 0) return 'ignored';
    if (this.shieldTime > 0) { this.shieldTime = 0; return 'blocked'; }
    if (this.spinTime <= 0) {
      this.spinTime = 1.15;
      this.speed *= 0.25;
      this.drifting = false;
      this.driftCharge = 0;
    }
    return 'spun';
  }
}

// Kart-to-kart bumps: soft circle push-apart with a little speed exchange.
// A comet-star kart ploughs through everyone instead.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 44;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      if (a.starTime > 0 && b.starTime <= 0) b.hitByHazard();
      else if (b.starTime > 0 && a.starTime <= 0) a.hitByHazard();
      else {
        const rel = (a.speed - b.speed) * 0.16;
        a.speed -= rel; b.speed += rel;
        if (a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
          a.justBumped = true; b.justBumped = true;
          a.bumpCooldown = 0.4; b.bumpCooldown = 0.4;
        }
      }
    }
  }
}
