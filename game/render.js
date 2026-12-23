// Sunpetal Grand Prix — all canvas drawing: world, karts, HUD and screens.
import { ITEMS } from './kart.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

// ---------------------------------------------------------------- world ----
export function drawWorld(ctx, game) {
  const { track, cam } = game;
  const def = track.def;
  // Meadow base with mown stripes that scroll with the world.
  ctx.fillStyle = def.grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);
  ctx.fillStyle = def.grassDark;
  const stripe = 190;
  const x0 = Math.floor((cam.x - VIEW_W / 2) / stripe) * stripe;
  for (let x = x0; x < cam.x + VIEW_W / 2 + stripe; x += stripe * 2) {
    ctx.fillRect(x, cam.y - VIEW_H / 2 - 40, stripe, VIEW_H + 80);
  }

  drawRoad(ctx, game);
  for (const d of game.decor) {
    if (Math.abs(d.x - cam.x) > VIEW_W / 2 + 90 || Math.abs(d.y - cam.y) > VIEW_H / 2 + 90) continue;
    drawDecor(ctx, d, game.time);
  }
  drawStartGantry(ctx, game);
  for (const box of game.itemBoxes) if (box.active) drawItemBox(ctx, box, game.time);
  for (const peel of game.peels) drawPeel(ctx, peel);
  for (const acorn of game.acorns) drawAcorn(ctx, acorn, game.time);
  drawParticles(ctx, game.particles);

  const sorted = [...game.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, game.time);
  ctx.restore();
}

function roadPath(ctx, track, inset) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i <= s.length; i++) {
    const p = s[i % s.length];
    const x = p.x + p.nx * inset, y = p.y + p.ny * inset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawRoad(ctx, game) {
  const { track } = game;
  const w = track.width;
  ctx.lineJoin = 'round';
  // Kerbs: alternating red and white bands peeking out from under the tarmac.
  ctx.strokeStyle = '#e8e4da';
  ctx.lineWidth = w + 36;
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.strokeStyle = '#d94f3d';
  ctx.lineWidth = w + 20;
  ctx.setLineDash([36, 36]);
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  // Tarmac.
  ctx.strokeStyle = track.def.road;
  ctx.lineWidth = w;
  roadPath(ctx, track, 0);
  ctx.stroke();
  // Soft centre wear and dashed racing line.
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = w * 0.55;
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,200,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([30, 42]);
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start/finish chequer band across the road at sample 0.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.ang);
  const cell = w / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#20242c' : '#f4f1e8';
      ctx.fillRect(-cell / 1.4 + r * cell / 1.4, -w / 2 + c * cell, cell / 1.4, cell);
    }
  }
  ctx.restore();
}

function drawStartGantry(ctx, game) {
  const { track } = game;
  const s = track.samples[6];
  const w = track.width;
  // Posts sit either side of the road along its normal; the banner board
  // itself stays upright so its text always reads level.
  for (const side of [-1, 1]) {
    const px = s.x + s.nx * side * (w / 2 + 34);
    const py = s.y + s.ny * side * (w / 2 + 34);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(px + 3, py + 8, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a2b';
    ctx.fillRect(px - 7, py - 16, 14, 30);
    ctx.fillStyle = '#96603a';
    ctx.fillRect(px - 7, py - 16, 5, 30);
    ctx.fillStyle = side < 0 ? '#e64533' : '#3e9be6';
    ctx.beginPath();
    ctx.moveTo(px, py - 16); ctx.lineTo(px + side * 30, py - 8); ctx.lineTo(px, py);
    ctx.closePath(); ctx.fill();
  }
  const bw = Math.min(w + 120, 300);
  ctx.save();
  ctx.translate(s.x, s.y - w / 2 - 46);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  roundRect(ctx, -bw / 2 + 3, -15, bw, 36, 8); ctx.fill();
  ctx.fillStyle = '#fdf6e3';
  roundRect(ctx, -bw / 2, -18, bw, 36, 8); ctx.fill();
  ctx.strokeStyle = '#c98a2d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#7a3b12';
  ctx.font = '800 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SUNPETAL GRAND PRIX', 0, 1);
  ctx.restore();
}

