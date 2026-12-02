import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { PROJECT_ROOT } from '../src/utils/config.js';
import { writeJsonAtomic } from '../src/utils/fileManager.js';
import { MusicLicenseEntry } from '../src/video/addMusic.js';
import { getFfmpegPath } from '../src/video/ffmpegResolver.js';

const execFileAsync = promisify(execFile);

const SAMPLE_RATE = 44100;
const DURATION_SEC = 36;
const TOTAL_SAMPLES = SAMPLE_RATE * DURATION_SEC;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface TrackSpec {
  filename: string;
  title: string;
  bpm: number;
  chords: number[][]; // 4-bar chord progression in MIDI notes
  arpPattern: number[]; // indices into chord or octave offsets
  style: 'uplifting' | 'tech' | 'corporate' | 'news' | 'lofi';
}

const TRACK_SPECS: TrackSpec[] = [
  {
    filename: '01-uplifting-campus-morning.mp3',
    title: 'Uplifting Campus Morning',
    bpm: 105,
    chords: [
      [60, 64, 67, 71], // Cmaj7
      [55, 59, 62, 67], // G
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
    ],
    arpPattern: [0, 1, 2, 3, 2, 1, 3, 2],
    style: 'uplifting',
  },
  {
    filename: '02-tech-horizon-pulse.mp3',
    title: 'Tech Horizon Pulse',
    bpm: 114,
    chords: [
      [57, 60, 64, 69], // Am
      [53, 57, 60, 65], // F
      [60, 64, 67, 72], // C
      [55, 59, 62, 67], // G
    ],
    arpPattern: [0, 2, 1, 3, 0, 2, 3, 1],
    style: 'tech',
  },
  {
    filename: '03-executive-focus-groove.mp3',
    title: 'Executive Focus Groove',
    bpm: 98,
    chords: [
      [62, 65, 69, 72], // Dm7
      [55, 59, 62, 65], // G7
      [60, 64, 67, 71], // Cmaj7
      [57, 61, 64, 67], // A7
    ],
    arpPattern: [0, 1, 3, 2, 1, 2, 3, 0],
    style: 'corporate',
  },
  {
    filename: '04-breaking-news-momentum.mp3',
    title: 'Breaking News Momentum',
    bpm: 120,
    chords: [
      [52, 55, 59, 64], // Em
      [60, 64, 67, 72], // C
      [50, 54, 57, 62], // D
      [52, 55, 59, 64], // Em
    ],
    arpPattern: [0, 0, 2, 1, 3, 2, 1, 2],
    style: 'news',
  },
  {
    filename: '05-lofi-study-motivation.mp3',
    title: 'Lo-Fi Study Motivation',
    bpm: 88,
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 59, 62], // Em7
      [50, 53, 57, 60], // Dm7
      [60, 64, 67, 71], // Cmaj7
    ],
    arpPattern: [0, 2, 3, 1, 2, 0, 1, 3],
    style: 'lofi',
  },
  {
    filename: '06-bright-future-arp.mp3',
    title: 'Bright Future Arpeggio',
    bpm: 110,
    chords: [
      [55, 59, 62, 67], // G
      [54, 57, 62, 66], // D/F#
      [52, 55, 59, 62], // Em7
      [48, 55, 60, 62], // Cadd9
    ],
    arpPattern: [0, 1, 2, 3, 0, 2, 1, 3],
    style: 'uplifting',
  },
  {
    filename: '07-corporate-summit-ambience.mp3',
    title: 'Corporate Summit Ambience',
    bpm: 102,
    chords: [
      [51, 55, 58, 62], // Ebmaj7
      [58, 62, 65, 70], // Bb
      [48, 51, 55, 58], // Cm7
      [56, 60, 63, 67], // Abmaj7
    ],
    arpPattern: [0, 2, 1, 3, 2, 1, 3, 0],
    style: 'corporate',
  },
  {
    filename: '08-inspired-journey-cinematic.mp3',
    title: 'Inspired Journey Cinematic',
    bpm: 96,
    chords: [
      [62, 66, 69, 73], // Dmaj7
      [57, 61, 64, 69], // A
      [59, 62, 66, 69], // Bm7
      [55, 59, 62, 66], // Gmaj7
    ],
    arpPattern: [0, 1, 2, 3, 3, 2, 1, 0],
    style: 'uplifting',
  },
];

