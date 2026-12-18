import { SpatialTrafficAudioHints } from './oamaruTraffic';
import { createSeededRng } from './seededRng';
import { EnvironmentState, VehicleState } from './types';
import { castRoleFor, castVoices, VoiceCast } from './voiceCasting';

export interface QaAudioSourceGains {
  master: number;
  engine: number;
  gearWhine: number;
  horn: number;
  bagpipes: number;
  gull: number;
  ocean: number;
  hoovesFootsteps: number;
  tyreScrub: number;
  effects: number;
}

export interface QaAudioSnapshot {
  initialized: boolean;
  muted: boolean;
  contextState: AudioContextState | 'uninitialized';
  sampleRate: number;
  rms: number;
  peak: number;
  clipping: boolean;
  peakClipCount: number;
  gains: QaAudioSourceGains;
  speechBusy: boolean;
  demoSpeechActive: boolean;
}

export interface QaSpeechLogEntry {
  id: number;
  who: string;
  text: string;
  voice: string | null;
  lang: string | null;
  priority: 'ambient' | 'passenger' | 'interrupt' | 'demo' | 'queue' | 'sheep-bleat';
  status: 'queued' | 'speaking' | 'paused' | 'ended' | 'cancelled' | 'error' | 'skipped' | 'synthesized';
  queuedAtMs: number;
  startAtMs: number | null;
  endAtMs: number | null;
  cancelAtMs: number | null;
  cancelReason: string | null;
  pitch?: number | null;
  rate?: number | null;
  subtitleShown?: boolean;
  pausedAtMs?: number | null;
  resumedAtMs?: number | null;
  wasPaused?: boolean;
  /** Warning category of an interrupt line (e.g. 'offroad'), for the per-category cooldown (C-100). */
  category?: string | null;
}

/** C-100: a warning of one category waits this long after the last one of the same category started. */
export const INTERRUPT_CATEGORY_COOLDOWN_MS = 6500;

/**
 * C-100 (reopened 14 Dec pm3): rank of each warning category. A warning that is queued or speaking
 * can only be pre-empted by an interrupt line of a strictly higher rank, so a verge warning is not
 * dropped by a skid line or a grudge shout. Interrupt lines without a category (the piper knocked
 * down, the kiwi escaping, a cask struck, Constable Finch clearing the grudge, Arthur's lesson
 * instructions) rank as UNRANKED_INTERRUPT_RANK.
 */
export const WARNING_CATEGORY_RANK: Readonly<Record<string, number>> = {
  impact: 3,
  livestock: 2,
  offroad: 1,
  skid: 1,
  speeding: 1,
  hornSpam: 1,
  grudge: 0,
};
export const UNRANKED_INTERRUPT_RANK = 2;
/** A warning still not started this long after it was queued counts as stalled and loses its protection. */
export const WARNING_STALL_MS = 2500;

export function warningRank(category: string | null | undefined): number {
  if (category === null || category === undefined) return UNRANKED_INTERRUPT_RANK;
  return WARNING_CATEGORY_RANK[category] ?? UNRANKED_INTERRUPT_RANK;
}

export interface TourSpeechBridgeStatus {
  canSpeak: boolean;
  busy: boolean;
  activeLineText: string;
  activeLineStarted: boolean;
  activeStartAtMs: number | null;
  activeQueuedAtMs: number | null;
}

let sharedSpeechEngine: ModelTAudioEngine | null = null;

export function getTourSpeechBridgeStatus(): TourSpeechBridgeStatus {
  if (!sharedSpeechEngine) {
    return {
      canSpeak: false,
      busy: false,
      activeLineText: '',
      activeLineStarted: false,
      activeStartAtMs: null,
      activeQueuedAtMs: null,
    };
  }
  sharedSpeechEngine.stepSpeechQueue();
  return sharedSpeechEngine.getTourSpeechStatus();
}

