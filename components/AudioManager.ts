export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceOscillators: OscillatorNode[] = [];
  private isInitialized = false;
  
  constructor() {
    try {
      // Defer creation until user interaction if possible, or create suspended
      const CtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (CtxClass) {
        this.ctx = new CtxClass();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.4; // Master volume
        this.masterGain.connect(this.ctx.destination);
      }
    } catch (e) {
      console.warn("AudioContext not supported");
    }
  }

  async ensureContext() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.isInitialized && this.ctx) {
        this.startAmbience();
        this.isInitialized = true;
    }
  }

  startAmbience() {
     if (!this.ctx || !this.masterGain) return;
     
     // Low Drone
     const osc1 = this.ctx.createOscillator();
     const gain1 = this.ctx.createGain();
     osc1.type = 'sine';
     osc1.frequency.value = 60;
     gain1.gain.value = 0.05;
     osc1.connect(gain1);
     gain1.connect(this.masterGain);
     osc1.start();
     this.ambienceOscillators.push(osc1);

     // Atmosphere Noise (Wind/Echo)
     const bufferSize = this.ctx.sampleRate * 2;
     const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
     const data = buffer.getChannelData(0);
     for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.5;
     }

     const noise = this.ctx.createBufferSource();
     noise.buffer = buffer;
     noise.loop = true;
     
     const noiseFilter = this.ctx.createBiquadFilter();
     noiseFilter.type = 'lowpass';
     noiseFilter.frequency.value = 300;
     
     const noiseGain = this.ctx.createGain();
     noiseGain.gain.value = 0.08;
     
     // Slow modulation of wind volume
     const lfo = this.ctx.createOscillator();
     lfo.type = 'sine';
     lfo.frequency.value = 0.1; // 0.1 Hz swell
     const lfoGain = this.ctx.createGain();
     lfoGain.gain.value = 0.04; // modulation depth
     
     lfo.connect(lfoGain);
     lfoGain.connect(noiseGain.gain);
     lfo.start();

     noise.connect(noiseFilter);
     noiseFilter.connect(noiseGain);
     noiseGain.connect(this.masterGain);
     noise.start();
  }

  playFootstep(isPlayer: boolean) {
     if (!this.ctx || !this.masterGain) return;
     // Noise burst
     const duration = isPlayer ? 0.08 : 0.25;
     const freq = isPlayer ? 150 : 80; // Filter freq
     const vol = isPlayer ? 0.2 : 0.4;

     const osc = this.ctx.createOscillator();
     osc.type = 'triangle'; // Clicky
     osc.frequency.setValueAtTime(50, this.ctx.currentTime);
     
     const gain = this.ctx.createGain();
     gain.gain.setValueAtTime(0, this.ctx.currentTime);
     gain.gain.linearRampToValueAtTime(vol, this.ctx.currentTime + 0.01);
     gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
     
     const filter = this.ctx.createBiquadFilter();
     filter.type = 'lowpass';
     filter.frequency.setValueAtTime(freq, this.ctx.currentTime);
     filter.frequency.linearRampToValueAtTime(0, this.ctx.currentTime + duration);

     osc.connect(filter);
     filter.connect(gain);
     gain.connect(this.masterGain);
     
     osc.start();
     osc.stop(this.ctx.currentTime + duration);
  }

  playGoldCollect() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Magical Chime
    const playNote = (freq: number, delay: number) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);
        gain.gain.setValueAtTime(0, now + delay);
        gain.gain.linearRampToValueAtTime(0.3, now + delay + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.01, now + delay + 0.5);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + delay);
        osc.stop(now + delay + 0.5);
    };
    
    playNote(880, 0);
    playNote(1100, 0.1);
    playNote(1760, 0.2);
  }

  playTrap() {
    if (!this.ctx || !this.masterGain) return;
    // Metallic clang
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(200, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.4);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1000;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.4);
  }

  playHit() {
    if (!this.ctx || !this.masterGain) return;
    // Impact thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.2);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.3);
  }

  playGrowl(distance: number) {
    if (!this.ctx || !this.masterGain) return;
    // Distance attenuation (0-20m)
    const vol = Math.max(0, 1 - (distance / 20)) * 0.6;
    if (vol <= 0.05) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(30, this.ctx.currentTime + 1.2);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(vol, this.ctx.currentTime + 0.2);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 1.2);
    
    // Muffle if far
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200 + (vol * 1000); 

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start();
    osc.stop(this.ctx.currentTime + 1.2);
  }
}

export const audioManager = new AudioManager();
