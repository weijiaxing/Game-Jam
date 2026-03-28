/**
 * 粒子系统 - 《一念之间》
 * 支持模式：漂浮(float)、汇聚(converge)、爆炸(explode)、消散(dissolve)
 */

class Particle {
    constructor(x, y, options = {}) {
        this.x = x;
        this.y = y;
        this.vx = options.vx || (Math.random() - 0.5) * 0.5;
        this.vy = options.vy || -Math.random() * 0.3 - 0.1;
        this.size = options.size || Math.random() * 2.5 + 0.5;
        this.color = options.color || { r: 78, g: 205, b: 196 };
        this.alpha = options.alpha || Math.random() * 0.6 + 0.1;
        this.maxAlpha = this.alpha;
        this.life = options.life || Math.random() * 200 + 100;
        this.maxLife = this.life;
        this.decay = options.decay || 1;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.alpha = this.maxAlpha * (this.life / this.maxLife);
    }

    isDead() {
        return this.life <= 0 || this.alpha <= 0;
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.alpha);
        ctx.fillStyle = `rgb(${this.color.r}, ${this.color.g}, ${this.color.b})`;
        ctx.shadowBlur = this.size * 4;
        ctx.shadowColor = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, 0.5)`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

export class ParticleSystem {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.particles = [];
        this.mode = 'float';
        this.baseColor = { r: 78, g: 205, b: 196 };
        this.secondaryColor = { r: 168, g: 85, b: 247 };
        this.emitting = true;
        this.convergeTarget = null;
    }

    setColors(primary, secondary) {
        if (primary) this.baseColor = this._hexToRgb(primary);
        if (secondary) this.secondaryColor = this._hexToRgb(secondary);
    }

    _hexToRgb(hex) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return { r, g, b };
    }

    _randomColor() {
        const t = Math.random();
        return {
            r: Math.round(this.baseColor.r + (this.secondaryColor.r - this.baseColor.r) * t),
            g: Math.round(this.baseColor.g + (this.secondaryColor.g - this.baseColor.g) * t),
            b: Math.round(this.baseColor.b + (this.secondaryColor.b - this.baseColor.b) * t),
        };
    }

    setMode(mode) {
        this.mode = mode;
    }

    /**
     * 持续发射漂浮粒子（作为背景）
     */
    emitFloat(count = 1) {
        const w = this.canvas.width;
        const h = this.canvas.height;
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(
                Math.random() * w,
                h + 10,
                {
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: -Math.random() * 0.8 - 0.2,
                    size: Math.random() * 2 + 0.5,
                    color: this._randomColor(),
                    alpha: Math.random() * 0.4 + 0.05,
                    life: Math.random() * 300 + 200,
                    decay: 0.8,
                }
            ));
        }
    }

    /**
     * 汇聚效果 —— 粒子向中心收拢
     */
    emitConverge(count = 30) {
        const w = this.canvas.width;
        const h = this.canvas.height;
        const cx = w / 2;
        const cy = h / 2;

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * Math.max(w, h) * 0.6 + 100;
            const x = cx + Math.cos(angle) * dist;
            const y = cy + Math.sin(angle) * dist;
            const speed = Math.random() * 2 + 1;
            const toCenter = Math.atan2(cy - y, cx - x);

            this.particles.push(new Particle(x, y, {
                vx: Math.cos(toCenter) * speed,
                vy: Math.sin(toCenter) * speed,
                size: Math.random() * 3 + 1,
                color: this._randomColor(),
                alpha: Math.random() * 0.7 + 0.3,
                life: (dist / speed) * 0.8,
                decay: 1,
            }));
        }
    }

    /**
     * 爆炸效果 —— 从某点向外扩散
     */
    emitExplode(x, y, count = 40, options = {}) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * (options.force || 4) + 1;
            this.particles.push(new Particle(x, y, {
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: Math.random() * (options.maxSize || 3) + 1,
                color: options.color || this._randomColor(),
                alpha: Math.random() * 0.8 + 0.2,
                life: Math.random() * 60 + 30,
                decay: 1.5,
            }));
        }
    }

    /**
     * 发射击中小粒子
     */
    emitSpark(x, y, count = 8, color = null) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 3 + 1;
            this.particles.push(new Particle(x, y, {
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: Math.random() * 1.5 + 0.3,
                color: color || this._randomColor(),
                alpha: 0.9,
                life: Math.random() * 25 + 10,
                decay: 2,
            }));
        }
    }

    update() {
        // 背景模式持续发射
        if (this.emitting && this.mode === 'float') {
            if (Math.random() < 0.15) this.emitFloat(1);
        }

        if (this.mode === 'converge') {
            if (Math.random() < 0.3) this.emitConverge(3);
        }

        // 更新所有粒子
        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update();
            if (this.particles[i].isDead()) {
                this.particles.splice(i, 1);
            }
        }
    }

    render() {
        for (const p of this.particles) {
            p.draw(this.ctx);
        }
    }

    clear() {
        this.particles = [];
    }

    getCount() {
        return this.particles.length;
    }
}
