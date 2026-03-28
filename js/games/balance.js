/**
 * 平衡模板 - 《一念之间》
 * 玩法：鼠标左右控制平台倾斜，保持光球不坠落
 */

import { BaseGame } from './base.js';

export class BalanceGame extends BaseGame {
    init() {
        this.platform = {
            x: this.width / 2,
            y: this.height * 0.6,
            width: 200,
            angle: 0,
            targetAngle: 0,
        };

        this.orb = {
            x: this.width / 2,
            y: this.platform.y - 20,
            vx: 0,
            vy: 0,
            radius: 12 * Math.max(0.5, this.physics.player_size_mod),
            onPlatform: true,
            pulsePhase: 0,
        };

        this.forces = []; // 随机外力
        this.forceTimer = 0;
        this.forceInterval = 3 - this.difficulty * 0.3;

        this.balanceTime = 0; // 保持平衡的累计时间
        this.perfectTime = 0; // 接近完美平衡时间

        // ==== Juice: Resonance ====
        this.resonanceTimer = 0;
        this.resonanceEffectTimer = 0;

        this.elapsedTime = 0;
        this.gravity = 0.12 * Math.max(0.1, this.physics.gravity);
        this.friction = Math.min(0.999, 0.985 * this.physics.friction);
    }

    updateGame(dt) {
        if (this.resonanceEffectTimer > 0) {
            this.resonanceEffectTimer -= dt;
        }

        this.elapsedTime += dt;
        this.orb.pulsePhase += dt * 3;

        // 平台角度跟踪鼠标
        const mouseRatio = (this.mouseX - this.width / 2) / (this.width / 2);
        this.platform.targetAngle = mouseRatio * (Math.PI / 6); // 最大倾斜30度
        this.platform.angle += (this.platform.targetAngle - this.platform.angle) * 0.08;

        // 随机外力
        this.forceTimer -= dt;
        if (this.forceTimer <= 0) {
            this.addRandomForce();
            const progressFactor = 1 + this.elapsedTime * 0.02;
            this.forceTimer = this.forceInterval / progressFactor;
        }

        // 更新外力
        for (let i = this.forces.length - 1; i >= 0; i--) {
            const f = this.forces[i];
            f.life -= dt;
            if (f.life > 0 && this.orb.onPlatform) {
                this.orb.vx += f.fx * dt * 60;
            }
            if (f.life <= 0) {
                this.forces.splice(i, 1);
            }
        }

        if (this.orb.onPlatform) {
            // 平台上的物理
            const slopeForce = Math.sin(this.platform.angle) * this.gravity * 8;
            this.orb.vx += slopeForce;
            this.orb.vx *= this.friction;

            // 沿平台移动
            this.orb.x += this.orb.vx;

            // 计算平台表面上球的位置
            const halfWidth = this.platform.width / 2;
            const relativeX = this.orb.x - this.platform.x;

            // 检查是否掉落
            if (Math.abs(relativeX) > halfWidth) {
                this.orb.onPlatform = false;
                this.orb.vy = 2;
                this.triggerHitFlash(0.15); // 掉落瞬间闪白警告
                this.audio.playHit();
            } else {
                // 在平台上的Y坐标
                const surfaceY = this.platform.y + Math.sin(this.platform.angle) * relativeX;
                this.orb.y = surfaceY - this.orb.radius - 3;

                // 计分
                this.balanceTime += dt;
                this.score += dt * 5;

                // 完美平衡附加
                if (Math.abs(relativeX) < 15 && Math.abs(this.orb.vx) < 0.5) {
                    this.perfectTime += dt;
                    this.score += dt * 10;
                    this.resonanceTimer += dt;

                    // ==== Juice: Resonance Trigger ====
                    if (this.resonanceTimer >= 3.0) {
                        this.resonanceEffectTimer = 1.0; // 引波纹特效
                        this.forces = []; // 清屏：消除所有外力
                        this.score += 100;
                        this.audio.playReveal();
                        this.shakeScreen(0.5, 5);
                        this.resonanceTimer = 0;
                        this.particles.emitExplode(this.orb.x, this.orb.y, 30, { color: '#FFF', force: 4 });
                        this.addFloatingText(this.orb.x, this.orb.y - 30, "RESONANCE", "#FFF", 30);
                    }
                } else {
                    this.resonanceTimer = 0;
                }
            }
        } else {
            // 掉落状态
            this.resonanceTimer = 0;
            this.orb.vy += this.gravity * 2;
            this.orb.y += this.orb.vy;
            this.orb.x += this.orb.vx * 0.5;

            // 掉出屏幕 → 重生
            if (this.orb.y > this.height + 50) {
                this.orb.x = this.platform.x;
                this.orb.y = this.platform.y - 60;
                this.orb.vx = 0;
                this.orb.vy = 0;
                this.orb.onPlatform = true;
                this.score = Math.max(0, this.score - 20);
            }
        }
    }

