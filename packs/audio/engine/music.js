import { playRecipe } from './synth.js';

const lerp = (a, b, t) => a + (b - a) * t;

function fadeAt(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i][0]) {
      const [t0, g0] = points[i - 1], [t1, g1] = points[i];
      return lerp(g0, g1, (t - t0) / (t1 - t0 || 1));
    }
  }
  return points[points.length - 1][1];
}

/**
 * Adaptive layered loop. One input: tension 0..1. Each layer has a fade curve over tension,
 * and tempo also follows tension. A lookahead timer schedules notes on the audio clock.
 */
export function createMusic(ctx, out, rng) {
  const LOOKAHEAD = 0.14, TICK_MS = 25;
  let song = null, timer = null, layers = [];
  let step = 0, nextTime = 0, tension = 0, target = 0, floor = 0, floorUntil = 0;

  const noteFreq = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const degreeMidi = (deg, octave) => {
    const n = song.scale.length;
    const o = Math.floor(deg / n), i = ((deg % n) + n) % n;
    return song.root + song.scale[i] + 12 * (o + octave);
  };
  const bpm = () => lerp(song.bpm[0], song.bpm[1], tension);
  const stepLen = () => 60 / bpm() / 4;

  function scheduleStep(time) {
    const stepInBar = step % 16;
    const bar = Math.floor(step / 16);
    const chordRoot = song.progression[bar % song.progression.length];
    for (const L of layers) {
      if (L.gainNode.gain.value < 0.01 && fadeAt(L.def.fade, tension) < 0.01) continue;
      if (L.def.kind === 'pad') {
        if (stepInBar !== 0) continue;
        const dur = stepLen() * 16;
        for (const deg of L.def.chord) {
          playRecipe(ctx, L.gainNode, { layers: L.def.voice }, {
            when: time, rng, gain: L.def.velocity ?? 1,
            freq: noteFreq(degreeMidi(chordRoot + deg, L.def.octave ?? 0)), dur,
          });
        }
      } else {
        const cell = L.def.pattern[stepInBar];
        if (cell === null || cell === undefined) continue;
        const hit = typeof cell === 'object' ? cell : { d: cell };
        const deg = typeof hit.d === 'number' ? chordRoot + hit.d : chordRoot;
        playRecipe(ctx, L.gainNode, { layers: L.def.voice }, {
          when: time, rng, gain: (hit.v ?? 1) * (L.def.velocity ?? 1),
          freq: noteFreq(degreeMidi(L.def.drum ? 0 : deg, L.def.octave ?? 0)), dur: stepLen() * (L.def.length ?? 1),
        });
      }
    }
  }

  function tick() {
    const now = ctx.currentTime;
    const goal = Math.max(target, now < floorUntil ? floor : 0);
    // Rises fast so the player feels the danger at once, falls slowly so it doesn't flicker.
    const dt = TICK_MS / 1000;
    tension = goal > tension ? Math.min(goal, tension + song.riseRate * dt) : Math.max(goal, tension - song.fallRate * dt);
    for (const L of layers) L.gainNode.gain.setTargetAtTime(fadeAt(L.def.fade, tension) * (L.def.gain ?? 1), now, 0.35);
    while (nextTime < now + LOOKAHEAD) {
      scheduleStep(nextTime);
      nextTime += stepLen();
      step++;
    }
  }

  return {
    start(def) {
      this.stop();
      song = { riseRate: 0.6, fallRate: 0.08, ...def };
      layers = def.layers.map((d) => {
        const gainNode = ctx.createGain();
        gainNode.gain.value = 0;
        gainNode.connect(out);
        return { def: d, gainNode };
      });
      step = 0; nextTime = ctx.currentTime + 0.1; tension = target;
      timer = setInterval(tick, TICK_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      for (const L of layers) {
        L.gainNode.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        setTimeout(() => L.gainNode.disconnect(), 1200);
      }
      layers = []; song = null;
    },
    setTension(t) { target = Math.min(1, Math.max(0, t)); },
    raiseTension(f, holdSec) { floor = Math.max(f, floor); floorUntil = ctx.currentTime + holdSec; },
    get tension() { return tension; },
    get playing() { return !!song; },
  };
}