export class ModelTAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserTimeDomain: Float32Array<ArrayBuffer> | null = null;
  private peakClipCount = 0;
  private hornActiveUntilSec = 0;
  private gullActiveUntilSec = 0;
  private gullLastVol = 0;
  private hoofActiveUntilSec = 0;
  private hoofLastVol = 0;
  private recordDest: MediaStreamAudioDestinationNode | null = null;

  // Vehicle & Surface
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private gearWhineOsc: OscillatorNode | null = null;
  private gearWhineGain: GainNode | null = null;
  private coilBuzzOsc: OscillatorNode | null = null;
  private coilBuzzGain: GainNode | null = null;
  private steamHissSource: AudioBufferSourceNode | null = null;
  private steamHissGain: GainNode | null = null;
  private roadNoiseSource: AudioBufferSourceNode | null = null;
  private roadFilter: BiquadFilterNode | null = null;
  private roadGain: GainNode | null = null;
  private tyreScrubSource: AudioBufferSourceNode | null = null;
  private tyreScrubFilter: BiquadFilterNode | null = null;
  private tyreScrubGain: GainNode | null = null;

  // Weather
  private rainSource: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // 1914 City Soundscape: Crowd Chatter, Discussions, Harbour Surf, Steam Train & Rival Cars
  private crowdVoiceSource: AudioBufferSourceNode | null = null;
  private crowdFormantLow: BiquadFilterNode | null = null;
  private crowdFormantMid: BiquadFilterNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdPanner: StereoPannerNode | null = null;
  private chatterLfo: OscillatorNode | null = null;
  private chatterLfoGain: GainNode | null = null;

  private cityAmbSource: AudioBufferSourceNode | null = null;
  private cityAmbFilter: BiquadFilterNode | null = null;
  private cityAmbGain: GainNode | null = null;

  private surfSource: AudioBufferSourceNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private surfGain: GainNode | null = null;
  private surfPanner: StereoPannerNode | null = null;

  private trainChuffSource: AudioBufferSourceNode | null = null;
  private trainChuffGain: GainNode | null = null;
  private trainPanner: StereoPannerNode | null = null;
  private trainLfo: OscillatorNode | null = null;

  private rivalCarOsc: OscillatorNode | null = null;
  private rivalCarGain: GainNode | null = null;
  private rivalCarPanner: StereoPannerNode | null = null;

  // Time-of-Day Dynamic Soundscape: Daytime Market Bustle vs Nocturnal City Hum & Crickets
  private marketBustleSource: AudioBufferSourceNode | null = null;
  private marketBustleGain: GainNode | null = null;
  private marketLfo: OscillatorNode | null = null;

  private nightHumOsc1: OscillatorNode | null = null;
  private nightHumOsc2: OscillatorNode | null = null;
  private nightHumNoiseSource: AudioBufferSourceNode | null = null;
  private nightHumGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private harbourBubbleSeq = 0;

  // Scottish Highland Bagpipes (3 continuous drones + Mixolydian chanter + stereo pan)
  private bagpipeDroneBass: OscillatorNode | null = null;
  private bagpipeDroneTenor1: OscillatorNode | null = null;
  private bagpipeDroneTenor2: OscillatorNode | null = null;
  private bagpipeChanterOsc: OscillatorNode | null = null;
  private bagpipeGain: GainNode | null = null;
  private bagpipePanner: StereoPannerNode | null = null;
  private nextPiperNoteAt = 0;
  private piperNoteIdx = 0;

  private nextGullAt = 3.5;
  private nextHoofAt = 2.0;
  private nextCarriageClatterAt = 3.0;
  private nextCricketAt = 0.8;
  private nextChimeAt = 14.0;
  private nextDogBarkAt = 0;
  private nextSheepBleatAt = 0;
  private nextHorseSnortAt = 0;
  private nextTrainWhistleAt = 9.0;
  private nextCrankChugAt = 0;
  private nextFoghornAt = 18.0;

  private wasEngineRunning = false;
  private engineShutoffUntil = 0;
  private wasCoilActive = false;
  private wasPiperDown = false;

  private muted = false;
  private paused = false;
  private pausedStartedAtMs = 0;
  private initialized = false;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesListenerBound = false;
  private voicesLoaded = false;
  private lastSpokenText = '';
  private lastSpokenAt = 0;
  private demoSpeechProtectedUntilMs = 0;
  private activeDemoUtterances = 0;
  private speechLog: QaSpeechLogEntry[] = [];
  private speechLogSeq = 0;
  private simClockMs: number | null = null;
  private activeSpeechItem: QaSpeechLogEntry | null = null;
  private activeRawSpeech: {
    id: number;
    who: string;
    rawText: string;
    priority: QaSpeechLogEntry['priority'];
    started: boolean;
    queuedAtMs: number;
    startAtMs: number | null;
  } | null = null;
  private pendingSpeechQueue: Array<{
    rawText: string;
    formatted: string;
    role: string;
    isScolding: boolean;
    volumeScale: number;
    priority: 'ambient' | 'passenger' | 'interrupt' | 'demo' | 'queue';
    protectDemo: boolean;
    subtitleShown: boolean;
    logEntry: QaSpeechLogEntry;
    queuedAtMs: number;
  }> = [];
  private rng = createSeededRng(0xa0d10);
  /** C-100: when the last interrupt line of each warning category started (engine clock). */
  private interruptCategoryStartedAtMs = new Map<string, number>();

  constructor() {
    sharedSpeechEngine = this;
    this.bindVoiceListener();
  }

  public setSimClockMs(ms: number | null): void {
    this.simClockMs = ms;
  }

  private nowMs(): number {
    return this.simClockMs ?? performance.now();
  }

  private pushSpeechLog(entry: Omit<QaSpeechLogEntry, 'id'>): QaSpeechLogEntry {
    this.speechLogSeq += 1;
    const full: QaSpeechLogEntry = { id: this.speechLogSeq, ...entry };
    this.speechLog.push(full);
    if (this.speechLog.length > 120) {
      this.speechLog.shift();
    }
    return full;
  }

  private hasOnlyAmbientActive(): boolean {
    if (this.pendingSpeechQueue.length > 0) return false;
    if (this.activeSpeechItem) {
      return this.activeSpeechItem.priority === 'ambient';
    }
    for (let i = this.speechLog.length - 1; i >= 0; i--) {
      const item = this.speechLog[i];
      if (item.status === 'queued' || item.status === 'speaking' || item.status === 'paused') {
        return item.priority === 'ambient';
      }
    }
    return false;
  }

  private markActiveSpeechCancelled(reason: string): void {
    const nowMs = this.nowMs();
    for (let i = this.speechLog.length - 1; i >= 0; i--) {
      const item = this.speechLog[i];
      if (item.status === 'queued' || item.status === 'speaking' || item.status === 'paused') {
        item.status = 'cancelled';
        item.cancelAtMs = nowMs;
        item.cancelReason = reason;
      }
    }
    this.activeSpeechItem = null;
    this.activeRawSpeech = null;
    this.pendingSpeechQueue = [];
  }

  private refreshVoices = (): void => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        this.cachedVoices = list;
        this.voicesLoaded = true;
      }
    } catch {
      // ignore restricted environments
    }
  };

  private bindVoiceListener(): void {
    if (this.voicesListenerBound || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    this.voicesListenerBound = true;
    this.refreshVoices();
    // If voices haven't loaded yet, don't mark as loaded so we can retry on next speak attempt
    if (!this.voicesLoaded) {
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', this.refreshVoices);
      } catch {
        // ignore if speechSynthesis event listener unavailable
      }
    }
  }

  private connectWithOptionalPan(
    source: AudioNode,
    pan: number
  ): void {
    const dest = this.effectsGain ?? this.masterGain;
    if (!this.ctx || !dest) return;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.95, Math.min(0.95, pan));
      source.connect(panner);
      panner.connect(dest);
    } else {
      source.connect(dest);
    }
  }

  public init(): void {
    this.bindVoiceListener();
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.36;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    master.connect(analyser);
    analyser.connect(ctx.destination);
    this.masterGain = master;
    this.analyser = analyser;
    this.analyserTimeDomain = new Float32Array(analyser.fftSize);

    const effectsBus = ctx.createGain();
    effectsBus.gain.value = 1.0;
    effectsBus.connect(master);
    this.effectsGain = effectsBus;

    // 4-cylinder Model T chug
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 3.2;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 18;

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 36;

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    osc.start();
    sub.start();

    this.engineOsc = osc;
    this.engineSubOsc = sub;
    this.engineFilter = filter;
    this.engineGain = engineGain;

    // Planetary gear band whine
    const whineOsc = ctx.createOscillator();
    whineOsc.type = 'sine';
    whineOsc.frequency.value = 210;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0;
    whineOsc.connect(whineGain);
    whineGain.connect(master);
    whineOsc.start();
    this.gearWhineOsc = whineOsc;
    this.gearWhineGain = whineGain;

    // Ignition coil-box trembler buzz (heard when ignition switch is ON before cranking)
    const coilOsc = ctx.createOscillator();
    coilOsc.type = 'sawtooth';
    coilOsc.frequency.value = 118;
    const coilFilt = ctx.createBiquadFilter();
    coilFilt.type = 'bandpass';
    coilFilt.frequency.value = 940;
    coilFilt.Q.value = 5.2;
    const coilGain = ctx.createGain();
    coilGain.gain.value = 0;
    coilOsc.connect(coilFilt);
    coilFilt.connect(coilGain);
    coilGain.connect(master);
    coilOsc.start();
    this.coilBuzzOsc = coilOsc;
    this.coilBuzzGain = coilGain;

    // Shared 3-second noise buffer
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = this.rng.next() * 2 - 1;
    }
    this.noiseBuffer = noiseBuffer;

    // Speech-cadence modulated noise buffer for authentic murmur & discussions
    const chatterBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const cData = chatterBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      const syllableEnv =
        0.5 +
        0.5 *
          Math.sin(t * 22.0 + Math.sin(t * 5.3) * 1.8) *
          Math.cos(t * 11.7 + Math.sin(t * 3.1));
      cData[i] = (this.rng.next() * 2 - 1) * (0.25 + 0.75 * Math.max(0, syllableEnv));
    }

    // Chuff-modulated steam train buffer (~4 chuffs/sec)
    const chuffBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const chData = chuffBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      const pulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4.0)), 2.2);
      chData[i] = (this.rng.next() * 2 - 1) * (0.12 + 0.88 * pulse);
    }

    // Radiator boiling steam hiss
    const steamSrc = ctx.createBufferSource();
    steamSrc.buffer = noiseBuffer;
    steamSrc.loop = true;
    const steamFilt = ctx.createBiquadFilter();
    steamFilt.type = 'bandpass';
    steamFilt.frequency.value = 3400;
    steamFilt.Q.value = 1.6;
    const steamGain = ctx.createGain();
    steamGain.gain.value = 0;
    steamSrc.connect(steamFilt);
    steamFilt.connect(steamGain);
    steamGain.connect(master);
    steamSrc.start();
    this.steamHissSource = steamSrc;
    this.steamHissGain = steamGain;

    // Road rumble
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;
    const roadFilter = ctx.createBiquadFilter();
    roadFilter.type = 'bandpass';
    roadFilter.frequency.value = 160;
    roadFilter.Q.value = 1.4;
    const roadGain = ctx.createGain();
    roadGain.gain.value = 0;
    noiseSrc.connect(roadFilter);
    roadFilter.connect(roadGain);
    roadGain.connect(master);
    noiseSrc.start();
    this.roadNoiseSource = noiseSrc;
    this.roadFilter = roadFilter;
    this.roadGain = roadGain;

    // Surface-sensitive tyre scrub / gravel skid channel
    const scrubSrc = ctx.createBufferSource();
    scrubSrc.buffer = noiseBuffer;
    scrubSrc.loop = true;
    const scrubFilter = ctx.createBiquadFilter();
    scrubFilter.type = 'bandpass';
    scrubFilter.frequency.value = 1140;
    scrubFilter.Q.value = 1.8;
    const scrubGain = ctx.createGain();
    scrubGain.gain.value = 0;
    scrubSrc.connect(scrubFilter);
    scrubFilter.connect(scrubGain);
    scrubGain.connect(master);
    scrubSrc.start();
    this.tyreScrubSource = scrubSrc;
    this.tyreScrubFilter = scrubFilter;
    this.tyreScrubGain = scrubGain;

    // Rain patter
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2200;
    rainFilter.Q.value = 0.65;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();
    this.rainSource = rainSrc;
    this.rainFilter = rainFilter;
    this.rainGain = rainGain;

    // Coastal wind
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.8;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    this.windSource = windSrc;
    this.windFilter = windFilter;
    this.windGain = windGain;

    // Proximity Crowd Chatter & Discussions (dual vocal formant bands + stereo panner)
    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = chatterBuffer;
    crowdSrc.loop = true;

    const crowdFormantLow = ctx.createBiquadFilter();
    crowdFormantLow.type = 'bandpass';
    crowdFormantLow.frequency.value = 430;
    crowdFormantLow.Q.value = 2.6;

    const crowdFormantMid = ctx.createBiquadFilter();
    crowdFormantMid.type = 'bandpass';
    crowdFormantMid.frequency.value = 1180;
    crowdFormantMid.Q.value = 2.1;

    const crowdGain = ctx.createGain();
    crowdGain.gain.value = 0;

    const chatterLfo = ctx.createOscillator();
    chatterLfo.type = 'sine';
    chatterLfo.frequency.value = 3.8;
    const chatterLfoGain = ctx.createGain();
    chatterLfoGain.gain.value = 180;
    chatterLfo.connect(chatterLfoGain);
    chatterLfoGain.connect(crowdFormantMid.frequency);
    chatterLfo.start();

    crowdSrc.connect(crowdFormantLow);
    crowdSrc.connect(crowdFormantMid);
    crowdFormantLow.connect(crowdGain);
    crowdFormantMid.connect(crowdGain);
    if (typeof ctx.createStereoPanner === 'function') {
      const cPan = ctx.createStereoPanner();
      crowdGain.connect(cPan);
      cPan.connect(master);
      this.crowdPanner = cPan;
    } else {
      crowdGain.connect(master);
    }
    crowdSrc.start();

    this.crowdVoiceSource = crowdSrc;
    this.crowdFormantLow = crowdFormantLow;
    this.crowdFormantMid = crowdFormantMid;
    this.crowdGain = crowdGain;
    this.chatterLfo = chatterLfo;
    this.chatterLfoGain = chatterLfoGain;

    // Distant Oamaru City Hubbub (wagons, far voices, dock work)
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = noiseBuffer;
    citySrc.loop = true;
    const cityAmbFilter = ctx.createBiquadFilter();
    cityAmbFilter.type = 'bandpass';
    cityAmbFilter.frequency.value = 520;
    cityAmbFilter.Q.value = 0.7;
    const cityAmbGain = ctx.createGain();
    cityAmbGain.gain.value = 0;
    citySrc.connect(cityAmbFilter);
    cityAmbFilter.connect(cityAmbGain);
    cityAmbGain.connect(master);
    citySrc.start();
    this.cityAmbSource = citySrc;
    this.cityAmbFilter = cityAmbFilter;
    this.cityAmbGain = cityAmbGain;

    // Pacific Harbour Surf near East Quay + stereo panner
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = noiseBuffer;
    surfSrc.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 380;
    const surfGain = ctx.createGain();
    surfGain.gain.value = 0;
    surfSrc.connect(surfFilter);
    surfFilter.connect(surfGain);
    if (typeof ctx.createStereoPanner === 'function') {
      const sPan = ctx.createStereoPanner();
      surfGain.connect(sPan);
      sPan.connect(master);
      this.surfPanner = sPan;
    } else {
      surfGain.connect(master);
    }
    surfSrc.start();
    this.surfSource = surfSrc;
    this.surfFilter = surfFilter;
    this.surfGain = surfGain;

    // 1914 NZR Harbour Shunting Locomotive Chuff
    const trainSrc = ctx.createBufferSource();
    trainSrc.buffer = chuffBuffer;
    trainSrc.loop = true;
    const trainFilt = ctx.createBiquadFilter();
    trainFilt.type = 'bandpass';
    trainFilt.frequency.value = 320;
    trainFilt.Q.value = 1.2;
    const trainGain = ctx.createGain();
    trainGain.gain.value = 0;
    trainSrc.connect(trainFilt);
    trainFilt.connect(trainGain);
    if (typeof ctx.createStereoPanner === 'function') {
      const tPan = ctx.createStereoPanner();
      trainGain.connect(tPan);
      tPan.connect(master);
      this.trainPanner = tPan;
    } else {
      trainGain.connect(master);
    }
    trainSrc.start();
    this.trainChuffSource = trainSrc;
    this.trainChuffGain = trainGain;

    const trainLfo = ctx.createOscillator();
    trainLfo.type = 'sine';
    trainLfo.frequency.value = 1.4;
    trainLfo.start();
    this.trainLfo = trainLfo;

    // Nearby Rival Vintage Car Chug (distinct higher twin-cylinder tone + tight proximity so it never mimics player idle exhaust)
    const rivalOsc = ctx.createOscillator();
    rivalOsc.type = 'triangle';
    rivalOsc.frequency.value = 72;
    const rivalFilter = ctx.createBiquadFilter();
    rivalFilter.type = 'bandpass';
    rivalFilter.frequency.value = 260;
    rivalFilter.Q.value = 1.4;
    const rivalGain = ctx.createGain();
    rivalGain.gain.value = 0;
    rivalOsc.connect(rivalFilter);
    rivalFilter.connect(rivalGain);
    if (typeof ctx.createStereoPanner === 'function') {
      const rPan = ctx.createStereoPanner();
      rivalGain.connect(rPan);
      rPan.connect(master);
      this.rivalCarPanner = rPan;
    } else {
      rivalGain.connect(master);
    }
    rivalOsc.start();
    this.rivalCarOsc = rivalOsc;
    this.rivalCarGain = rivalGain;

    // Daytime Market Bustle & Street Chatter (peaks mid-day, silent at night)
    const marketSrc = ctx.createBufferSource();
    marketSrc.buffer = chatterBuffer;
    marketSrc.loop = true;
    const marketWarmFilt = ctx.createBiquadFilter();
    marketWarmFilt.type = 'bandpass';
    marketWarmFilt.frequency.value = 690;
    marketWarmFilt.Q.value = 1.6;
    const marketBrightFilt = ctx.createBiquadFilter();
    marketBrightFilt.type = 'bandpass';
    marketBrightFilt.frequency.value = 1520;
    marketBrightFilt.Q.value = 1.9;
    const marketGain = ctx.createGain();
    marketGain.gain.value = 0;
    const marketLfo = ctx.createOscillator();
    marketLfo.type = 'sine';
    marketLfo.frequency.value = 2.7;
    const marketLfoGain = ctx.createGain();
    marketLfoGain.gain.value = 210;
    marketLfo.connect(marketLfoGain);
    marketLfoGain.connect(marketBrightFilt.frequency);
    marketSrc.connect(marketWarmFilt);
    marketSrc.connect(marketBrightFilt);
    marketWarmFilt.connect(marketGain);
    marketBrightFilt.connect(marketGain);
    marketGain.connect(master);
    marketSrc.start();
    marketLfo.start();
    this.marketBustleSource = marketSrc;
    this.marketBustleGain = marketGain;
    this.marketLfo = marketLfo;

    // Nocturnal Distant Low-Frequency City & Harbour Hum (warm dusk/night undertone)
    const nightOsc1 = ctx.createOscillator();
    nightOsc1.type = 'sine';
    nightOsc1.frequency.value = 62;
    const nightOsc2 = ctx.createOscillator();
    nightOsc2.type = 'triangle';
    nightOsc2.frequency.value = 93;
    const nightNoise = ctx.createBufferSource();
    nightNoise.buffer = noiseBuffer;
    nightNoise.loop = true;
    const nightNoiseFilt = ctx.createBiquadFilter();
    nightNoiseFilt.type = 'lowpass';
    nightNoiseFilt.frequency.value = 115;
    nightNoiseFilt.Q.value = 0.8;
    const nightNoiseGain = ctx.createGain();
    nightNoiseGain.gain.value = 0.48;
    const nightOscGain = ctx.createGain();
    nightOscGain.gain.value = 0.22;
    const nightHumGain = ctx.createGain();
    nightHumGain.gain.value = 0;

    nightOsc1.connect(nightOscGain);
    nightOsc2.connect(nightOscGain);
    nightOscGain.connect(nightHumGain);
    nightNoise.connect(nightNoiseFilt);
    nightNoiseFilt.connect(nightNoiseGain);
    nightNoiseGain.connect(nightHumGain);
    nightHumGain.connect(master);

    nightOsc1.start();
    nightOsc2.start();
    nightNoise.start();
    this.nightHumOsc1 = nightOsc1;
    this.nightHumOsc2 = nightOsc2;
    this.nightHumNoiseSource = nightNoise;
    this.nightHumGain = nightHumGain;

    // Highland Bagpipes (warm reedy peaking resonance + lowpass so Bb bass/tenor drones ring strongly alongside the chanter)
    const pipeFormant = ctx.createBiquadFilter();
    pipeFormant.type = 'peaking';
    pipeFormant.frequency.value = 1120;
    pipeFormant.Q.value = 1.15;
    pipeFormant.gain.value = 7.5;

    const pipeLowpass = ctx.createBiquadFilter();
    pipeLowpass.type = 'lowpass';
    pipeLowpass.frequency.value = 3200;
    pipeLowpass.Q.value = 1.1;

    const pipeGain = ctx.createGain();
    pipeGain.gain.value = 0;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.56;

    const dBass = ctx.createOscillator();
    dBass.type = 'sawtooth';
    dBass.frequency.value = 116.54; // Bb2

    const dTenor1 = ctx.createOscillator();
    dTenor1.type = 'sawtooth';
    dTenor1.frequency.value = 233.08; // Bb3

    const dTenor2 = ctx.createOscillator();
    dTenor2.type = 'sawtooth';
    dTenor2.frequency.value = 233.9; // Detuned chorus

    const chanterOsc = ctx.createOscillator();
    chanterOsc.type = 'sawtooth';
    chanterOsc.frequency.value = 466.16; // Bb4 chanter

    const chanterGain = ctx.createGain();
    chanterGain.gain.value = 0.86;

    dBass.connect(droneGain);
    dTenor1.connect(droneGain);
    dTenor2.connect(droneGain);
    droneGain.connect(pipeFormant);
    chanterOsc.connect(chanterGain);
    chanterGain.connect(pipeFormant);
    pipeFormant.connect(pipeLowpass);
    pipeLowpass.connect(pipeGain);

    if (typeof ctx.createStereoPanner === 'function') {
      const pPan = ctx.createStereoPanner();
      pipeGain.connect(pPan);
      pPan.connect(master);
      this.bagpipePanner = pPan;
    } else {
      pipeGain.connect(master);
    }

    dBass.start();
    dTenor1.start();
    dTenor2.start();
    chanterOsc.start();

    this.bagpipeDroneBass = dBass;
    this.bagpipeDroneTenor1 = dTenor1;
    this.bagpipeDroneTenor2 = dTenor2;
    this.bagpipeChanterOsc = chanterOsc;
    this.bagpipeGain = pipeGain;

    this.initialized = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted || this.paused ? 0 : 0.36, this.ctx.currentTime, 0.05);
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        this.markActiveSpeechCancelled('muted');
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis errors
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    const nowMs = this.nowMs();

    if (this.ctx) {
      if (paused) {
        this.pausedStartedAtMs = nowMs;
        if (this.masterGain) {
          this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        }
        if (this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      } else {
        const pausedDur = this.pausedStartedAtMs > 0 ? Math.max(0, nowMs - this.pausedStartedAtMs) : 0;
        if (this.demoSpeechProtectedUntilMs > 0) {
          this.demoSpeechProtectedUntilMs += pausedDur;
        }
        this.pausedStartedAtMs = 0;
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        if (this.masterGain) {
          this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.04);
        }
      }
    } else if (!paused && this.pausedStartedAtMs > 0) {
      const pausedDur = Math.max(0, nowMs - this.pausedStartedAtMs);
      if (this.demoSpeechProtectedUntilMs > 0) {
        this.demoSpeechProtectedUntilMs += pausedDur;
      }
      this.pausedStartedAtMs = 0;
    } else if (paused) {
      this.pausedStartedAtMs = nowMs;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (paused) {
          if (synth.speaking || synth.pending) {
            synth.pause();
          }
          for (let i = this.speechLog.length - 1; i >= 0; i--) {
            const item = this.speechLog[i];
            if (item.status === 'speaking' || item.status === 'queued') {
              item.status = 'paused';
              item.pausedAtMs = nowMs;
              item.wasPaused = true;
            }
          }
        } else {
          if (synth.paused) {
            synth.resume();
          }
          for (let i = this.speechLog.length - 1; i >= 0; i--) {
            const item = this.speechLog[i];
            if (item.status === 'paused') {
              item.status = item.startAtMs !== null ? 'speaking' : 'queued';
              item.resumedAtMs = nowMs;
            }
          }
        }
      } catch {
        // ignore speechSynthesis pause/resume errors
      }
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  private playConstableWhistleCue(volumeScale: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.08, Math.max(0.025, volumeScale * 0.065));

    const playTone = (freqStart: number, freqEnd: number, delaySec: number, durSec: number, amp: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqStart, now + delaySec);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + delaySec + durSec);
      g.gain.setValueAtTime(0.001, now + delaySec);
      g.gain.linearRampToValueAtTime(amp, now + delaySec + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + delaySec + durSec);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + delaySec);
      osc.stop(now + delaySec + durSec + 0.02);
    };

    playTone(2360, 2610, 0.0, 0.07, vol);
    playTone(2550, 2240, 0.085, 0.085, vol);
  }

  private formatSpeechText(raw: string): string {
    return raw
      .replace(/\bSt\./g, 'Street')
      .replace(/\bDr\./g, 'Doctor')
      .replace(/\bMr\./g, 'Mister')
      .replace(/\bMrs\./g, 'Missus')
      .replace(/\b(\d+)\s*d\b/gi, '$1 pence')
      .replace(/\bmph\b/gi, 'miles per hour')
      .replace(/\.{3}/g, ', ')
      .replace(/[—–]/g, ', ');
  }

  private voiceCastCache: { voices: SpeechSynthesisVoice[]; count: number; cast: VoiceCast<SpeechSynthesisVoice> } | null =
    null;

  /** Cast once per voice list (C-099); the browser hands back the same array until voices change. */
  private getVoiceCast(voices: SpeechSynthesisVoice[]): VoiceCast<SpeechSynthesisVoice> {
    const c = this.voiceCastCache;
    if (c && c.voices === voices && c.count === voices.length) return c.cast;
    const cast = castVoices(voices);
    this.voiceCastCache = { voices, count: voices.length, cast };
    return cast;
  }

  private resolveCharacterSpeechSpec(
    role: string,
    isScolding: boolean,
    voices: SpeechSynthesisVoice[]
  ): { voice: SpeechSynthesisVoice | null; pitch: number; rate: number } {
    // C-099: casting (novelty filter, period accents, gender, distinct voices) lives in voiceCasting.ts.
    const cast = this.getVoiceCast(voices);
    const ladyVoice = cast.lady;
    const schoolboyVoice = cast.schoolboy;
    const captainVoice = cast.captain;
    const mechanicVoice = cast.mechanic;

    const jitter = () => (this.rng.next() - 0.5) * 0.03;
    const clampPitch = (p: number) => Math.max(0.82, Math.min(1.12, p));
    const clampRate = (r: number) => Math.max(0.88, Math.min(1.05, r));

    const norm = role.toLowerCase();
    if (norm === 'lady') {
      return {
        voice: ladyVoice,
        pitch: clampPitch((isScolding ? 1.07 : 1.03) + jitter()),
        rate: clampRate((isScolding ? 1.00 : 0.96) + jitter() * 0.4),
      };
    }
    if (norm === 'schoolboy') {
      return {
        voice: schoolboyVoice,
        pitch: clampPitch(1.09 + jitter()),
        rate: clampRate(1.00 + jitter() * 0.4),
      };
    }
    if (norm === 'newsboy') {
      return {
        voice: cast.newsboy,
        pitch: clampPitch(1.07 + jitter()),
        rate: clampRate(1.01 + jitter() * 0.4),
      };
    }
    if (norm === 'captain') {
      return {
        voice: captainVoice,
        pitch: clampPitch(0.84 + jitter()),
        rate: clampRate(0.90 + jitter() * 0.4),
      };
    }
    if (norm === 'constable') {
      return {
        voice: cast.constable,
        pitch: clampPitch(0.94 + jitter()),
        rate: clampRate((isScolding ? 0.99 : 0.95) + jitter() * 0.4),
      };
    }
    if (norm === 'dockworker') {
      return {
        voice: cast.dockworker,
        pitch: clampPitch(0.95 + jitter()),
        rate: clampRate((isScolding ? 1.00 : 0.97) + jitter() * 0.4),
      };
    }
    if (norm === 'mechanic') {
      return {
        voice: mechanicVoice,
        pitch: clampPitch(1.03 + jitter()),
        rate: clampRate(1.00 + jitter() * 0.4),
      };
    }
    return {
      voice: cast[castRoleFor(role)],
      pitch: clampPitch((isScolding ? 1.01 : 0.98) + jitter()),
      rate: clampRate((isScolding ? 1.00 : 0.96) + jitter() * 0.4),
    };
  }

  /**
   * C-100: whether a warning of this category may be spoken now. False while a line of the same
   * category is still queued or speaking, and for INTERRUPT_CATEGORY_COOLDOWN_MS after the last one
   * started, so repeated warnings (verge, tussock) finish instead of cutting each other off.
   * Warnings of other categories (an impact) still pre-empt as before.
   */
  public isInterruptCategoryReady(category: string): boolean {
    const active = this.activeSpeechItem;
    if (
      active &&
      active.category === category &&
      (active.status === 'queued' || active.status === 'speaking' || active.status === 'paused')
    ) {
      return false;
    }
    const last = this.interruptCategoryStartedAtMs.get(category);
    return last === undefined || this.nowMs() - last >= INTERRUPT_CATEGORY_COOLDOWN_MS;
  }

  /** C-100: the active line, if it is a categorised warning that is still live (queued, speaking, paused, not stalled). */
  private protectedWarning(): QaSpeechLogEntry | null {
    const active = this.activeSpeechItem;
    if (!active || active.priority !== 'interrupt' || active.category === null || active.category === undefined) {
      return null;
    }
    if (active.status === 'speaking' || active.status === 'paused') return active;
    if (active.status === 'queued' && this.nowMs() - active.queuedAtMs < WARNING_STALL_MS) return active;
    return null;
  }

  /**
   * C-100: whether an interrupt line of this category (null for an uncategorised interrupt) may be
   * spoken now: its own category is past the cooldown, and no live warning of the same or a higher
   * rank would be cut off. The game checks this before showing the subtitle, so a line that would be
   * skipped shows no subtitle either.
   */
  public canInterruptNow(category: string | null): boolean {
    if (category !== null && !this.isInterruptCategoryReady(category)) return false;
    const live = this.protectedWarning();
    return !live || warningRank(category) > warningRank(live.category);
  }

  public isSpeechBusy(): boolean {
    if (this.pendingSpeechQueue.length > 0 || this.activeSpeechItem !== null) return true;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    try {
      return window.speechSynthesis.speaking || window.speechSynthesis.pending;
    } catch {
      return false;
    }
  }

  public isDemoSpeechActive(): boolean {
    const nowMs = this.nowMs();
    if (this.activeDemoUtterances > 0 && nowMs < this.demoSpeechProtectedUntilMs) {
      return this.isSpeechBusy() || nowMs < this.demoSpeechProtectedUntilMs;
    }
    return false;
  }

  public getTourSpeechStatus(): TourSpeechBridgeStatus {
    const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
    const canSpeak =
      !this.muted &&
      !this.paused &&
      this.initialized &&
      hasSynth &&
      this.getActiveVoices().length > 0;
    const raw = this.activeRawSpeech;
    return {
      canSpeak,
      busy: this.isSpeechBusy(),
      activeLineText: raw && raw.started ? raw.rawText : '',
      activeLineStarted: Boolean(raw && raw.started),
      activeStartAtMs: raw?.startAtMs ?? null,
      activeQueuedAtMs: raw?.queuedAtMs ?? null,
    };
  }

  public stopSpeech(reason = 'stopSpeech'): void {
    sharedSpeechEngine = this;
    this.activeDemoUtterances = 0;
    this.demoSpeechProtectedUntilMs = 0;
    if (reason === 'applyState') {
      this.lastSpokenText = '';
      this.lastSpokenAt = 0;
      this.interruptCategoryStartedAtMs.clear();
    }
    this.markActiveSpeechCancelled(reason);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore speech synthesis errors
    }
  }

  private getActiveVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return this.cachedVoices;
    try {
      const synth = window.speechSynthesis;
      let voices = synth.getVoices();
      if (voices.length === 0 && !this.voicesLoaded) {
        this.refreshVoices();
        voices = synth.getVoices();
      }
      return voices.length > 0 ? voices : this.cachedVoices;
    } catch {
      return this.cachedVoices;
    }
  }

  public resetSpeechVoicesCache(): void {
    this.cachedVoices = [];
    this.voicesLoaded = false;
    this.refreshVoices();
  }

  private dispatchSpeechUtterance(params: {
    rawText: string;
    formatted: string;
    role: string;
    isScolding: boolean;
    volumeScale: number;
    priority: 'ambient' | 'passenger' | 'interrupt' | 'demo' | 'queue';
    protectDemo: boolean;
    subtitleRequested: boolean;
    voice: SpeechSynthesisVoice;
    pitch: number;
    rate: number;
    logEntry: QaSpeechLogEntry;
  }): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const { rawText, formatted, volumeScale, protectDemo, subtitleRequested, voice, pitch, rate, logEntry } = params;
    try {
      const synth = window.speechSynthesis;
      const nowMs = this.nowMs();
      const utt = new SpeechSynthesisUtterance(formatted);
      try {
        utt.voice = voice;
      } catch {
        // Fallback when platform SpeechSynthesisVoice WebIDL rejects a mocked voice object
      }
      utt.lang = voice.lang;
      utt.pitch = pitch;
      utt.rate = rate;
      utt.volume = Math.max(0.42, Math.min(1.0, volumeScale));

      const releaseDemo = protectDemo
        ? () => {
            this.activeDemoUtterances = Math.max(0, this.activeDemoUtterances - 1);
            if (this.activeDemoUtterances === 0) {
              this.demoSpeechProtectedUntilMs = 0;
            }
          }
        : null;

      if (protectDemo) {
        const estimatedMs = Math.max(3500, Math.min(28000, formatted.length * 78));
        this.activeDemoUtterances += 1;
        this.demoSpeechProtectedUntilMs = Math.max(this.demoSpeechProtectedUntilMs, nowMs) + estimatedMs;
      }

      this.activeSpeechItem = logEntry;
      this.activeRawSpeech = {
        id: logEntry.id,
        who: logEntry.who,
        rawText,
        priority: logEntry.priority,
        started: false,
        queuedAtMs: logEntry.queuedAtMs,
        startAtMs: null,
      };

      utt.onstart = () => {
        if (logEntry.status === 'queued') {
          logEntry.status = 'speaking';
        }
        const startedAt = this.nowMs();
        logEntry.startAtMs = startedAt;
        if (subtitleRequested) {
          logEntry.subtitleShown = true;
        }
        if (this.activeRawSpeech && this.activeRawSpeech.id === logEntry.id) {
          this.activeRawSpeech.started = true;
          this.activeRawSpeech.startAtMs = startedAt;
        }
      };
      utt.onend = () => {
        if (logEntry.status !== 'cancelled') {
          logEntry.status = 'ended';
        }
        logEntry.endAtMs = this.nowMs();
        if (this.activeSpeechItem === logEntry) {
          this.activeSpeechItem = null;
        }
        if (this.activeRawSpeech?.id === logEntry.id) {
          this.activeRawSpeech = null;
        }
        releaseDemo?.();
        this.stepSpeechQueue();
      };
      utt.onerror = (ev) => {
        if (logEntry.status !== 'cancelled') {
          logEntry.status = 'error';
          logEntry.cancelReason = (ev as SpeechSynthesisErrorEvent).error ?? 'speech-error';
        }
        logEntry.endAtMs = this.nowMs();
        if (this.activeSpeechItem === logEntry) {
          this.activeSpeechItem = null;
        }
        if (this.activeRawSpeech?.id === logEntry.id) {
          this.activeRawSpeech = null;
        }
        releaseDemo?.();
        this.stepSpeechQueue();
      };

      if (synth.paused) {
        synth.resume();
      }
      this.lastSpokenText = formatted;
      this.lastSpokenAt = nowMs;
      synth.speak(utt);
    } catch {
      if (logEntry.status === 'queued') {
        logEntry.status = 'error';
        logEntry.cancelReason = 'dispatch-error';
      }
      if (this.activeSpeechItem === logEntry) {
        this.activeSpeechItem = null;
      }
      if (this.activeRawSpeech?.id === logEntry.id) {
        this.activeRawSpeech = null;
      }
    }
  }

  public stepSpeechQueue(): void {
    if (this.muted || this.paused || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    let synth: SpeechSynthesis;
    try {
      synth = window.speechSynthesis;
    } catch {
      return;
    }
    const nowMs = this.nowMs();
    if (this.activeSpeechItem && !synth.speaking && !synth.pending) {
      const startedOrQueued = this.activeSpeechItem.startAtMs ?? this.activeSpeechItem.queuedAtMs;
      const staleLimitMs = this.activeSpeechItem.startAtMs === null ? 2500 : 600;
      if (nowMs - startedOrQueued > staleLimitMs) {
        if (this.activeSpeechItem.status === 'speaking' || this.activeSpeechItem.status === 'queued') {
          this.activeSpeechItem.status = 'ended';
          this.activeSpeechItem.endAtMs = nowMs;
        }
        if (this.activeRawSpeech?.id === this.activeSpeechItem.id) {
          this.activeRawSpeech = null;
        }
        if (this.activeSpeechItem.priority === 'demo' || this.activeSpeechItem.priority === 'queue') {
          this.activeDemoUtterances = Math.max(0, this.activeDemoUtterances - 1);
          if (this.activeDemoUtterances === 0) {
            this.demoSpeechProtectedUntilMs = 0;
          }
        }
        this.activeSpeechItem = null;
      }
    }
    while (this.pendingSpeechQueue.length > 0 && !this.activeSpeechItem && !synth.speaking && !synth.pending) {
      const next = this.pendingSpeechQueue.shift()!;
      if (next.priority === 'ambient' && nowMs - next.queuedAtMs > 12000) {
        next.logEntry.status = 'cancelled';
        next.logEntry.cancelAtMs = nowMs;
        next.logEntry.cancelReason = 'queue-expired';
        continue;
      }
      const activeVoices = this.getActiveVoices();
      const profile = this.resolveCharacterSpeechSpec(next.role, next.isScolding, activeVoices);
      if (!profile.voice) {
        next.logEntry.status = 'skipped';
        next.logEntry.cancelAtMs = nowMs;
        next.logEntry.cancelReason = 'no-voices';
        continue;
      }
      next.logEntry.voice = profile.voice.name;
      next.logEntry.lang = profile.voice.lang;
      next.logEntry.pitch = Number(profile.pitch.toFixed(3));
      next.logEntry.rate = Number(profile.rate.toFixed(3));
      this.dispatchSpeechUtterance({
        rawText: next.rawText,
        formatted: next.formatted,
        role: next.role,
        isScolding: next.isScolding,
        volumeScale: next.volumeScale,
        priority: next.priority,
        protectDemo: next.protectDemo,
        subtitleRequested: next.subtitleShown,
        voice: profile.voice,
        pitch: profile.pitch,
        rate: profile.rate,
        logEntry: next.logEntry,
      });
    }
  }

  public speakStreetLine(
    text: string,
    role: string,
    isScolding: boolean,
    volumeScale: number,
    options?: {
      priority?: 'ambient' | 'passenger' | 'interrupt' | 'demo' | 'queue';
      protectDemo?: boolean;
      allowRepeat?: boolean;
      subtitleShown?: boolean;
      sheepMood?: 'happy' | 'alarmed' | 'indignant' | 'curious';
      /** Warning category for interrupt lines (C-100); same-category repeats wait for the cooldown. */
      category?: string;
    }
  ): void {
    sharedSpeechEngine = this;
    if (this.muted || this.paused || !this.initialized) return;
    const nowMs = this.nowMs();
    if (role.toLowerCase() === 'sheep') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const synth = window.speechSynthesis;
          if ((synth.speaking || synth.pending || this.activeSpeechItem) && this.hasOnlyAmbientActive()) {
            this.markActiveSpeechCancelled('preempted-by-passenger');
            synth.cancel();
          }
        } catch {
          // ignore speech synthesis cancellation errors
        }
      }
      this.playPassengerSheepBleat(options?.sheepMood ?? (isScolding ? 'indignant' : 'curious'));
      this.pushSpeechLog({
        who: role,
        text: text.slice(0, 80),
        voice: 'WebAudio-SheepFormant',
        lang: 'nz-merino',
        priority: 'sheep-bleat',
        status: 'synthesized',
        queuedAtMs: nowMs,
        startAtMs: nowMs,
        endAtMs: nowMs + 650,
        cancelAtMs: null,
        cancelReason: null,
        pitch: null,
        rate: null,
        subtitleShown: options?.subtitleShown ?? true,
      });
      return;
    }
    this.bindVoiceListener();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      const formatted = this.formatSpeechText(text);
      const snippet = formatted.slice(0, 80);
      const priority = options?.priority ?? (isScolding ? 'interrupt' : 'ambient');
      const protectDemo = Boolean(options?.protectDemo || priority === 'demo' || priority === 'queue');
      const allowRepeat = Boolean(options?.allowRepeat);
      const subtitleShown = Boolean(options?.subtitleShown ?? true);

      const dedupeWindowMs = priority === 'passenger' ? 1200 : 12000;
      if (!allowRepeat && formatted === this.lastSpokenText && nowMs - this.lastSpokenAt < dedupeWindowMs) {
        return;
      }

      // Never allow casual street chatter to silence an active Arthur control demonstration
      if (priority === 'ambient' && !protectDemo && this.isDemoSpeechActive()) {
        this.pushSpeechLog({
          who: role,
          text: snippet,
          voice: null,
          lang: null,
          priority,
          status: 'skipped',
          queuedAtMs: nowMs,
          startAtMs: null,
          endAtMs: null,
          cancelAtMs: nowMs,
          cancelReason: 'demo-protected',
          pitch: null,
          rate: null,
          subtitleShown: false,
        });
        return;
      }

      const synthBusy =
        synth.speaking ||
        synth.pending ||
        this.activeSpeechItem !== null ||
        this.pendingSpeechQueue.length > 0;

      const category = priority === 'interrupt' ? options?.category ?? null : null;
      if (category !== null && !this.isInterruptCategoryReady(category)) {
        this.pushSpeechLog({
          who: role,
          text: snippet,
          voice: null,
          lang: null,
          priority,
          status: 'skipped',
          queuedAtMs: nowMs,
          startAtMs: null,
          endAtMs: null,
          cancelAtMs: nowMs,
          cancelReason: 'category-cooldown',
          pitch: null,
          rate: null,
          subtitleShown: false,
          category,
        });
        return;
      }

      if (priority === 'interrupt') {
        const live = this.protectedWarning();
        if (live && warningRank(category) <= warningRank(live.category)) {
          this.pushSpeechLog({
            who: role,
            text: snippet,
            voice: null,
            lang: null,
            priority,
            status: 'skipped',
            queuedAtMs: nowMs,
            startAtMs: null,
            endAtMs: null,
            cancelAtMs: nowMs,
            cancelReason: 'warning-protected',
            pitch: null,
            rate: null,
            subtitleShown: false,
            category,
          });
          return;
        }
      }

      let queueInsteadOfImmediate = false;
      if (priority === 'interrupt') {
        const hadSpeech = synthBusy;
        this.markActiveSpeechCancelled('preempted-by-interrupt');
        // Only cancel when something is speaking: a cancel() right before speak() can drop the new
        // utterance in some Chrome/Safari builds (pm3: an off-road line queued 7.8 s, never started).
        if (hadSpeech) synth.cancel();
        this.activeDemoUtterances = 0;
        this.demoSpeechProtectedUntilMs = 0;
      } else if (priority === 'demo') {
        this.markActiveSpeechCancelled(this.hasOnlyAmbientActive() ? 'preempted-by-passenger' : 'preempted-by-demo');
        synth.cancel();
      } else if (priority === 'passenger' || priority === 'queue') {
        if (synthBusy) {
          if (this.hasOnlyAmbientActive()) {
            this.markActiveSpeechCancelled('preempted-by-passenger');
            synth.cancel();
          } else if (priority === 'queue' || this.pendingSpeechQueue.length < 6) {
            queueInsteadOfImmediate = true;
          } else {
            this.markActiveSpeechCancelled('preempted-by-passenger');
            synth.cancel();
          }
        }
      } else if (priority === 'ambient' && synthBusy) {
        this.pushSpeechLog({
          who: role,
          text: snippet,
          voice: null,
          lang: null,
          priority,
          status: 'skipped',
          queuedAtMs: nowMs,
          startAtMs: null,
          endAtMs: null,
          cancelAtMs: nowMs,
          cancelReason: 'ambient-busy',
          pitch: null,
          rate: null,
          subtitleShown: false,
        });
        return;
      }

      if (isScolding && role.toLowerCase() === 'constable') {
        this.playConstableWhistleCue(volumeScale);
      }

      const activeVoices = this.getActiveVoices();
      // Avoid speaking with an uninitialized default OS voice before voices load
      if (activeVoices.length === 0) {
        this.pushSpeechLog({
          who: role,
          text: snippet,
          voice: null,
          lang: null,
          priority,
          status: 'skipped',
          queuedAtMs: nowMs,
          startAtMs: null,
          endAtMs: null,
          cancelAtMs: nowMs,
          cancelReason: 'no-voices',
          pitch: null,
          rate: null,
          subtitleShown,
        });
        return;
      }

      const profile = this.resolveCharacterSpeechSpec(role, isScolding, activeVoices);
      if (!profile.voice) return;

      const logEntry = this.pushSpeechLog({
        who: role,
        text: snippet,
        voice: profile.voice.name,
        lang: profile.voice.lang,
        priority,
        status: 'queued',
        queuedAtMs: nowMs,
        startAtMs: null,
        endAtMs: null,
        cancelAtMs: null,
        cancelReason: null,
        pitch: Number(profile.pitch.toFixed(3)),
        rate: Number(profile.rate.toFixed(3)),
        subtitleShown: priority === 'queue' ? false : subtitleShown,
        category,
      });
      if (category !== null) this.interruptCategoryStartedAtMs.set(category, nowMs);

      if (queueInsteadOfImmediate && priority !== 'ambient') {
        this.pendingSpeechQueue.push({
          rawText: text,
          formatted,
          role,
          isScolding,
          volumeScale,
          priority,
          protectDemo,
          subtitleShown,
          logEntry,
          queuedAtMs: nowMs,
        });
        return;
      }

      this.dispatchSpeechUtterance({
        rawText: text,
        formatted,
        role,
        isScolding,
        volumeScale,
        priority,
        protectDemo,
        subtitleRequested: subtitleShown,
        voice: profile.voice,
        pitch: profile.pitch,
        rate: profile.rate,
        logEntry,
      });
    } catch {
      // ignore speech synthesis errors in restricted environments
    }
  }

  private playSeagullCall(now: number, volume: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || volume < 0.01) return;
    this.gullActiveUntilSec = Math.max(this.gullActiveUntilSec, now + 0.44);
    this.gullLastVol = volume;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = 1650 + this.rng.next() * 380;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.62, now + 0.38);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(gain);
    this.connectWithOptionalPan(gain, pan);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  private playHoofClipClop(now: number, volume: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || volume < 0.01) return;
    this.hoofActiveUntilSec = Math.max(this.hoofActiveUntilSec, now + 0.22);
    this.hoofLastVol = Math.max(this.hoofLastVol, volume);
    [0, 0.14].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = idx === 0 ? 410 : 340;
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(120, now + offset + 0.055);

      gain.gain.setValueAtTime(volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.065);

      osc.connect(gain);
      this.connectWithOptionalPan(gain, pan);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  private playCarriageClatter(now: number, intensity: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || intensity < 0.03) return;
    const hoofVol = Math.min(0.11, 0.025 + intensity * 0.07);
    this.hoofActiveUntilSec = Math.max(this.hoofActiveUntilSec, now + 0.48);
    this.hoofLastVol = Math.max(this.hoofLastVol, hoofVol);

    // 4-beat iron-shod trotting hoof cadence
    const hoofOffsets = [0, 0.13, 0.28, 0.41];
    hoofOffsets.forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const base = idx % 2 === 0 ? 440 : 365;
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(135, now + offset + 0.05);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(hoofVol, now + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);

      osc.connect(gain);
      this.connectWithOptionalPan(gain, pan);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });

    // Wooden spoked-wheel cobble rattle & iron-tyre clack
    if (this.noiseBuffer) {
      const rattleSrc = this.ctx.createBufferSource();
      rattleSrc.buffer = this.noiseBuffer;
      const rattleFilt = this.ctx.createBiquadFilter();
      rattleFilt.type = 'bandpass';
      rattleFilt.frequency.setValueAtTime(480 + this.rng.next() * 140, now);
      rattleFilt.Q.value = 1.9;
      const rattleGain = this.ctx.createGain();
      const rVol = Math.min(0.075, 0.016 + intensity * 0.052);
      rattleGain.gain.setValueAtTime(0.001, now);
      rattleGain.gain.linearRampToValueAtTime(rVol, now + 0.06);
      rattleGain.gain.setValueAtTime(rVol * 0.75, now + 0.34);
      rattleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);

      rattleSrc.connect(rattleFilt);
      rattleFilt.connect(rattleGain);
      this.connectWithOptionalPan(rattleGain, pan);
      rattleSrc.start(now, this.rng.next() * 1.4, 0.56);
    }
  }

  private playCricketChirp(now: number, intensity: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || intensity < 0.05) return;
    const pulses = this.rng.next() < 0.65 ? 4 : 3;
    const baseFreq = 4150 + this.rng.next() * 480;
    const vol = Math.min(0.055, 0.015 + intensity * 0.036);

    for (let p = 0; p < pulses; p++) {
      const t0 = now + p * 0.044;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.linearRampToValueAtTime(baseFreq * 1.03, t0 + 0.022);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0005, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.028);

      osc.connect(gain);
      this.connectWithOptionalPan(gain, pan);
      osc.start(t0);
      osc.stop(t0 + 0.032);
    }
  }

  private playHandCrankChug(now: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playHorseSnort(now: number, intensity: number, pan: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || intensity < 0.1) return;
    const vol = Math.min(0.18, 0.05 + intensity * 0.12);
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    filt.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    nSrc.connect(filt);
    filt.connect(gain);
    this.connectWithOptionalPan(gain, pan);
    nSrc.start(now, this.rng.next() * 1.2, 0.32);
  }

  private playTrainWhistle(now: number, proximity: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || proximity < 0.12) return;
    const vol = Math.min(0.14, 0.03 + proximity * 0.11);
    [311.13, 392.0].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.98, now);
      osc.frequency.linearRampToValueAtTime(freq, now + 0.08);
      osc.frequency.setValueAtTime(freq, now + 0.85);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 1.15);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.09);
      gain.gain.setValueAtTime(vol * 0.85, now + 0.82);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      osc.connect(gain);
      this.connectWithOptionalPan(gain, pan);
      osc.start(now);
      osc.stop(now + 1.24);
    });
  }

  private playCivicBellChime(now: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    [523.25, 659.25].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.65);

      gain.gain.setValueAtTime(0.001, now + idx * 0.65);
      gain.gain.linearRampToValueAtTime(0.045, now + idx * 0.65 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.65 + 1.8);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.65);
      osc.stop(now + idx * 0.65 + 1.85);
    });
  }

  private playDogBark(now: number, intensity: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || intensity < 0.05) return;
    const barkCount = this.rng.next() < 0.62 ? 2 : 1;
    const pitchScale = 0.88 + this.rng.next() * 0.28;
    const vol = Math.min(0.24, 0.06 + intensity * 0.16);

    for (let b = 0; b < barkCount; b++) {
      const t0 = now + b * 0.175;
      const osc = this.ctx.createOscillator();
      const sub = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';
      const fStart = (470 + this.rng.next() * 70) * pitchScale;
      const fEnd = (175 + this.rng.next() * 35) * pitchScale;
      osc.frequency.setValueAtTime(fStart * 0.85, t0);
      osc.frequency.exponentialRampToValueAtTime(fStart, t0 + 0.018);
      osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + 0.11);

      sub.frequency.setValueAtTime(fStart * 0.5, t0);
      sub.frequency.exponentialRampToValueAtTime(fEnd * 0.5, t0 + 0.11);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920 * pitchScale, t0);
      filter.frequency.exponentialRampToValueAtTime(420 * pitchScale, t0 + 0.11);
      filter.Q.value = 2.6;

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.125);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      this.connectWithOptionalPan(gain, pan);

      osc.start(t0);
      sub.start(t0);
      osc.stop(t0 + 0.135);
      sub.stop(t0 + 0.135);

      if (this.noiseBuffer) {
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = this.noiseBuffer;
        const nFilt = this.ctx.createBiquadFilter();
        nFilt.type = 'bandpass';
        nFilt.frequency.value = 1150 * pitchScale;
        nFilt.Q.value = 1.6;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.001, t0);
        nGain.gain.linearRampToValueAtTime(vol * 0.42, t0 + 0.01);
        nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
        nSrc.connect(nFilt);
        nFilt.connect(nGain);
        this.connectWithOptionalPan(nGain, pan);
        nSrc.start(t0, this.rng.next() * 1.5, 0.09);
      }
    }
  }

  private playSheepBleat(now: number, intensity: number, pan: number): void {
    if (!this.ctx || !this.masterGain || this.muted || intensity < 0.05) return;
    const dur = 0.44 + this.rng.next() * 0.22;
    const baseFreq = 215 + this.rng.next() * 68;
    const vol = Math.min(0.20, 0.055 + intensity * 0.14);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq * 0.94, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.06, now + dur * 0.28);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.88, now + dur);

    const vib = this.ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.value = 22 + this.rng.next() * 6;
    const vibGain = this.ctx.createGain();
    vibGain.gain.value = 18;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(760 + this.rng.next() * 190, now);
    formant.Q.value = 3.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.05);
    gain.gain.setValueAtTime(vol * 0.88, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(formant);
    formant.connect(gain);
    this.connectWithOptionalPan(gain, pan);

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.02);
    vib.stop(now + dur + 0.02);
  }

  public playBackfirePop(): void {
    this.init();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(680, now);
    filt.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    nSrc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    nSrc.start(now, this.rng.next() * 1.5, 0.18);

    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.12);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.28, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thump.connect(tGain);
    tGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.14);
  }

  public playCrankKickback(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playErrandChime(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.68);
    });
  }

  public playPassengerBell(isBoarding: boolean): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isBoarding ? [523.25, 659.25, 783.99] : [783.99, 523.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.36);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.4);
    });
  }

  public playPassengerSheepBleat(mood: 'happy' | 'alarmed' | 'indignant' | 'curious' = 'happy'): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Multi-syllable expressive sheep bleat cadence ("baa-baa" / "baa?" / "maaa-aaa")
    const playSyllable = (
      offset: number,
      dur: number,
      baseFreq: number,
      endFreq: number,
      vol: number,
      vibRate: number
    ) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.linearRampToValueAtTime(endFreq, t0 + dur * 0.85);

      const vib = this.ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(vibRate, t0);
      const vibGain = this.ctx.createGain();
      vibGain.gain.setValueAtTime(baseFreq * 0.055, t0);
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      const ampVib = this.ctx.createOscillator();
      ampVib.type = 'sine';
      ampVib.frequency.setValueAtTime(vibRate * 0.92, t0);
      const ampDepth = this.ctx.createGain();
      ampDepth.gain.setValueAtTime(vol * 0.24, t0);

      const nasal = this.ctx.createBiquadFilter();
      nasal.type = 'bandpass';
      nasal.frequency.setValueAtTime(baseFreq * 2.9, t0);
      nasal.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.032);
      gain.gain.setValueAtTime(vol * 0.86, t0 + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      ampVib.connect(ampDepth);
      ampDepth.connect(gain.gain);

      osc.connect(nasal);
      nasal.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t0);
      vib.start(t0);
      ampVib.start(t0);
      osc.stop(t0 + dur + 0.03);
      vib.stop(t0 + dur + 0.03);
      ampVib.stop(t0 + dur + 0.03);
    };

    if (mood === 'alarmed') {
      playSyllable(0.0, 0.14, 345, 390, 0.28, 28);
      playSyllable(0.17, 0.14, 360, 415, 0.30, 30);
      playSyllable(0.34, 0.34, 385, 340, 0.34, 26);
    } else if (mood === 'indignant') {
      playSyllable(0.0, 0.18, 275, 255, 0.26, 22);
      playSyllable(0.22, 0.36, 265, 222, 0.31, 20);
    } else if (mood === 'curious') {
      playSyllable(0.0, 0.15, 290, 315, 0.24, 24);
      playSyllable(0.19, 0.28, 300, 355, 0.28, 23);
    } else {
      playSyllable(0.0, 0.16, 305, 315, 0.25, 23);
      playSyllable(0.20, 0.26, 315, 295, 0.27, 22);
    }
  }

  public playKiwiCall(pan = 0): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Authentic shrill upward nocturnal kiwi whistle ("keee-weee!")
    [0, 0.21].forEach((offset, idx) => {
      if (!this.ctx) return;
      const t0 = now + offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const f0 = idx === 0 ? 1850 : 2150;
      const f1 = idx === 0 ? 2950 : 3450;
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(f1, t0 + 0.14);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.17);
      osc.connect(g);
      this.connectWithOptionalPan(g, pan);
      osc.start(t0);
      osc.stop(t0 + 0.19);
    });
  }

  public playBarrelThump(intensity = 0.85, pan = 0): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const lvl = Math.max(0.2, Math.min(1, intensity));

    // Hollow coopered oak cask boom + stave rattle
    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(145, now);
    boom.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38 * lvl, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    boom.connect(g);
    this.connectWithOptionalPan(g, pan);
    boom.start(now);
    boom.stop(now + 0.26);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 540;
      bp.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.24 * lvl, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      n.connect(bp);
      bp.connect(ng);
      this.connectWithOptionalPan(ng, pan);
      n.start(now);
      n.stop(now + 0.16);
    }
  }

  public playBagpipeDeflateCrash(pan = 0): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Cushioned thud
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.32, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thump.connect(tGain);
    this.connectWithOptionalPan(tGain, pan);
    thump.start(now);
    thump.stop(now + 0.24);

    // Deflating tartan airbag groan (pitch sags steeply downward)
    [233.08, 493.88].forEach((startFreq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startFreq * 1.12, now);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.24, now + 1.25);

      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1250, now);
      filt.frequency.exponentialRampToValueAtTime(260, now + 1.25);
      filt.Q.value = 2.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.28 : 0.24, now + 0.04);
      g.gain.setValueAtTime(idx === 0 ? 0.21 : 0.18, now + 0.7);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.32);

      osc.connect(filt);
      filt.connect(g);
      this.connectWithOptionalPan(g, pan);
      osc.start(now);
      osc.stop(now + 1.35);
    });
  }

  private playCrankRatchetClick(now: number): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    [0, 0.068].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = idx === 0 ? 1950 : 2350;
      filt.Q.value = 5.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.11, now + offset + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.042);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start(now + offset);
      src.stop(now + offset + 0.05);
    });
  }

  public playGearBandClunk(gear: string): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = gear === 'HIGH' ? 142 : gear === 'REV' ? 98 : gear === 'LOW' ? 122 : 165;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.58, now + 0.085);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.17, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 3.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.09, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      nSrc.start(now);
      nSrc.stop(now + 0.07);
    }
  }

  public playPoliceWhistle(pan = 0): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2950, now);

    const peaLfo = this.ctx.createOscillator();
    peaLfo.type = 'sine';
    peaLfo.frequency.value = 26;
    const peaGain = this.ctx.createGain();
    peaGain.gain.value = 240;
    peaLfo.connect(peaGain);
    peaGain.connect(osc.frequency);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.04);
    g.gain.setValueAtTime(0.16, now + 0.28);
    g.gain.linearRampToValueAtTime(0.02, now + 0.34);
    g.gain.linearRampToValueAtTime(0.17, now + 0.40);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    osc.connect(g);
    this.connectWithOptionalPan(g, pan);
    osc.start(now);
    peaLfo.start(now);
    osc.stop(now + 0.75);
    peaLfo.stop(now + 0.75);
  }

  public playWaterStandpipeCool(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const splashSrc = this.ctx.createBufferSource();
    splashSrc.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1600, now);
    filt.frequency.exponentialRampToValueAtTime(520, now + 0.85);
    filt.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    splashSrc.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    splashSrc.start(now);
    splashSrc.stop(now + 1.0);
  }

  /**
   * U-031: the car hits the harbour. A heavy low thump, a broad white-noise crash that falls in pitch,
   * and the patter of spray coming back down. Strength 0..1 from the plunge record.
   */
  public playHarbourSplash(strength = 0.7): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const k = Math.max(0.3, Math.min(1, strength));

    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(95, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(0.42 * k, now + 0.02);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.5);

    const crash = this.ctx.createBufferSource();
    crash.buffer = this.noiseBuffer;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.setValueAtTime(2400, now);
    cf.frequency.exponentialRampToValueAtTime(380, now + 1.3);
    cf.Q.value = 0.7;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.34 * k, now + 0.03);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    crash.connect(cf);
    cf.connect(cg);
    cg.connect(this.masterGain);
    crash.start(now);
    crash.stop(now + 1.6);

    const patter = this.ctx.createBufferSource();
    patter.buffer = this.noiseBuffer;
    const pf = this.ctx.createBiquadFilter();
    pf.type = 'highpass';
    pf.frequency.value = 3200;
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.001, now + 0.35);
    pg.gain.linearRampToValueAtTime(0.1 * k, now + 0.55);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    patter.connect(pf);
    pf.connect(pg);
    pg.connect(this.masterGain);
    patter.start(now + 0.3);
    patter.stop(now + 2.0);
  }

  /** U-031: one bubble breaking at the surface: a short rising blip, quiet. */
  public playHarbourBubble(level = 0.5): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Golden-ratio walk over the pitch range: varied, but the same sequence every run (QA repeatability).
    this.harbourBubbleSeq = (this.harbourBubbleSeq + 0.618034) % 1;
    const f0 = 260 + this.harbourBubbleSeq * 380;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.2, now + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.05 * Math.max(0.2, Math.min(1, level)), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private playSteamerFoghorn(now: number, intensity: number, pan = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const peak = Math.min(0.16, 0.04 + intensity * 0.11);
    [118, 177].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.97, now + 1.45);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 390;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? peak : peak * 0.55, now + 0.18);
      g.gain.setValueAtTime(idx === 0 ? peak * 0.9 : peak * 0.5, now + 1.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      osc.connect(lp);
      lp.connect(g);
      this.connectWithOptionalPan(g, pan);
      osc.start(now);
      osc.stop(now + 1.6);
    });
  }

  public update(state: VehicleState, env: EnvironmentState, spatial?: SpatialTrafficAudioHints): void {
    if (!this.initialized || !this.ctx || this.paused) return;
    const now = this.ctx.currentTime;

    // Model T coil-box trembler buzz when ignition is ON prior to starting
    const coilActive = state.ignitionOn && !state.engineRunning && state.crankingProgress === 0;
    if (coilActive) {
      if (!this.wasCoilActive) {
        this.coilBuzzGain?.gain.cancelScheduledValues(now);
      }
      this.coilBuzzGain?.gain.setTargetAtTime(0.024, now, 0.04);
      this.wasCoilActive = true;
    } else {
      if (this.wasCoilActive) {
        this.coilBuzzGain?.gain.cancelScheduledValues(now);
        this.coilBuzzGain?.gain.setValueAtTime(0, now);
        this.wasCoilActive = false;
      } else {
        this.coilBuzzGain?.gain.cancelScheduledValues(now);
        this.coilBuzzGain?.gain.setValueAtTime(0, now);
      }
    }

    // Mechanical hand-crank compression chug + ratchet click while cranking
    if (state.ignitionOn && !state.engineRunning && state.crankingProgress > 0 && now >= this.nextCrankChugAt) {
      this.nextCrankChugAt = now + 0.24;
      this.playHandCrankChug(now);
      this.playCrankRatchetClick(now);
    }

    // Radiator boiling steam hiss (silent when engine is off unless actively boiling over)
    const steamVol = state.isOverheating
      ? 0.055
      : state.engineRunning && state.engineTempC > 95
        ? ((state.engineTempC - 95) / 5.5) * 0.028
        : 0;
    this.steamHissGain?.gain.setTargetAtTime(steamVol, now, 0.16);

    const speechDuckActive = this.isSpeechBusy();
    const engineDuckMul = speechDuckActive ? 0.5 : 1.0; // ~ -6 dB under speech
    const engineDuckTau = speechDuckActive ? 0.05 : 0.12; // ~150 ms attack, <=0.5 s release
    const ambDuckMul = speechDuckActive ? 0.65 : 1.0;
    const ambDuckTau = speechDuckActive ? 0.06 : 0.14;

    // Player Model T Engine Audio: hard-anchored ramp to exact zero when engineRunning is false
    if (!state.engineRunning) {
      if (this.wasEngineRunning) {
        this.wasEngineRunning = false;
        this.engineShutoffUntil = now + 0.12;
        if (this.engineGain) {
          const g = this.engineGain.gain;
          if (typeof g.cancelAndHoldAtTime === 'function') {
            g.cancelAndHoldAtTime(now);
          } else {
            g.cancelScheduledValues(now);
            g.setValueAtTime(Math.min(0.45, Math.max(0, g.value)), now);
          }
          g.linearRampToValueAtTime(0, this.engineShutoffUntil);
          g.setValueAtTime(0, this.engineShutoffUntil + 0.01);
        }
        if (this.engineOsc) {
          const f = this.engineOsc.frequency;
          if (typeof f.cancelAndHoldAtTime === 'function') f.cancelAndHoldAtTime(now);
          else {
            f.cancelScheduledValues(now);
            f.setValueAtTime(f.value, now);
          }
          f.linearRampToValueAtTime(4, this.engineShutoffUntil);
        }
        if (this.engineSubOsc) {
          const f2 = this.engineSubOsc.frequency;
          if (typeof f2.cancelAndHoldAtTime === 'function') f2.cancelAndHoldAtTime(now);
          else {
            f2.cancelScheduledValues(now);
            f2.setValueAtTime(f2.value, now);
          }
          f2.linearRampToValueAtTime(8, this.engineShutoffUntil);
        }
        if (this.gearWhineGain) {
          const wg = this.gearWhineGain.gain;
          wg.cancelScheduledValues(now);
          wg.setValueAtTime(0, now);
        }
      } else if (now >= this.engineShutoffUntil) {
        this.engineGain?.gain.cancelScheduledValues(now);
        this.engineGain?.gain.setValueAtTime(0, now);
        this.gearWhineGain?.gain.cancelScheduledValues(now);
        this.gearWhineGain?.gain.setValueAtTime(0, now);
      }
    } else {
      this.wasEngineRunning = true;
      const firingHz = Math.max(12, (state.rpm / 60) * 2);
      this.engineOsc?.frequency.setTargetAtTime(firingHz, now, 0.04);
      this.engineSubOsc?.frequency.setTargetAtTime(firingHz * 2, now, 0.04);

      const loadFilter = 140 + (state.rpm / 2000) * 320 + state.handThrottle * 160;
      this.engineFilter?.frequency.setTargetAtTime(loadFilter, now, 0.05);

      const engVol = (0.22 + state.handThrottle * 0.2) * engineDuckMul;
      this.engineGain?.gain.setTargetAtTime(engVol, now, engineDuckTau);

      if (state.gear === 'LOW' || state.gear === 'REV') {
        const whineFreq = 160 + state.speedMph * 22;
        const whineVol = Math.min(0.08, 0.015 + state.speedMph * 0.005) * engineDuckMul;
        this.gearWhineOsc?.frequency.setTargetAtTime(whineFreq, now, 0.05);
        this.gearWhineGain?.gain.setTargetAtTime(whineVol, now, engineDuckTau);
      } else {
        this.gearWhineGain?.gain.setTargetAtTime(0, now, 0.06);
      }
    }

    // Tire/surface roll noise: higher crisp gravel/timber frequency so coasting never mimics an exhaust rumble
    const speedFactor = Math.min(1, state.speedMps / 12);
    let surfaceFreq = 260;
    let surfaceGain = 0.11;
    if (state.currentSurface === 'cobbles') {
      surfaceFreq = 210;
      surfaceGain = 0.22;
    } else if (state.currentSurface === 'gravel') {
      surfaceFreq = 420;
      surfaceGain = 0.24;
    } else if (state.currentSurface === 'mud') {
      surfaceFreq = 320;
      surfaceGain = 0.18;
    } else if (state.currentSurface === 'wharf') {
      surfaceFreq = 240;
      surfaceGain = 0.18;
    }
    this.roadFilter?.frequency.setTargetAtTime(surfaceFreq + speedFactor * 220, now, 0.06);
    const targetRoadGain =
      state.speedMps < 0.45 ? 0 : Math.pow(speedFactor, 1.35) * surfaceGain * (1 - env.snowCover * 0.35);
    if (targetRoadGain === 0 && this.roadGain) {
      this.roadGain.gain.setTargetAtTime(0, now, 0.03);
    } else {
      this.roadGain?.gain.setTargetAtTime(targetRoadGain * ambDuckMul, now, speechDuckActive ? 0.05 : 0.12);
    }

    // Active skid / brake lockup tyre scrub & gravel crunch
    const maxSlip = Math.max(
      state.wheels[0].slipRatio,
      state.wheels[1].slipRatio,
      state.wheels[2].slipRatio,
      state.wheels[3].slipRatio
    );
    let scrubFreq = 1140;
    let scrubPeak = 0.18;
    if (state.currentSurface === 'mud') {
      scrubFreq = 440;
      scrubPeak = 0.15;
    } else if (env.weather === 'rainy' || env.wetness > 0.45) {
      scrubFreq = 920;
      scrubPeak = 0.17;
    } else if (state.currentSurface === 'gravel') {
      scrubFreq = 1520;
      scrubPeak = 0.22;
    }
    this.tyreScrubFilter?.frequency.setTargetAtTime(scrubFreq, now, 0.05);
    const slipAbove = Math.max(0, Math.min(1, (maxSlip - 0.24) / 0.65));
    const targetScrubGain =
      !this.muted && maxSlip > 0.24 && state.speedMps > 1.6
        ? slipAbove * Math.max(0.28, Math.min(1, state.speedMps / 6.5)) * scrubPeak
        : 0;
    this.tyreScrubGain?.gain.setTargetAtTime(targetScrubGain, now, 0.04);

    // Rain patter & coastal wind (zero wind/rain noise floor when calm or sunny)
    const targetRainVol = env.weather === 'rainy' ? 0.11 : 0;
    this.rainGain?.gain.setTargetAtTime(targetRainVol, now, 0.2);

    const targetWindVol =
      env.weather === 'windy'
        ? Math.min(0.13, 0.035 + env.windMps * 0.0045)
        : env.weather === 'snowy' || env.weather === 'rainy'
          ? 0.022
          : 0;
    this.windFilter?.frequency.setTargetAtTime(280 + env.windMps * 14, now, 0.2);
    this.windGain?.gain.setTargetAtTime(targetWindVol, now, 0.22);

    // Dynamic Solar Time-of-Day Curves (Dawn -> Bustling Market Day -> Dusk -> Quiet Night)
    const daySpan = Math.max(6, env.sunsetHour - env.sunriseHour);
    const sunAngle = ((env.timeHour - env.sunriseHour) / daySpan) * Math.PI;
    const sunSin = Math.sin(sunAngle);
    const dayFactor = Math.max(0, Math.min(1, (sunSin + 0.12) / 0.58));
    const marketPeakFactor = Math.max(0, Math.min(1, sunSin * 1.15));
    const nightFactor = Math.max(0, Math.min(1, (-sunSin + 0.18) / 0.52));

    const crowdProx = spatial?.crowdProximity ?? 0;
    const densityScale = Math.min(1.5, 0.65 + (spatial?.crowdDensity ?? 4) * 0.1);
    const crowdTimeScale = 0.12 + 0.88 * dayFactor;
    const targetCrowdVol = crowdProx <= 0.04 ? 0 : crowdProx * 0.15 * densityScale * crowdTimeScale;
    this.crowdGain?.gain.setTargetAtTime(targetCrowdVol * ambDuckMul, now, ambDuckTau);
    this.crowdFormantLow?.frequency.setTargetAtTime(390 + crowdProx * 120, now, 0.2);
    this.crowdPanner?.pan.setTargetAtTime(spatial?.crowdPan ?? 0, now, 0.12);

    // Daytime Market Chatter & Merchant Hubbub strictly gated by crowd proximity (eliminates idle static)
    const targetMarketVol =
      dayFactor < 0.02 || crowdProx < 0.06
        ? 0
        : crowdProx * 0.055 * dayFactor * (0.45 + 0.55 * marketPeakFactor);
    this.marketBustleGain?.gain.setTargetAtTime(targetMarketVol * ambDuckMul, now, speechDuckActive ? 0.08 : 0.15);
    const targetCityAmbVol = crowdProx < 0.1 ? 0 : (crowdProx - 0.1) * 0.012 * dayFactor;
    this.cityAmbGain?.gain.setTargetAtTime(targetCityAmbVol * ambDuckMul, now, speechDuckActive ? 0.08 : 0.15);

    const targetNightHumVol = nightFactor < 0.02 ? 0 : nightFactor * 0.042;
    this.nightHumGain?.gain.setTargetAtTime(targetNightHumVol * ambDuckMul, now, speechDuckActive ? 0.08 : 0.18);

    const harbourProx = spatial?.harbourProximity ?? 0;
    this.surfGain?.gain.setTargetAtTime(
      (harbourProx < 0.06 ? 0 : harbourProx * 0.08) * ambDuckMul,
      now,
      speechDuckActive ? 0.08 : 0.18
    );
    this.surfPanner?.pan.setTargetAtTime(spatial?.harbourPan ?? 0, now, 0.2);
    if (harbourProx > 0.35 && now >= this.nextFoghornAt) {
      this.nextFoghornAt = now + 28 + this.rng.next() * 14;
      this.playSteamerFoghorn(now, harbourProx, spatial?.harbourPan ?? 0);
    }

    // Harbour shunting locomotive chuff only audible near Sumpter Wharf siding
    const trainProx = spatial?.trainProximity ?? 0;
    const targetTrainVol = trainProx < 0.32 ? 0 : Math.pow((trainProx - 0.32) / 0.68, 1.5) * 0.065 * (0.4 + 0.6 * dayFactor);
    this.trainChuffGain?.gain.setTargetAtTime(targetTrainVol, now, 0.18);
    this.trainPanner?.pan.setTargetAtTime(spatial?.trainPan ?? 0, now, 0.15);

    // Passing rival touring car (only briefly within 12m, distinct pitch so it doesn't mimic player's parked car)
    const carProx = spatial?.otherCarProximity ?? 0;
    const rivalVol = carProx < 0.28 ? 0 : Math.pow((carProx - 0.28) / 0.72, 2) * 0.028;
    this.rivalCarGain?.gain.setTargetAtTime(rivalVol, now, 0.08);
    this.rivalCarOsc?.frequency.setTargetAtTime(72 + carProx * 22, now, 0.1);
    this.rivalCarPanner?.pan.setTargetAtTime(spatial?.otherCarPan ?? 0, now, 0.1);

    // Daytime Seabirds & Nighttime Crickets
    if (now >= this.nextGullAt) {
      this.nextGullAt = now + 4.5 + this.rng.next() * 6.5;
      if (dayFactor > 0.25 && (harbourProx > 0.12 || env.weather !== 'rainy')) {
        this.playSeagullCall(now, (0.016 + harbourProx * 0.042) * dayFactor, spatial?.harbourPan ?? 0);
      }
    }

    if (now >= this.nextCricketAt) {
      this.nextCricketAt = now + (nightFactor > 0.5 ? 0.45 + this.rng.next() * 0.85 : 1.4);
      const cricketWeatherOk = env.weather !== 'snowy' && env.temperatureC > 2;
      const rainDamp = env.weather === 'rainy' ? 0.35 : 1.0;
      if (nightFactor > 0.22 && cricketWeatherOk) {
        const pan = (this.rng.next() * 2 - 1) * 0.82;
        this.playCricketChirp(now, nightFactor * rainDamp, pan);
      }
    }

    // Daytime Horse-Drawn Carriage & Dray Clatter + Hoofbeats
    const drayProx = spatial?.drayProximity ?? 0;
    if (now >= this.nextCarriageClatterAt) {
      this.nextCarriageClatterAt = now + (drayProx > 0.25 ? 0.85 + this.rng.next() * 0.6 : 2.8 + this.rng.next() * 2.8);
      if (drayProx > 0.08) {
        this.playCarriageClatter(now, drayProx * (0.45 + 0.55 * dayFactor), spatial?.drayPan ?? 0);
      } else if (dayFactor > 0.22) {
        const ambientClatter = dayFactor * (0.28 + 0.38 * marketPeakFactor);
        const pan = (this.rng.next() * 2 - 1) * 0.78;
        this.playCarriageClatter(now, ambientClatter, pan);
      }
    }

    if (now >= this.nextHoofAt) {
      this.nextHoofAt = now + 2.2 + this.rng.next() * 3.8;
      const horseProx = spatial?.horseProximity ?? 0;
      if (horseProx > 0.22 && dayFactor > 0.15) {
        this.playHoofClipClop(now, (0.02 + horseProx * 0.055) * dayFactor, spatial?.horsePan ?? 0);
      }
    }

    const horseStartle = spatial?.horseStartleIntensity ?? 0;
    if (horseStartle > 0.25 && now >= this.nextHorseSnortAt) {
      this.nextHorseSnortAt = now + 2.8 + this.rng.next() * 1.4;
      this.playHorseSnort(now, horseStartle, spatial?.horsePan ?? 0);
    }

    if (trainProx > 0.16 && now >= this.nextTrainWhistleAt) {
      this.nextTrainWhistleAt = now + 18 + this.rng.next() * 10;
      this.playTrainWhistle(now, trainProx, spatial?.trainPan ?? 0);
    }

    if (now >= this.nextChimeAt) {
      this.nextChimeAt = now + 22 + this.rng.next() * 14;
      this.playCivicBellChime(now);
    }

    const barkIntensity = spatial?.dogBarkIntensity ?? 0;
    if (barkIntensity > 0.08 && now >= this.nextDogBarkAt) {
      const interval = Math.max(0.32, 0.78 - barkIntensity * 0.42) + this.rng.next() * 0.22;
      this.nextDogBarkAt = now + interval;
      this.playDogBark(now, barkIntensity, spatial?.dogPan ?? 0);
    }

    const sheepPanic = spatial?.sheepPanicIntensity ?? 0;
    if (sheepPanic > 0.08 && now >= this.nextSheepBleatAt) {
      const interval = Math.max(0.38, 0.96 - sheepPanic * 0.5) + this.rng.next() * 0.35;
      this.nextSheepBleatAt = now + interval;
      this.playSheepBleat(now, sheepPanic, spatial?.sheepPan ?? 0);
    }

    // Highland Bagpipes proximity & panicked weird-noise chase modulation (hard zero when knocked down)
    const piperProx = spatial?.piperProximity ?? 0;
    const piperPanic = spatial?.piperPanicLevel ?? 0;
    const piperDown = spatial?.piperDown ?? false;
    if (piperDown) {
      if (!this.wasPiperDown && this.bagpipeGain) {
        const bg = this.bagpipeGain.gain;
        bg.cancelScheduledValues(now);
        if (this.ctx && this.ctx.state !== 'running') {
          bg.setValueAtTime(0, now);
          bg.value = 0;
        } else {
          bg.setValueAtTime(Math.min(1, Math.max(0, bg.value)), now);
          bg.linearRampToValueAtTime(0, now + 0.035);
          bg.setValueAtTime(0, now + 0.04);
        }
      } else if (this.bagpipeGain) {
        this.bagpipeGain.gain.cancelScheduledValues(now);
        this.bagpipeGain.gain.setValueAtTime(0, now);
        this.bagpipeGain.gain.value = 0;
      }
      this.wasPiperDown = true;
    } else {
      if (this.wasPiperDown && this.bagpipeGain) {
        this.bagpipeGain.gain.cancelScheduledValues(now);
        this.wasPiperDown = false;
      }
      const targetPipeGain = piperProx <= 0.01 ? 0 : Math.pow(piperProx, 0.85) * (0.62 + piperPanic * 0.2);
      this.bagpipeGain?.gain.setTargetAtTime(targetPipeGain, now, 0.08);
    }
    this.bagpipePanner?.pan.setTargetAtTime(spatial?.piperPan ?? 0, now, 0.09);

    if (!piperDown && piperProx > 0.02) {
      if (piperPanic > 0.2) {
        // Wobbly over-pressurized drones as Angus sprints away
        const wobble = Math.sin(now * 27) * (8 * piperPanic);
        const sag = Math.sin(now * 11) * (16 * piperPanic);
        this.bagpipeDroneBass?.frequency.setTargetAtTime(116.54 + sag * 0.45, now, 0.03);
        this.bagpipeDroneTenor1?.frequency.setTargetAtTime(233.08 + wobble + sag, now, 0.03);
        this.bagpipeDroneTenor2?.frequency.setTargetAtTime(233.9 - wobble + sag, now, 0.03);
      } else {
        this.bagpipeDroneBass?.frequency.setTargetAtTime(116.54, now, 0.08);
        this.bagpipeDroneTenor1?.frequency.setTargetAtTime(233.08, now, 0.08);
        this.bagpipeDroneTenor2?.frequency.setTargetAtTime(233.9, now, 0.08);
      }

      if (now >= this.nextPiperNoteAt) {
        // Traditional Bb Mixolydian Scottish bagpipe chanter pitches
        const chanterScale = [466.16, 523.25, 587.33, 622.25, 698.46, 783.99, 830.61, 932.33];
        const marchPhrase = [0, 2, 4, 5, 4, 2, 3, 2, 0, 1, 2, 4, 6, 5, 4, 2];
        if (piperPanic > 0.2) {
          // Weird, frantic, squeaky erratic bagpipe squawks while running away
          this.nextPiperNoteAt = now + 0.055 + this.rng.next() * 0.075;
          const randIdx = Math.floor(this.rng.next() * chanterScale.length);
          const squeakMult = 1.08 + piperPanic * (0.18 + this.rng.next() * 0.46);
          const warble = (this.rng.next() - 0.5) * 95 * piperPanic;
          this.bagpipeChanterOsc?.frequency.setValueAtTime(chanterScale[randIdx] * squeakMult + warble, now);
        } else {
          // Crisp Scottish march cadence
          this.nextPiperNoteAt = now + (this.piperNoteIdx % 4 === 0 ? 0.28 : 0.2);
          const noteFreq = chanterScale[marchPhrase[this.piperNoteIdx % marchPhrase.length]];
          this.bagpipeChanterOsc?.frequency.setValueAtTime(noteFreq, now);
          this.piperNoteIdx += 1;
        }
      }
    }
  }

  public playHorn(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.hornActiveUntilSec = now + 0.36;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(375, now);
    osc1.frequency.exponentialRampToValueAtTime(340, now + 0.28);
    osc2.frequency.setValueAtTime(465, now);
    osc2.frequency.exponentialRampToValueAtTime(420, now + 0.28);

    filter.type = 'bandpass';
    filter.frequency.value = 780;
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.effectsGain ?? this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  }

  public playRaceCountdownTick(count: 3 | 2 | 1): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = count === 3 ? 440 : count === 2 ? 493.88 : 554.37;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    overtone.frequency.setValueAtTime(baseFreq * 2.01, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.3);
    overtone.stop(now + 0.3);
  }

  public playStarterPistolAndHorn(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Crisp 1914 starter pistol blank crack
    const crackDur = 0.22;
    const sampleCount = Math.floor(this.ctx.sampleRate * crackDur);
    const buf = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 3.2);
      data[i] = (this.rng.next() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.value = 0.9;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + crackDur);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + crackDur);

    // 2. Celebratory brass starting horn blast slightly after pistol crack
    const hStart = now + 0.05;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const hFilter = this.ctx.createBiquadFilter();
    const hGain = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(523.25, hStart);
    osc2.frequency.setValueAtTime(659.25, hStart);
    hFilter.type = 'bandpass';
    hFilter.frequency.value = 1040;
    hFilter.Q.value = 1.9;
    hGain.gain.setValueAtTime(0.001, hStart);
    hGain.gain.linearRampToValueAtTime(0.28, hStart + 0.03);
    hGain.gain.exponentialRampToValueAtTime(0.001, hStart + 0.56);
    osc1.connect(hFilter);
    osc2.connect(hFilter);
    hFilter.connect(hGain);
    hGain.connect(this.masterGain);
    osc1.start(hStart);
    osc2.start(hStart);
    osc1.stop(hStart + 0.58);
    osc2.stop(hStart + 0.58);
  }

  public playRaceFinishBell(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t0 = now + idx * 0.095;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.22, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    });
  }

  public getRecordingAudioStream(): MediaStream | null {
    this.init();
    if (!this.ctx || !this.masterGain) return null;
    if (typeof this.ctx.createMediaStreamDestination !== 'function') return null;
    if (!this.recordDest) {
      try {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.recordDest);
      } catch {
        return null;
      }
    }
    return this.recordDest.stream;
  }

  public getQaAudioSnapshot(): QaAudioSnapshot {
    let rms = 0;
    let peak = 0;
    let clipping = false;
    if (this.analyser && this.analyserTimeDomain && this.ctx && this.ctx.state === 'running') {
      this.analyser.getFloatTimeDomainData(this.analyserTimeDomain);
      let sumSq = 0;
      const buf = this.analyserTimeDomain;
      for (let i = 0; i < buf.length; i++) {
        const s = buf[i];
        sumSq += s * s;
        const absS = Math.abs(s);
        if (absS > peak) peak = absS;
      }
      rms = Math.sqrt(sumSq / buf.length);
      if (peak >= 0.985) {
        clipping = true;
        this.peakClipCount += 1;
      }
    }
    const nowSec = this.ctx?.currentTime ?? 0;
    const hornGain = this.ctx && nowSec < this.hornActiveUntilSec && !this.muted ? 0.35 : 0;
    const gullGain = this.ctx && nowSec < this.gullActiveUntilSec && !this.muted ? this.gullLastVol : 0;
    const hoovesGain = this.ctx && nowSec < this.hoofActiveUntilSec && !this.muted ? this.hoofLastVol : 0;

    return {
      initialized: this.initialized,
      muted: this.muted,
      contextState: this.ctx ? this.ctx.state : 'uninitialized',
      sampleRate: this.ctx?.sampleRate ?? 0,
      rms: Number(rms.toFixed(5)),
      peak: Number(peak.toFixed(5)),
      clipping,
      peakClipCount: this.peakClipCount,
      gains: {
        master: Number((this.masterGain?.gain.value ?? 0).toFixed(4)),
        engine: Number((this.engineGain?.gain.value ?? 0).toFixed(4)),
        gearWhine: Number((this.gearWhineGain?.gain.value ?? 0).toFixed(4)),
        horn: Number(hornGain.toFixed(4)),
        bagpipes: Number((this.bagpipeGain?.gain.value ?? 0).toFixed(4)),
        gull: Number(gullGain.toFixed(4)),
        ocean: Number((this.surfGain?.gain.value ?? 0).toFixed(4)),
        hoovesFootsteps: Number(hoovesGain.toFixed(4)),
        tyreScrub: Number((this.tyreScrubGain?.gain.value ?? 0).toFixed(4)),
        effects: Number((this.effectsGain?.gain.value ?? 0).toFixed(4)),
      },
      speechBusy: this.isSpeechBusy(),
      demoSpeechActive: this.isDemoSpeechActive(),
    };
  }

  public getQaSpeechLog(): QaSpeechLogEntry[] {
    return this.speechLog.map((e) => ({ ...e }));
  }

  public clearQaSpeechLog(): void {
    this.speechLog = [];
  }

  public dispose(): void {
    try {
      if (this.recordDest && this.masterGain) {
        try {
          this.masterGain.disconnect(this.recordDest);
        } catch {
          // ignore disconnect errors
        }
      }
      this.recordDest = null;
      this.analyser = null;
      this.analyserTimeDomain = null;
      this.effectsGain = null;
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.gearWhineOsc?.stop();
      this.coilBuzzOsc?.stop();
      this.steamHissSource?.stop();
      this.roadNoiseSource?.stop();
      this.tyreScrubSource?.stop();
      this.rainSource?.stop();
      this.windSource?.stop();
      this.crowdVoiceSource?.stop();
      this.chatterLfo?.stop();
      this.cityAmbSource?.stop();
      this.surfSource?.stop();
      this.trainChuffSource?.stop();
      this.trainLfo?.stop();
      this.rivalCarOsc?.stop();
      this.marketBustleSource?.stop();
      this.marketLfo?.stop();
      this.nightHumOsc1?.stop();
      this.nightHumOsc2?.stop();
      this.nightHumNoiseSource?.stop();
      this.bagpipeDroneBass?.stop();
      this.bagpipeDroneTenor1?.stop();
      this.bagpipeDroneTenor2?.stop();
      this.bagpipeChanterOsc?.stop();
      void this.ctx?.close();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', this.refreshVoices);
        this.markActiveSpeechCancelled('dispose');
        window.speechSynthesis.cancel();
      }
      this.voicesListenerBound = false;
    } catch {
      // ignore close errors
    }
    this.initialized = false;
    if (sharedSpeechEngine === this) {
      sharedSpeechEngine = null;
    }
  }
}
