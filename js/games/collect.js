/**
 * 收集模板 - 《一念之间》
 * 玩法：鼠标控制角色，追逐并收集飘散的记忆碎片
 */

import { BaseGame } from './base.js';

export class CollectGame extends BaseGame {
    init() {
        this.player = {
            x: this.width / 2,
            y: this.height / 2,
            radius: 10 * Math.max(0.5, this.physics.player_size_mod),
            trail: [],
        };

        this.fragments = [];
        this.spawnTimer = 0;
        this.spawnInterval = (0.8 / this.speed) / Math.max(0.1, this.rules.spawn_rate);
        this.collected = 0;
        this.missed = 0;
        this.totalSpawned = 0;
        this.elapsedTime = 0;

        // ==== Juice: Magnet & Combo ====
        this.combo = 0;
        this.maxCombo = 0;
        this.baseMagnet = 80;
        this.magnetRadius = this.baseMagnet;
    }

    updateGame(dt) {
        this.elapsedTime += dt;

        // 玩家追踪鼠标
        const dx = this.mouseX - this.player.x;
        const dy = this.mouseY - this.player.y;
        const moveSpeed = 0.08 * Math.max(0.1, this.physics.friction);
        this.player.x += dx * moveSpeed;
        this.player.y += dy * moveSpeed;

        // 轨迹
        this.player.trail.push({ x: this.player.x, y: this.player.y, alpha: 0.5 });
        if (this.player.trail.length > 25) this.player.trail.shift();

        // 生成碎片
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
            this.spawnFragment();
            this.spawnTimer = this.spawnInterval;
        }

        // 更新碎片
        for (let i = this.fragments.length - 1; i >= 0; i--) {
            const f = this.fragments[i];

            // 飘动
            f.x += Math.sin(f.phase + this.elapsedTime * f.freqX) * f.driftX;
            f.y += Math.cos(f.phase + this.elapsedTime * f.freqY) * f.driftY;
            f.y -= f.floatSpeed; // 缓缓上升

            // 衰减
            f.life -= dt * f.decayRate;
            f.alpha = Math.max(0, f.life / f.maxLife);
            f.pulsePhase += dt * 4;

            // 收集检测
            const d = this.dist(this.player.x, this.player.y, f.x, f.y);
            const collectRadius = this.player.radius + f.radius + 5;

            // 接近时吸引效果 (Juice: 磁吸随Combo增强)
            if (d < this.magnetRadius) {
                const pullForce = 0.05 + this.combo * 0.005; // 连击越高吸力越强
                const pull = (1 - d / this.magnetRadius) * pullForce;
                f.x += (this.player.x - f.x) * pull;
                f.y += (this.player.y - f.y) * pull;
            }

            if (d < collectRadius) {
                // 收集成功
                this.collected++;
                this.combo++;
                this.maxCombo = Math.max(this.maxCombo, this.combo);
                this.magnetRadius = Math.min(350, this.baseMagnet + this.combo * 25); // 引力圈扩大

                this.score += 15 + Math.round(f.alpha * 10) + this.combo * 2; // 连击附加分
                this.audio.playCollect();
                this.particles.emitSpark(f.x, f.y, 12, this.particles._hexToRgb(this.primaryColor));
                if (this.combo > 1 && this.combo % 3 === 0) {
                    this.addFloatingText(f.x, f.y, `${this.combo} COMBO!`, this.primaryColor, 16);
                }
                this.fragments.splice(i, 1);
                continue;
            }

            if (f.life <= 0) {
                this.missed++;
                if (this.combo > 0) this.triggerHitFlash(0.05); // 断连击惩罚小闪烁
                this.combo = 0; // 连击中断
                this.magnetRadius = this.baseMagnet; // 引力场重置
                this.particles.emitSpark(f.x, f.y, 4, { r: 100, g: 100, b: 100 });
                this.fragments.splice(i, 1);
            }
        }
    }

    spawnFragment() {
        this.totalSpawned++;
        const margin = 80;
        this.fragments.push({
            x: margin + Math.random() * (this.width - margin * 2),
            y: this.height * 0.3 + Math.random() * (this.height * 0.5),
            radius: 6 + Math.random() * 6,
            life: 6 + (5 - this.difficulty) * 1.5, // 低难度存活更久
            maxLife: 6 + (5 - this.difficulty) * 1.5,
            alpha: 1,
            phase: Math.random() * Math.PI * 2,
            freqX: 0.5 + Math.random() * 1.5,
            freqY: 0.3 + Math.random() * 1,
            driftX: 0.3 + Math.random() * 0.5,
            driftY: 0.2 + Math.random() * 0.3,
            floatSpeed: (0.1 + Math.random() * 0.3) * Math.max(0.1, this.physics.gravity),
            decayRate: 0.8 + this.difficulty * 0.15,
            pulsePhase: Math.random() * Math.PI * 2,
        });
    }

    render() {
        const ctx = this.ctx;

        // 绘制玩家轨迹
        for (let i = 0; i < this.player.trail.length; i++) {
            const t = this.player.trail[i];
            const ratio = i / this.player.trail.length;
            ctx.save();
            ctx.globalAlpha = ratio * 0.2;
            ctx.fillStyle = this.primaryColor;
            ctx.beginPath();
            ctx.arc(t.x, t.y, this.player.radius * ratio * 0.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 绘制玩家
        this.drawGlowCircle(this.player.x, this.player.y, this.player.radius, this.primaryColor, 20);

        // 收集范围指示（动态磁吸圈）
        ctx.save();
        ctx.globalAlpha = 0.15 + (this.combo * 0.01); // 连击越高越亮
        ctx.strokeStyle = this.primaryColor;
        ctx.lineWidth = 1 + this.combo * 0.1;
        ctx.setLineDash([5, 10]);
        // 如果有连击，让线段转动起来
        if (this.combo > 0) ctx.lineDashOffset = -this.elapsedTime * 50; 
        
        ctx.beginPath();
        ctx.arc(this.player.x, this.player.y, this.magnetRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 绘制碎片
        for (const f of this.fragments) {
            const pulse = 1 + Math.sin(f.pulsePhase) * 0.2;

            // 外圈光晕
            ctx.save();
            ctx.globalAlpha = f.alpha * 0.3;
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 3 * pulse);
            grad.addColorStop(0, this.primaryColor);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * 3 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 核心
            ctx.save();
            ctx.globalAlpha = f.alpha;
            ctx.fillStyle = this.primaryColor;
            ctx.shadowBlur = 15 * f.alpha;
            ctx.shadowColor = this.primaryColor;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 内核白点
            ctx.save();
            ctx.globalAlpha = f.alpha * 0.8;
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 收集计数
        ctx.save();
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = this.primaryColor;
        ctx.font = '16px "Noto Sans SC"';
        ctx.textAlign = 'center';
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.primaryColor;
        ctx.fillText(`已寻回 ${this.collected} 个碎片`, this.width / 2, this.height * 0.1);
        
        if (this.combo > 1) {
            ctx.font = 'bold 22px "Noto Sans SC"';
            ctx.fillText(`${this.combo} 连引力!`, this.width / 2, this.height * 0.1 + 30);
        }
        ctx.restore();
    }
}