function synthesizeTrackBuffer(spec: TrackSpec): { left: Float32Array; right: Float32Array } {
  const left = new Float32Array(TOTAL_SAMPLES);
  const right = new Float32Array(TOTAL_SAMPLES);

  const beatSec = 60 / spec.bpm;
  const barSec = beatSec * 4;
  const eighthSec = beatSec / 2;

  // Deterministic pseudo-random for crisp hi-hat / shaker texture
  let rngState = 1234567;
  const nextRand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return (rngState / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const t = i / SAMPLE_RATE;
    const barIdx = Math.floor(t / barSec) % spec.chords.length;
    const barTime = t % barSec;
    const beatInBar = barTime / beatSec;
    const beatFrac = beatInBar % 1;
    const eighthIdx = Math.floor(barTime / eighthSec) % 8;
    const eighthFrac = (barTime % eighthSec) / eighthSec;

    const chord = spec.chords[barIdx];

    // 1. Warm Electric Piano / Rhodes Pad with soft bar attack & gentle sidechain pump
    const barAttack = Math.min(1, barTime / 0.08);
    const barDecay = Math.exp(-barTime * 0.45);
    const sidechain = 0.68 + 0.32 * Math.min(1, beatFrac * 2.2);
    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const f = midiToFreq(chord[n]);
      const pan = 0.35 + (n / (chord.length - 1)) * 0.3;
      const tone =
        Math.sin(2 * Math.PI * f * t) * 0.65 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.22 * Math.exp(-barTime * 1.4) +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.08 * Math.exp(-barTime * 2.5);
      padL += tone * (1 - pan);
      padR += tone * pan;
    }
    const padGain = 0.14 * barAttack * (0.45 + 0.55 * barDecay) * sidechain;
    padL *= padGain;
    padR *= padGain;

    // 2. Deep Warm Sub-Bass on chord root (one octave below)
    const bassFreq = midiToFreq(chord[0] - 12);
    const bassEnv = Math.min(1, barTime / 0.03) * (0.5 + 0.5 * Math.exp(-beatFrac * 1.8));
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.8 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.2) *
      0.22 *
      bassEnv;

    // 3. Melodic Pluck / Marimba Arpeggio on 8th notes
    const arpNoteIdx = spec.arpPattern[eighthIdx] % chord.length;
    const arpMidi = chord[arpNoteIdx] + (eighthIdx % 4 === 3 ? 12 : 0);
    const arpFreq = midiToFreq(arpMidi);
    const arpDecayRate = spec.style === 'news' ? 11 : spec.style === 'lofi' ? 6 : 8.5;
    const arpEnv =
      Math.min(1, (eighthFrac * eighthSec) / 0.008) *
      Math.exp(-eighthFrac * eighthSec * arpDecayRate);
    const arpTone =
      Math.sin(2 * Math.PI * arpFreq * t) * 0.72 +
      Math.sin(2 * Math.PI * arpFreq * 2 * t) * 0.28 * Math.exp(-eighthFrac * 4);
    const arpPan = 0.5 + 0.28 * Math.sin(eighthIdx * 1.3);
    const arpGain = spec.style === 'lofi' ? 0.11 : 0.15;
    const arpL = arpTone * arpEnv * arpGain * (1 - arpPan);
    const arpR = arpTone * arpEnv * arpGain * arpPan;

    // 4. Clean Soft Kick (on beats 0 and 2, plus subtle syncopation for tech/news)
    let kick = 0;
    const isKickBeat =
      Math.floor(beatInBar) === 0 ||
      Math.floor(beatInBar) === 2 ||
      ((spec.style === 'news' || spec.style === 'tech') && eighthIdx === 5);
    if (isKickBeat) {
      const kt = spec.style === 'news' && eighthIdx === 5 ? eighthFrac * eighthSec : beatFrac * beatSec;
      if (kt < 0.18) {
        const pitchSweep = 52 + 95 * Math.exp(-kt * 38);
        kick = Math.sin(2 * Math.PI * pitchSweep * kt) * Math.exp(-kt * 18) * 0.28;
      }
    }

    // 5. Crisp Soft Shaker / Hi-Hat on off-beats
    const noise = nextRand();
    const hatTime = eighthFrac * eighthSec;
    const hatAmp = eighthIdx % 2 === 1 ? 0.055 : 0.022;
    const hat = noise * Math.exp(-hatTime * 42) * hatAmp;

    // Combine with soft master saturation
    const rawL = padL + bass + arpL + kick + hat * 0.85;
    const rawR = padR + bass + arpR + kick + hat * 1.0;

    left[i] = Math.tanh(rawL * 1.1);
    right[i] = Math.tanh(rawR * 1.1);
  }

  // Add subtle stereo delay/reverb tail (~180ms & ~270ms) for lushness
  const delayL = Math.floor(SAMPLE_RATE * 0.18);
  const delayR = Math.floor(SAMPLE_RATE * 0.27);
  for (let i = Math.max(delayL, delayR); i < TOTAL_SAMPLES; i++) {
    left[i] = Math.tanh(left[i] + right[i - delayL] * 0.16);
    right[i] = Math.tanh(right[i] + left[i - delayR] * 0.16);
  }

  return { left, right };
}

