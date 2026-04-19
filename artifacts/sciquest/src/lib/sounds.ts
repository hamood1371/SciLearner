// ─── AudioContext singleton ───────────────────────────────────────────────────
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// ─── Mute helpers ─────────────────────────────────────────────────────────────
const MUTE_KEY = "sciquest_muted";

export function isMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === "1";
}

export function setMuted(muted: boolean): void {
  localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
}

export function toggleMuted(): boolean {
  const next = !isMuted();
  setMuted(next);
  return next;
}

// ─── Internal helper ──────────────────────────────────────────────────────────
function play(fn: (ac: AudioContext) => void): void {
  if (isMuted()) return;
  const ac = getCtx();
  if (!ac) return;
  try { fn(ac); } catch {}
}

// ─── UI Click (very short soft tick) ─────────────────────────────────────────
export function playClick(): void {
  play(ac => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.connect(g); g.connect(ac.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(1200, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(900, ac.currentTime + 0.04);
    g.gain.setValueAtTime(0, ac.currentTime);
    g.gain.linearRampToValueAtTime(0.06, ac.currentTime + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.05);
    osc.start(ac.currentTime); osc.stop(ac.currentTime + 0.06);
  });
}

// ─── Navigation whoosh ────────────────────────────────────────────────────────
export function playNavigate(): void {
  play(ac => {
    const now = ac.currentTime;
    const osc1 = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const gain = ac.createGain();
    osc1.connect(gain); osc2.connect(gain); gain.connect(ac.destination);
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(440, now);
    osc1.frequency.exponentialRampToValueAtTime(660, now + 0.12);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(550, now + 0.06);
    osc2.frequency.exponentialRampToValueAtTime(880, now + 0.18);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc1.start(now); osc1.stop(now + 0.3);
    osc2.start(now + 0.06); osc2.stop(now + 0.3);
  });
}

// ─── Whoosh (fast nav swish) ──────────────────────────────────────────────────
export function playWhoosh(): void {
  play(ac => {
    const now = ac.currentTime;
    const buf = ac.createBuffer(1, ac.sampleRate * 0.15, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bpf = ac.createBiquadFilter();
    bpf.type = "bandpass"; bpf.frequency.value = 1800; bpf.Q.value = 0.5;
    bpf.frequency.exponentialRampToValueAtTime(400, now + 0.15);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(bpf); bpf.connect(g); g.connect(ac.destination);
    src.start(now); src.stop(now + 0.2);
  });
}

// ─── Subject select ───────────────────────────────────────────────────────────
export function playSubject(): void {
  play(ac => {
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain); gain.connect(ac.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.1);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now); osc.stop(now + 0.2);
  });
}

// ─── Correct answer (bright ascending chord) ──────────────────────────────────
export function playCorrect(): void {
  play(ac => {
    const now = ac.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.22, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.28);
      osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.32);
    });
  });
}

// ─── Wrong answer (low buzz) ──────────────────────────────────────────────────
export function playWrong(): void {
  play(ac => {
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.connect(g); g.connect(ac.destination);
    osc.type = "sawtooth"; osc.frequency.value = 210;
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.start(now); osc.stop(now + 0.5);
  });
}

// ─── Timer tick (last 5s warning) ─────────────────────────────────────────────
export function playTick(): void {
  play(ac => {
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.connect(g); g.connect(ac.destination);
    osc.type = "square"; osc.frequency.value = 880;
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.start(now); osc.stop(now + 0.06);
  });
}

// ─── Fanfare (finish / win) ───────────────────────────────────────────────────
export function playFanfare(): void {
  play(ac => {
    const now = ac.currentTime;
    [392, 494, 587, 784, 988].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.28, now + i * 0.13);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.13 + 0.38);
      osc.start(now + i * 0.13); osc.stop(now + i * 0.13 + 0.42);
    });
  });
}

// ─── Eliminated (descending fade) ────────────────────────────────────────────
export function playEliminated(): void {
  play(ac => {
    const now = ac.currentTime;
    [440, 330, 220, 165].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.2, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.25);
      osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.3);
    });
  });
}

// ─── Role reveal (dramatic chord stab) ───────────────────────────────────────
export function playReveal(): void {
  play(ac => {
    const now = ac.currentTime;
    // Deep dramatic chord
    [110, 165, 220, 277].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = i === 0 ? "sawtooth" : "sine";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.18, now + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.start(now + i * 0.02); osc.stop(now + 0.85);
    });
    // High accent
    const osc2 = ac.createOscillator();
    const g2 = ac.createGain();
    osc2.connect(g2); g2.connect(ac.destination);
    osc2.type = "sine"; osc2.frequency.value = 880;
    g2.gain.setValueAtTime(0.12, now + 0.1);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc2.start(now + 0.1); osc2.stop(now + 0.55);
  });
}

// ─── Duel hit ─────────────────────────────────────────────────────────────────
export function playDuelHit(): void {
  play(ac => {
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.connect(g); g.connect(ac.destination);
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.3);
    osc.type = "sawtooth";
    g.gain.setValueAtTime(0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.start(now); osc.stop(now + 0.35);
  });
}

// ─── Player joined (bright two-note chime, ascending) ────────────────────────
export function playJoin(): void {
  play(ac => {
    const now = ac.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.15, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.22);
      osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.25);
    });
  });
}

// ─── Player left (soft two-note chime, descending) ────────────────────────────
export function playLeave(): void {
  play(ac => {
    const now = ac.currentTime;
    [660, 440].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.12, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.22);
      osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.25);
    });
  });
}

// ─── Countdown beep sequence (3-2-1 before game start) ───────────────────────
export function playCountdown(): void {
  play(ac => {
    const now = ac.currentTime;
    // Three short beeps (3, 2, 1) then a higher final tone
    [0, 0.45, 0.9].forEach(offset => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "square"; osc.frequency.value = 660;
      g.gain.setValueAtTime(0.1, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc.start(now + offset); osc.stop(now + offset + 0.14);
    });
    // Final "go!" tone — higher pitch
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.connect(g); g.connect(ac.destination);
    osc.type = "square"; osc.frequency.value = 1047;
    g.gain.setValueAtTime(0.15, now + 1.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.35 + 0.22);
    osc.start(now + 1.35); osc.stop(now + 1.35 + 0.25);
  });
}

// ─── Duel win ─────────────────────────────────────────────────────────────────
export function playDuelWin(): void {
  play(ac => {
    const now = ac.currentTime;
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.type = "sine"; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.3, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.5);
      osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.55);
    });
  });
}