function drawDecor(ctx, d, time) {
  ctx.save();
  ctx.translate(d.x, d.y);
  if (d.kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(6, 8, 30 * d.s, 13 * d.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a2b';
    ctx.fillRect(-4 * d.s, -2, 8 * d.s, 16 * d.s);
    const greens = ['#2f7a3d', '#37934a', '#45a857'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.arc((i - 1) * 13 * d.s, (-16 - i * 9) * d.s + Math.sin(time * 1.3 + d.rot) * 1.2, (24 - i * 4) * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
    if (d.hue > 0.72) { // blossom tree
      ctx.fillStyle = 'rgba(249,168,212,0.85)';
      for (let i = 0; i < 7; i++) {
        const a = d.rot + i * 2.4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 18 * d.s, -24 * d.s + Math.sin(a) * 12 * d.s, 5.5 * d.s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (d.kind === 'flower') {
    const cols = ['#ff8fab', '#ffd23e', '#ffffff', '#c084fc', '#fb7185'];
    ctx.fillStyle = cols[Math.floor(d.hue * cols.length) % cols.length];
    for (let i = 0; i < 5; i++) {
      const a = d.rot + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 5 * d.s, Math.sin(a) * 5 * d.s, 4.4 * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(0, 0, 3.4 * d.s, 0, Math.PI * 2); ctx.fill();
  } else if (d.kind === 'bush') {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(4, 6, 20 * d.s, 9 * d.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3c8a4a';
    for (const [ox, oy, r] of [[-11, 0, 14], [10, -3, 16], [0, -11, 15]]) {
      ctx.beginPath(); ctx.arc(ox * d.s, oy * d.s, r * d.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e64533';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(Math.cos(d.rot + i * 1.9) * 13 * d.s, -6 * d.s + Math.sin(d.rot + i * 1.9) * 8 * d.s, 2.6 * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(4, 6, 18 * d.s, 8 * d.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(-16 * d.s, 6 * d.s); ctx.lineTo(-9 * d.s, -10 * d.s); ctx.lineTo(6 * d.s, -14 * d.s);
    ctx.lineTo(16 * d.s, -2 * d.s); ctx.lineTo(13 * d.s, 7 * d.s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b6bcc4';
    ctx.beginPath();
    ctx.moveTo(-9 * d.s, -10 * d.s); ctx.lineTo(6 * d.s, -14 * d.s); ctx.lineTo(4 * d.s, -2 * d.s); ctx.lineTo(-6 * d.s, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3 + box.phase) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(0, 16 - bob, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  glow.addColorStop(0, 'rgba(125,211,252,0.55)');
  glow.addColorStop(1, 'rgba(125,211,252,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * 2 + box.phase) * 0.16);
  const grad = ctx.createLinearGradient(-15, -15, 15, 15);
  grad.addColorStop(0, '#7dd3fc');
  grad.addColorStop(0.55, '#38bdf8');
  grad.addColorStop(1, '#2563eb');
  ctx.fillStyle = grad;
  roundRect(ctx, -16, -16, 32, 32, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawPeel(ctx, peel) {
  ctx.save();
  ctx.translate(peel.x, peel.y);
  ctx.rotate(peel.rot);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(2, 5, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7d038';
  for (const a of [-0.9, -0.3, 0.35, 0.95]) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(7, -12, 16, -13);
    ctx.quadraticCurveTo(9, -5, 3, 2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#e0a81c';
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawAcorn(ctx, acorn, time) {
  ctx.save();
  ctx.translate(acorn.x, acorn.y);
  ctx.rotate(acorn.ang);
  ctx.fillStyle = 'rgba(255,160,60,0.35)';
  ctx.beginPath(); ctx.arc(-14, 0, 9 + Math.sin(time * 22) * 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b06a2c';
  ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a1e';
  ctx.beginPath(); ctx.ellipse(7, 0, 6, 8.6, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  ctx.strokeStyle = '#5a3410'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(11, 0); ctx.quadraticCurveTo(16, -3, 18, -7); ctx.stroke();
  ctx.restore();
}

// ----------------------------------------------------------------- karts ----
export function drawKart(ctx, kart, time) {
  const look = kart.look;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 9, 27, 15, kart.ang, 0, Math.PI * 2); ctx.fill();

  if (kart.starTime > 0) {
    const pulse = 34 + Math.sin(time * 14) * 5;
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, pulse + 16);
    glow.addColorStop(0, 'rgba(255,220,90,0.75)');
    glow.addColorStop(1, 'rgba(255,220,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, pulse + 16, 0, Math.PI * 2); ctx.fill();
  }

  ctx.rotate(kart.ang);
  // Boost flames.
  if (kart.boostTime > 0 || kart.starTime > 0) {
    const fl = 26 + Math.random() * 16;
    const grad = ctx.createLinearGradient(-20, 0, -20 - fl, 0);
    grad.addColorStop(0, 'rgba(255,240,170,0.95)');
    grad.addColorStop(0.45, 'rgba(255,150,50,0.85)');
    grad.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = grad;
    for (const oy of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(-19, oy - 5); ctx.lineTo(-20 - fl, oy); ctx.lineTo(-19, oy + 5);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair turns with steering).
  ctx.fillStyle = '#1c1f26';
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer);
    roundRect(ctx, -8, -4.6, 16, 9.2, 4); ctx.fill();
    ctx.fillStyle = '#3a3f4a'; roundRect(ctx, -8, -4.6, 16, 3, 1.5); ctx.fill();
    ctx.fillStyle = '#1c1f26';
    ctx.restore();
  };
  wheel(15, -17, kart.steerVis * 0.42);
  wheel(15, 17, kart.steerVis * 0.42);
  wheel(-15, -18, 0);
  wheel(-15, 18, 0);

  // Body: nose cone, side pods, seat back and rear wing.
  ctx.fillStyle = shade(look.body, 0.78);
  roundRect(ctx, -22, -15, 46, 30, 11); ctx.fill();
  const bodyGrad = ctx.createLinearGradient(0, -15, 0, 15);
  bodyGrad.addColorStop(0, shade(look.body, 1.22));
  bodyGrad.addColorStop(0.5, look.body);
  bodyGrad.addColorStop(1, shade(look.body, 0.82));
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, -21, -14, 45, 28, 10); ctx.fill();
  ctx.fillStyle = shade(look.body, 1.3);
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(9, -8); ctx.lineTo(9, 8);
  ctx.closePath(); ctx.fill();
  // Racing stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-20, -3, 40, 6);
  // Seat and driver.
  ctx.fillStyle = '#2b2f38';
  roundRect(ctx, -14, -10, 17, 20, 6); ctx.fill();
  ctx.fillStyle = look.suit;
  ctx.beginPath(); ctx.ellipse(-4, 0, 9.5, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = look.suit; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -8); ctx.lineTo(7, -6 + kart.steerVis * 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 8); ctx.lineTo(7, 6 + kart.steerVis * 3); ctx.stroke();
  ctx.strokeStyle = '#22252d'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(8, kart.steerVis * 3, 6.5, 0, Math.PI * 2); ctx.stroke();
  // Helmet with visor and stripe.
  ctx.fillStyle = look.body;
  ctx.beginPath(); ctx.arc(-4, 0, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-12.4, -2.2, 16.8, 4.4);
  ctx.fillStyle = '#20303f';
  ctx.beginPath(); ctx.ellipse(1.5, 0, 4.6, 6.4, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  // Rear wing + exhausts.
  ctx.fillStyle = shade(look.body, 0.7);
  roundRect(ctx, -27, -17, 7, 34, 3); ctx.fill();
  ctx.fillStyle = '#8b93a1';
  ctx.fillRect(-24, -10.5, 5, 5);
  ctx.fillRect(-24, 5.5, 5, 5);
  ctx.restore();

  // Bubble shield.
  if (kart.shieldTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(140,220,255,0.20)';
    ctx.strokeStyle = 'rgba(190,240,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, 36 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(0, 0, 31, -2.4, -1.4); ctx.stroke();
    ctx.restore();
  }
  // Name tag for rivals, marker arrow for the player.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 4) * 3;
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(90,50,0,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -44 + bob); ctx.lineTo(-9, -58 + bob); ctx.lineTo(9, -58 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.font = '700 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,26,18,0.55)';
    const w = ctx.measureText(kart.look.name).width + 14;
    roundRect(ctx, -w / 2, -52, w, 19, 9); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(kart.look.name, 0, -38);
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a * (p.alpha ?? 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.grow ? 1 + (1 - a) * 1.6 : 1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------- HUD ----
export function drawHUD(ctx, game) {
  const p = game.player;
  ctx.textBaseline = 'alphabetic';

  // Position + lap, top left.
  ctx.save();
  ctx.fillStyle = 'rgba(18,28,16,0.62)';
  roundRect(ctx, 22, 20, 208, 96, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 52px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(ordinal(p.position), 38, 78);
  ctx.fillStyle = '#fff';
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.fillText(`/ ${game.karts.length}`, 132, 78);
  ctx.font = '700 17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe8c0';
  const lapShown = Math.min(p.lap, game.track.def.laps);
  ctx.fillText(p.finished ? 'FINISHED' : `LAP ${lapShown} / ${game.track.def.laps}`, 38, 104);
  ctx.restore();

  // Race clock + best lap, top centre.
  ctx.save();
  ctx.fillStyle = 'rgba(18,28,16,0.62)';
  roundRect(ctx, VIEW_W / 2 - 118, 20, 236, 62, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '800 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmtTime(game.raceTime), VIEW_W / 2, 56);
  ctx.font = '600 14px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe8c0';
  ctx.fillText(game.bestLap ? `best lap ${fmtTime(game.bestLap)}` : game.track.def.name, VIEW_W / 2, 76);
  ctx.restore();

  drawMinimap(ctx, game);
  drawSpeedo(ctx, game);
  drawItemSlot(ctx, game);

  // Drift charge bar under the kart's screen position.
  if (p.drifting) {
    const x = VIEW_W / 2 - 55, y = VIEW_H / 2 + 64;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, x, y, 110, 12, 6); ctx.fill();
    const frac = Math.min(1, p.driftCharge / 1.35);
    ctx.fillStyle = p.driftCharge > 1.35 ? '#ff9f1c' : p.driftCharge > 0.55 ? '#38bdf8' : '#e2e8f0';
    if (frac > 0) { roundRect(ctx, x + 2, y + 2, 106 * frac, 8, 4); ctx.fill(); }
  }

  if (game.banner && game.time < game.banner.until) {
    const left = game.banner.until - game.time;
    ctx.save();
    ctx.globalAlpha = Math.min(1, left * 2.2);
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(60,32,0,0.75)';
    ctx.strokeText(game.banner.text, VIEW_W / 2, 190);
    ctx.fillStyle = game.banner.colour || '#ffd23e';
    ctx.fillText(game.banner.text, VIEW_W / 2, 190);
    ctx.restore();
  }

  if (p.wrongWay && game.state === 'race') {
    ctx.save();
    ctx.font = '900 40px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = Math.floor(game.time * 3) % 2 ? '#ff5a4e' : '#ffd23e';
    ctx.fillText('WRONG WAY!', VIEW_W / 2, 250);
    ctx.restore();
  }
}

function drawMinimap(ctx, game) {
  const { track } = game;
  const box = { x: VIEW_W - 236, y: 20, w: 214, h: 168 };
  ctx.save();
  ctx.fillStyle = 'rgba(18,28,16,0.62)';
  roundRect(ctx, box.x, box.y, box.w, box.h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.6; ctx.stroke();
  if (!game.mapBounds) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const s of track.samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    }
    game.mapBounds = { minX, maxX, minY, maxY };
  }
  const b = game.mapBounds;
  const scale = Math.min((box.w - 26) / (b.maxX - b.minX), (box.h - 26) / (b.maxY - b.minY));
  const ox = box.x + box.w / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = box.y + box.h / 2 - ((b.minY + b.maxY) / 2) * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const x = ox + s.x * scale, y = oy + s.y * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  for (const kart of game.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.look.body;
    ctx.beginPath(); ctx.arc(ox + kart.x * scale, oy + kart.y * scale, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const p = game.player;
  ctx.fillStyle = '#ffd23e';
  ctx.strokeStyle = '#7a3b12'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox + p.x * scale, oy + p.y * scale, 6.4, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawSpeedo(ctx, game) {
  const p = game.player;
  const kmh = Math.round(Math.abs(p.speed) * 0.42);
  ctx.save();
  ctx.fillStyle = 'rgba(18,28,16,0.62)';
  roundRect(ctx, VIEW_W - 216, VIEW_H - 104, 194, 84, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = p.boostTime > 0 ? '#ffb703' : '#fff';
  ctx.font = '900 46px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 92, VIEW_H - 48);
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe8c0';
  ctx.textAlign = 'left';
  ctx.fillText('km/h', VIEW_W - 84, VIEW_H - 48);
  ctx.restore();
}

function drawItemSlot(ctx, game) {
  const p = game.player;
  const x = 24, y = VIEW_H - 118, s = 96;
  ctx.save();
  ctx.fillStyle = 'rgba(18,28,16,0.62)';
  roundRect(ctx, x, y, s, s, 16); ctx.fill();
  ctx.strokeStyle = p.item ? '#ffd23e' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = p.item ? 3 : 1.6; ctx.stroke();
  if (p.item) {
    drawItemIcon(ctx, p.item, x + s / 2, y + s / 2 - 6, 30, game.time);
    ctx.fillStyle = '#fff';
    ctx.font = '700 13.5px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ITEMS[p.item].label, x + s / 2, y + s - 9);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', x + s / 2, y + s / 2 + 4);
    ctx.font = '600 12px "Trebuchet MS", sans-serif';
    ctx.fillText('grab a box', x + s / 2, y + s - 11);
  }
  ctx.restore();
}

export function drawItemIcon(ctx, item, x, y, r, time = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (item === 'boost') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#e64533';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.2, r * 0.35, r * 0.75);
    ctx.quadraticCurveTo(r * 0.1, r * 1.0, -r * 0.25, r * 0.8);
    ctx.quadraticCurveTo(-r * 0.8, r * 0.1, 0, -r * 0.85);
    ctx.fill();
    ctx.fillStyle = '#ff8a5c';
    ctx.beginPath(); ctx.ellipse(-r * 0.22, 0, r * 0.2, r * 0.5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2f9e44'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.85); ctx.quadraticCurveTo(r * 0.25, -r * 1.15, r * 0.55, -r * 1.05); ctx.stroke();
  } else if (item === 'peel') {
    ctx.fillStyle = '#f7d038';
    for (const a of [-0.9, -0.3, 0.35, 0.95]) {
      ctx.save(); ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.42, -r * 0.72, r * 0.95, -r * 0.78);
      ctx.quadraticCurveTo(r * 0.55, -r * 0.3, r * 0.18, r * 0.12);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#e0a81c';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.27, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(140,220,255,0.35)';
    ctx.strokeStyle = '#bdeaff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, -2.5, -1.5); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(r * 0.35, r * 0.3, r * 0.12, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'acorn') {
    ctx.rotate(-0.4);
    ctx.fillStyle = '#b06a2c';
    ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 0.62, r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a1e';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.48, r * 0.68, r * 0.4, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a3410'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.quadraticCurveTo(r * 0.2, -r * 1.05, r * 0.45, -r * 1.0); ctx.stroke();
  } else if (item === 'star') {
    ctx.rotate(Math.sin(time * 4) * 0.18);
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#e09f00'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const rad = i % 2 ? r * 0.48 : r * 0.95;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a00';
    ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.08, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.2, -r * 0.08, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.26, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- screens ----
export function drawTitle(ctx, game) {
  const t = game.time;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#8fd0f2');
  grad.addColorStop(0.55, '#cdeffd');
  grad.addColorStop(0.56, '#69b455');
  grad.addColorStop(1, '#4c8a3c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun and drifting clouds.
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(1120, 104, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,226,122,0.35)';
  ctx.beginPath(); ctx.arc(1120, 104, 78, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 310 + t * (9 + i * 3)) % (VIEW_W + 260)) - 130;
    const cy = 62 + i * 34;
    for (const [ox, oy, r] of [[0, 0, 34], [36, 6, 26], [-36, 8, 24]]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Rolling hills and a ribbon of road with karts parading past.
  ctx.fillStyle = '#5aa348';
  ctx.beginPath();
  ctx.moveTo(0, 430);
  for (let x = 0; x <= VIEW_W; x += 40) ctx.lineTo(x, 430 - Math.sin(x * 0.006 + 1.2) * 42);
  ctx.lineTo(VIEW_W, VIEW_H); ctx.lineTo(0, VIEW_H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5b5f6b';
  ctx.lineWidth = 96;
  ctx.beginPath();
  ctx.moveTo(-80, 660);
  ctx.bezierCurveTo(340, 560, 760, 700, 1360, 590);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,200,0.8)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]);
  ctx.beginPath();
  ctx.moveTo(-80, 660);
  ctx.bezierCurveTo(340, 560, 760, 700, 1360, 590);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 4; i++) {
    const prog = ((t * 0.055 + i * 0.23) % 1.25) - 0.12;
    const x = -80 + prog * 1440;
    const y = 660 - Math.sin(prog * Math.PI) * 46 + (i % 2) * 34 - 16;
    const fake = {
      x, y, ang: -0.06 + Math.cos(prog * Math.PI) * 0.1, steerVis: 0,
      boostTime: i === 0 ? 1 : 0, starTime: 0, shieldTime: 0, isPlayer: i === 0,
      look: game.karts[i].look,
    };
    drawKart(ctx, fake, t);
  }

  // Title block.
  ctx.textAlign = 'center';
  ctx.font = '900 96px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(90,40,0,0.55)';
  ctx.strokeText('SUNPETAL', VIEW_W / 2, 168);
  ctx.fillStyle = '#fff7dd';
  ctx.fillText('SUNPETAL', VIEW_W / 2, 168);
  ctx.font = '900 64px "Trebuchet MS", sans-serif';
  ctx.strokeText('GRAND PRIX', VIEW_W / 2, 238);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 238);
  ctx.font = '700 23px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#274d1d';
  ctx.fillText('Eight karts · three cups · one very smug trophy', VIEW_W / 2, 284);

  // Track select cards.
  game.trackCards = [];
  game.tracks.forEach((def, i) => {
    const w = 330, h = 128;
    const x = VIEW_W / 2 - (w * 3 + 36) / 2 + i * (w + 18);
    const y = 322;
    const selected = game.selectedTrack === i;
    ctx.fillStyle = selected ? 'rgba(255,247,221,0.97)' : 'rgba(255,255,255,0.82)';
    roundRect(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = selected ? '#e09f00' : 'rgba(60,90,50,0.4)';
    ctx.lineWidth = selected ? 4.5 : 2; ctx.stroke();
    ctx.fillStyle = '#7a3b12';
    ctx.font = '900 25px "Trebuchet MS", sans-serif';
    ctx.fillText(`${i + 1}. ${def.name}`, x + w / 2, y + 40);
    ctx.fillStyle = '#4a5a42';
    ctx.font = '600 16.5px "Trebuchet MS", sans-serif';
    ctx.fillText(def.tagline, x + w / 2, y + 68);
    ctx.fillText(`${def.laps} laps · ${game.karts.length} racers`, x + w / 2, y + 94);
    if (game.cupPoints[i] != null) {
      ctx.fillStyle = '#b45309';
      ctx.font = '800 16px "Trebuchet MS", sans-serif';
      ctx.fillText(`cup points so far: ${game.cupPoints[i]}`, x + w / 2, y + 116);
    }
    game.trackCards.push({ x, y, w, h, index: i });
  });

  const pulse = 1 + Math.sin(t * 4) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, 512);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e64533';
  roundRect(ctx, -196, -34, 392, 68, 34); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 31px "Trebuchet MS", sans-serif';
  ctx.fillText('START RACE  ⏎', 0, 11);
  ctx.restore();
  game.startButton = { x: VIEW_W / 2 - 196, y: 478, w: 392, h: 68 };

  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.font = '600 17.5px "Trebuchet MS", sans-serif';
  ctx.fillText('Arrows / WASD drive · Shift or Space drift for boost · E or Ctrl use item · M mute · P pause', VIEW_W / 2, 706);
}

export function drawCountdown(ctx, game) {
  const n = Math.ceil(game.countdown);
  ctx.save();
  ctx.textAlign = 'center';
  if (game.countdown > 0) {
    // Start lights.
    const lit = 4 - n;
    ctx.fillStyle = 'rgba(18,28,16,0.72)';
    roundRect(ctx, VIEW_W / 2 - 128, 96, 256, 76, 16); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? '#ff5a4e' : '#4a4f57';
      ctx.beginPath(); ctx.arc(VIEW_W / 2 - 72 + i * 72, 134, 26, 0, Math.PI * 2); ctx.fill();
      if (i < lit) {
        ctx.fillStyle = 'rgba(255,120,100,0.35)';
        ctx.beginPath(); ctx.arc(VIEW_W / 2 - 72 + i * 72, 134, 36, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.font = '900 120px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(60,32,0,0.7)';
    ctx.strokeText(String(n), VIEW_W / 2, 330);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(String(n), VIEW_W / 2, 330);
    ctx.font = '700 21px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('Hold GAS at the last beep for a rocket start!', VIEW_W / 2, 378);
  }
  ctx.restore();
}

export function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(16,26,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const panel = { x: VIEW_W / 2 - 330, y: 66, w: 660, h: 560 };
  ctx.save();
  ctx.fillStyle = 'rgba(253,246,227,0.98)';
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 22); ctx.fill();
  ctx.strokeStyle = '#c98a2d'; ctx.lineWidth = 4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a3b12';
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  const place = game.player.position;
  ctx.fillText(place === 1 ? '🏆 YOU WIN!' : `You finished ${ordinal(place)}`, VIEW_W / 2, panel.y + 62);
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#6b5a3e';
  ctx.fillText(`${game.track.def.name} · your time ${fmtTime(game.player.finishTime || game.raceTime)}${game.bestLap ? ` · best lap ${fmtTime(game.bestLap)}` : ''}`, VIEW_W / 2, panel.y + 94);

  const rows = [...game.karts].sort((a, b) => a.position - b.position);
  rows.forEach((kart, i) => {
    const y = panel.y + 132 + i * 44;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.4)';
      roundRect(ctx, panel.x + 26, y - 27, panel.w - 52, 38, 10); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7a3b12';
    ctx.font = '900 24px "Trebuchet MS", sans-serif';
    ctx.fillText(ordinal(kart.position), panel.x + 48, y);
    // Kart colour chip.
    ctx.fillStyle = kart.look.body;
    roundRect(ctx, panel.x + 118, y - 21, 34, 22, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#33302a';
    ctx.font = kart.isPlayer ? '900 23px "Trebuchet MS", sans-serif' : '700 23px "Trebuchet MS", sans-serif';
    ctx.fillText(kart.look.name, panel.x + 168, y);
    ctx.textAlign = 'right';
    ctx.font = '700 20px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#6b5a3e';
    const pts = game.pointsFor(kart.position);
    ctx.fillText(kart.finished ? fmtTime(kart.finishTime) : 'still racing…', panel.x + panel.w - 132, y);
    ctx.fillStyle = '#b45309';
    ctx.font = '900 21px "Trebuchet MS", sans-serif';
    ctx.fillText(`+${pts} pts`, panel.x + panel.w - 44, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a3b12';
  ctx.font = '800 21px "Trebuchet MS", sans-serif';
  const total = game.cupPoints.reduce((a, b) => a + (b || 0), 0);
  ctx.fillText(`Cup points total: ${total}`, VIEW_W / 2, panel.y + panel.h - 74);
  const pulse = 1 + Math.sin(game.time * 4) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, panel.y + panel.h - 38);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e64533';
  roundRect(ctx, -210, -26, 420, 52, 26); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 23px "Trebuchet MS", sans-serif';
  ctx.fillText(game.selectedTrack < game.tracks.length - 1 ? 'NEXT TRACK  ⏎' : 'BACK TO MENU  ⏎', 0, 8);
  ctx.restore();
  game.resultsButton = { x: VIEW_W / 2 - 210, y: panel.y + panel.h - 64, w: 420, h: 52 };
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(16,26,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7dd';
  ctx.font = '900 64px "Trebuchet MS", sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 330);
  ctx.font = '700 22px "Trebuchet MS", sans-serif';
  ctx.fillText('P or Esc to resume · R restart race · Q quit to menu', VIEW_W / 2, 380);
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function fmtTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