function writeWavStereo16(filePath: string, left: Float32Array, right: Float32Array): void {
  const numSamples = left.length;
  const dataSize = numSamples * 4; // 2 channels * 2 bytes
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM
  buf.writeUInt16LE(1, 20); // Linear PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    buf.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, buf);
}

async function generateMusicLibrary(): Promise<void> {
  const musicDir = path.join(PROJECT_ROOT, 'assets', 'music');
  fs.mkdirSync(musicDir, { recursive: true });
  const ffmpeg = getFfmpegPath();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-music-'));

  // Remove the old raw sine pad if present
  const oldRaw = path.join(musicDir, 'college-arena-ambient-01.wav');
  if (fs.existsSync(oldRaw)) {
    fs.unlinkSync(oldRaw);
  }

  const licenses: MusicLicenseEntry[] = [];

  for (const spec of TRACK_SPECS) {
    const wavPath = path.join(tmpDir, `${spec.filename}.wav`);
    const mp3Path = path.join(musicDir, spec.filename);
    const { left, right } = synthesizeTrackBuffer(spec);
    writeWavStereo16(wavPath, left, right);

    await execFileAsync(ffmpeg, [
      '-y',
      '-i',
      wavPath,
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '192k',
      mp3Path,
    ]);

    licenses.push({
      filename: spec.filename,
      title: spec.title,
      artist: 'College Arena Original Studio Synthesis',
      license: 'CC0 1.0 Universal (Original Synthesis)',
      source_url: 'local://synthesized-studio',
    });
    console.log(`Generated music track: ${spec.filename}`);
  }

  writeJsonAtomic(path.join(musicDir, 'licenses.json'), licenses);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

interface WallpaperSpec {
  filename: string;
  bg1: string;
  bg2: string;
  bg3: string;
  accent1: string;
  accent2: string;
  gridColor: string;
  motif: 'perspective' | 'arches' | 'skyline' | 'waves' | 'orbs' | 'hex' | 'beams';
}

const WALLPAPER_SPECS: WallpaperSpec[] = [
  {
    filename: '01-btech-perspective-grid.png',
    bg1: '#040B1A',
    bg2: '#0B1D42',
    bg3: '#061128',
    accent1: '#2563EB',
    accent2: '#FACC15',
    gridColor: '#38BDF8',
    motif: 'perspective',
  },
  {
    filename: '02-btech-circuit-hex.png',
    bg1: '#050D21',
    bg2: '#0E2454',
    bg3: '#07132E',
    accent1: '#3B82F6',
    accent2: '#38BDF8',
    gridColor: '#60A5FA',
    motif: 'hex',
  },
  {
    filename: '03-mba-corporate-skyline.png',
    bg1: '#051120',
    bg2: '#0B273D',
    bg3: '#061726',
    accent1: '#0D9488',
    accent2: '#F59E0B',
    gridColor: '#2DD4BF',
    motif: 'skyline',
  },
  {
    filename: '04-mba-executive-arches.png',
    bg1: '#071426',
    bg2: '#0E2C3E',
    bg3: '#05121E',
    accent1: '#14B8A6',
    accent2: '#FBBF24',
    gridColor: '#5EEAD4',
    motif: 'arches',
  },
  {
    filename: '05-news-broadcast-waves.png',
    bg1: '#080B14',
    bg2: '#18142C',
    bg3: '#090D18',
    accent1: '#E11D48',
    accent2: '#F59E0B',
    gridColor: '#FB7185',
    motif: 'waves',
  },
  {
    filename: '06-campus-spotlight-orbs.png',
    bg1: '#050D1E',
    bg2: '#102247',
    bg3: '#071124',
    accent1: '#2563EB',
    accent2: '#FACC15',
    gridColor: '#93C5FD',
    motif: 'orbs',
  },
  {
    filename: '07-academic-light-beams.png',
    bg1: '#061022',
    bg2: '#0F2744',
    bg3: '#071326',
    accent1: '#0EA5E9',
    accent2: '#F59E0B',
    gridColor: '#38BDF8',
    motif: 'beams',
  },
];

function buildMotifSvg(spec: WallpaperSpec): string {
  switch (spec.motif) {
    case 'perspective':
      return `
        <g stroke="${spec.gridColor}" stroke-opacity="0.16" stroke-width="2" fill="none">
          ${Array.from({ length: 14 }, (_, i) => {
            const x = -200 + i * 115;
            return `<line x1="540" y1="620" x2="${x}" y2="1920"/>`;
          }).join('')}
          ${Array.from({ length: 12 }, (_, i) => {
            const y = 700 + Math.pow(i / 11, 1.8) * 1220;
            return `<line x1="0" y1="${y.toFixed(0)}" x2="1080" y2="${y.toFixed(0)}"/>`;
          }).join('')}
        </g>`;
    case 'hex':
      return `
        <g stroke="${spec.gridColor}" stroke-opacity="0.14" stroke-width="2" fill="none">
          ${Array.from({ length: 9 }, (_, r) =>
            Array.from({ length: 6 }, (_, c) => {
              const cx = c * 210 + (r % 2) * 105;
              const cy = r * 220 + 80;
              return `<polygon points="${cx},${cy - 70} ${cx + 60},${cy - 35} ${cx + 60},${cy + 35} ${cx},${cy + 70} ${cx - 60},${cy + 35} ${cx - 60},${cy - 35}"/>`;
            }).join('')
          ).join('')}
        </g>`;
    case 'skyline':
      return `
        <g fill="${spec.accent1}" fill-opacity="0.14" stroke="${spec.gridColor}" stroke-opacity="0.2" stroke-width="2">
          <rect x="40" y="1180" width="140" height="740"/>
          <rect x="200" y="960" width="170" height="960"/>
          <rect x="390" y="1080" width="150" height="840"/>
          <rect x="560" y="880" width="190" height="1040"/>
          <rect x="770" y="1020" width="150" height="900"/>
          <rect x="940" y="1220" width="120" height="700"/>
        </g>`;
    case 'arches':
      return `
        <g stroke="${spec.gridColor}" stroke-opacity="0.18" stroke-width="3" fill="none">
          ${Array.from({ length: 6 }, (_, i) => {
            const rx = 180 + i * 95;
            const ry = 320 + i * 130;
            return `<ellipse cx="540" cy="1450" rx="${rx}" ry="${ry}"/>`;
          }).join('')}
        </g>`;
    case 'waves':
      return `
        <g stroke="${spec.accent1}" stroke-opacity="0.22" stroke-width="3" fill="none">
          ${Array.from({ length: 8 }, (_, i) => {
            const y = 320 + i * 190;
            return `<path d="M 0 ${y} Q 270 ${y - 90} 540 ${y} T 1080 ${y}"/>`;
          }).join('')}
        </g>`;
    case 'orbs':
      return `
        <g>
          <circle cx="180" cy="360" r="240" fill="${spec.accent1}" fill-opacity="0.14"/>
          <circle cx="920" cy="680" r="280" fill="${spec.accent2}" fill-opacity="0.1"/>
          <circle cx="260" cy="1420" r="300" fill="${spec.gridColor}" fill-opacity="0.1"/>
          <circle cx="860" cy="1660" r="220" fill="${spec.accent1}" fill-opacity="0.14"/>
        </g>`;
    case 'beams':
      return `
        <g fill="${spec.accent1}" fill-opacity="0.1">
          <polygon points="540,0 120,1920 340,1920"/>
          <polygon points="540,0 440,1920 680,1920"/>
          <polygon points="540,0 780,1920 980,1920"/>
        </g>`;
  }
}

async function generateWallpapers(): Promise<void> {
  const dir = path.join(PROJECT_ROOT, 'assets', 'backgrounds', 'wallpapers');
  fs.mkdirSync(dir, { recursive: true });

  for (const spec of WALLPAPER_SPECS) {
    const svg = `<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${spec.bg1}"/>
          <stop offset="50%" stop-color="${spec.bg2}"/>
          <stop offset="100%" stop-color="${spec.bg3}"/>
        </linearGradient>
        <radialGradient id="g1" cx="22%" cy="20%" r="50%">
          <stop offset="0%" stop-color="${spec.accent1}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${spec.accent1}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="g2" cx="82%" cy="76%" r="48%">
          <stop offset="0%" stop-color="${spec.accent2}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="${spec.accent2}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#bg)"/>
      <rect width="1080" height="1920" fill="url(#g1)"/>
      <rect width="1080" height="1920" fill="url(#g2)"/>
      ${buildMotifSvg(spec)}
      <rect width="1080" height="1920" fill="#040812" fill-opacity="0.28"/>
    </svg>`;

    await sharp(Buffer.from(svg)).png({ quality: 92 }).toFile(path.join(dir, spec.filename));
    console.log(`Generated wallpaper: ${spec.filename}`);
  }
}

async function main(): Promise<void> {
  await generateMusicLibrary();
  await generateWallpapers();
  console.log('Successfully generated 8 musical tracks and 7 wallpapers.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
