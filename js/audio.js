/**
 * 音效合成 - 《一念之间》
 * 基于 Web Audio API，零外部依赖
 */

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.initialized = false;
        this.ambientNode = null;
        this.masterGain = null;
    }

    init() {
        if (this.initialized) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = 0.3;
            this.masterGain.connect(this.ctx.destination);
            this.initialized = true;
        } catch (e) {
            console.warn('Web Audio API 不可用:', e);
        }
    }

    _ensureCtx() {
        if (!this.initialized) this.init();
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        return this.initialized;
    }

    /**
     * 环境音 —— 低沉的持续嗡鸣
     */
    startAmbient() {
        if (!this._ensureCtx()) return;
        if (this.ambientNode) return;

        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.value = 55; // 低音A
        osc2.type = 'sine';
        osc2.frequency.value = 82.5; // 五度和声

        gain.gain.value = 0;
        gain.gain.linearRampToValueAtTime(0.08, this.ctx.currentTime + 3);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.masterGain);

        osc1.start();
        osc2.start();

        this.ambientNode = { osc1, osc2, gain };
    }

    stopAmbient() {
        if (!this.ambientNode) return;
        const { osc1, osc2, gain } = this.ambientNode;
        const now = this.ctx.currentTime;
        gain.gain.linearRampToValueAtTime(0, now + 1);
        setTimeout(() => {
            osc1.stop();
            osc2.stop();
        }, 1200);
        this.ambientNode = null;
    }

    /**
     * UI 点击音
     */
    playClick() {
        if (!this._ensureCtx()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 800;
        osc.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.08);
        gain.gain.value = 0.15;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.15);
    }

    /**
     * 收集/得分音
     */
    playCollect() {
        if (!this._ensureCtx()) return;
        const notes = [523, 659, 784]; // C5, E5, G5
        notes.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            gain.gain.value = 0.12;
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3 + i * 0.08);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(this.ctx.currentTime + i * 0.08);
            osc.stop(this.ctx.currentTime + 0.3 + i * 0.08);
        });
    }

    /**
     * 受伤/碰撞音
     */
    playHit() {
        if (!this._ensureCtx()) return;
        // 噪声爆发
        const bufferSize = this.ctx.sampleRate * 0.1;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        const gain = this.ctx.createGain();
        gain.gain.value = 0.2;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 400;
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        noise.start();
        noise.stop(this.ctx.currentTime + 0.15);
    }

    /**
     * 爆炸/破坏音
     */
    playExplode() {
        if (!this._ensureCtx()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 150;
        osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.4);
        gain.gain.value = 0.2;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.4);
    }

    /**
     * 结算/揭晓音（上升和弦）
     */
    playReveal() {
        if (!this._ensureCtx()) return;
        const notes = [261, 329, 392, 523, 659]; // C4 → E5
        notes.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            gain.gain.value = 0;
            const start = this.ctx.currentTime + i * 0.15;
            gain.gain.linearRampToValueAtTime(0.1, start + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.6);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(start);
            osc.stop(start + 0.6);
        });
    }

    /**
     * 平衡成功的持续和弦音
     */
    playBalance() {
        if (!this._ensureCtx()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 440;
        gain.gain.value = 0.05;
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.5);
    }
}