    addRandomForce() {
        const strength = (0.02 + this.difficulty * 0.01) * this.speed * Math.max(0.1, this.rules.spawn_rate);
        const direction = Math.random() < 0.5 ? -1 : 1;
        this.forces.push({
            fx: direction * strength * (0.5 + Math.random()),
            life: 1 + Math.random(),
            direction,
        });
    }

    render() {
        const offset = this.applyShake();
        const ctx = this.ctx;

        // ===== 禅定共鸣全屏波纹特效 =====
        if (this.resonanceEffectTimer > 0) {
            ctx.save();
            const progress = 1 - this.resonanceEffectTimer; // 0 -> 1
            const alpha = this.resonanceEffectTimer; // 1 -> 0
            
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = this.primaryColor;
            ctx.lineWidth = 10 * alpha;
            ctx.beginPath();
            ctx.arc(this.platform.x, this.platform.y, progress * this.width, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = this.hexToRgba(this.primaryColor, 0.2 * alpha);
            ctx.fill();
            ctx.restore();
        }

        // 绘制风力指示
        for (const f of this.forces) {
            if (f.life > 0) {
                const alpha = Math.min(f.life, 0.5);
                const arrows = 5;
                for (let i = 0; i < arrows; i++) {
                    const ax = this.width / 2 + f.direction * (100 + i * 60);
                    const ay = this.platform.y - 30 + Math.sin(this.elapsedTime * 3 + i) * 20;
                    ctx.save();
                    ctx.globalAlpha = alpha * (1 - i / arrows) * 0.4;
                    ctx.fillStyle = this.secondaryColor;
                    ctx.font = '20px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(f.direction > 0 ? '→' : '←', ax, ay);
                    ctx.restore();
                }
            }
        }

        // 绘制平台
        ctx.save();
        ctx.translate(this.platform.x, this.platform.y);
        ctx.rotate(this.platform.angle);

        // 平台主体
        ctx.strokeStyle = this.primaryColor;
        ctx.lineWidth = 3;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.primaryColor;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-this.platform.width / 2, 0);
        ctx.lineTo(this.platform.width / 2, 0);
        ctx.stroke();

        // 两端发光点
        for (const sign of [-1, 1]) {
            ctx.fillStyle = this.primaryColor;
            ctx.beginPath();
            ctx.arc(sign * this.platform.width / 2, 0, 4, 0, Math.PI * 2);
            ctx.fill();
        }

        // 中心支点
        ctx.restore();
        ctx.save();
        ctx.fillStyle = this.hexToRgba(this.primaryColor, 0.3);
        ctx.beginPath();
        ctx.moveTo(this.platform.x, this.platform.y);
        ctx.lineTo(this.platform.x - 8, this.platform.y + 25);
        ctx.lineTo(this.platform.x + 8, this.platform.y + 25);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 绘制光球
        const pulse = 1 + Math.sin(this.orb.pulsePhase) * 0.1;
        const isBalanced = this.orb.onPlatform && Math.abs(this.orb.vx) < 0.5;

        // 光球光晕
        if (this.orb.onPlatform) {
            const grad = ctx.createRadialGradient(
                this.orb.x, this.orb.y, 0,
                this.orb.x, this.orb.y, this.orb.radius * 4 * pulse
            );
            grad.addColorStop(0, this.hexToRgba(this.primaryColor, isBalanced ? 0.4 : 0.2));
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(this.orb.x, this.orb.y, this.orb.radius * 4 * pulse, 0, Math.PI * 2);
            ctx.fill();
        }

        // 光球本体
        this.drawGlowCircle(
            this.orb.x, this.orb.y,
            this.orb.radius * pulse,
            this.primaryColor,
            isBalanced ? 30 : 15
        );

        // 白核
        ctx.save();
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(this.orb.x, this.orb.y, this.orb.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 禅定进度条光环
        if (this.resonanceTimer > 0) {
            const ratio = this.resonanceTimer / 3.0;
            ctx.save();
            ctx.strokeStyle = '#FFF';
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.5 + 0.5 * ratio; // 越来越亮
            ctx.beginPath();
            ctx.arc(this.orb.x, this.orb.y, this.orb.radius + 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
            ctx.stroke();
            ctx.restore();
        }

        // 平衡状态文字
        if (isBalanced && this.perfectTime > 1) {
            ctx.save();
            ctx.globalAlpha = 0.4 + Math.sin(this.elapsedTime * 2) * 0.2;
            ctx.fillStyle = this.primaryColor;
            ctx.font = '14px "Noto Serif SC"';
            ctx.textAlign = 'center';
            ctx.fillText('平衡', this.width / 2, this.platform.y + 60);
            ctx.restore();
        }

        // 平衡时间显示
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = this.primaryColor;
        ctx.font = '13px "Noto Sans SC"';
        ctx.textAlign = 'center';
        ctx.fillText(`平衡 ${this.balanceTime.toFixed(1)}s`, this.width / 2, this.height * 0.1);
        ctx.restore();

        this.restoreShake(offset);
    }
}
