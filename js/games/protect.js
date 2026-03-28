/**
 * 守护模板 - 《一念之间》
 * 玩法：鼠标控制护盾角度，守护中心的光源不被击灭
 */

import { BaseGame } from './base.js';

export class ProtectGame extends BaseGame {
    init() {
        this.center = {
            x: this.width / 2,
            y: this.height / 2,
            radius: 20 * Math.max(0.5, this.physics.player_size_mod),
            health: 100,
            pulsePhase: 0,
        };

        this.shield = {
            angle: 0,
            arcSpan: Math.PI * 0.6, // 护盾覆盖角度
            radius: 80,
            width: 6,
        };

        this.projectiles = [];
        this.spawnTimer = 0;
        this.spawnInterval = (1.2 / this.speed) / Math.max(0.1, this.rules.spawn_rate);
        this.blockedCount = 0;
        this.elapsedTime = 0;

        // ==== Juice: Parry ====
        this.lastShieldAngle = 0;
        this.shieldAngularSpeed = 0;
        this.parryEffectTimer = 0;
        this.parryAngle = 0;
    }

    updateGame(dt) {
        this.elapsedTime += dt;
        this.center.pulsePhase += dt * 3;

        // 护盾角度跟踪鼠标
        const newAngle = Math.atan2(
            this.mouseY - this.center.y,
            this.mouseX - this.center.x
        );
        
        let deltaAngle = newAngle - this.lastShieldAngle;
        // 处理角度突变 (从 -PI 跨越 PI)
        while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
        while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
        
        this.shieldAngularSpeed = Math.abs(deltaAngle) / dt;
        this.lastShieldAngle = newAngle;
        this.shield.angle = newAngle;

        if (this.parryEffectTimer > 0) {
            this.parryEffectTimer -= dt;
        }

        // 生成投射物
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
            this.spawnProjectile();
            const progressFactor = 1 + this.elapsedTime * 0.025;
            this.spawnTimer = this.spawnInterval / progressFactor;
        }

        // 更新投射物
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.x += p.vx;
            p.y += p.vy;

            const dToCenter = this.dist(p.x, p.y, this.center.x, this.center.y);

            // 护盾碰撞检测
            if (dToCenter < this.shield.radius + 10 && dToCenter > this.shield.radius - 20) {
                const projAngle = Math.atan2(p.y - this.center.y, p.x - this.center.x);
                let angleDiff = projAngle - this.shield.angle;
                // 归一化角度差
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

                if (Math.abs(angleDiff) < this.shield.arcSpan / 2) {
                    // 被护盾挡住了
                    
                    if (this.shieldAngularSpeed > 15) {
                        // 触发完美弹反 (Parry)
                        this.shakeScreen(0.4, 15);
                        this.parryEffectTimer = 0.3; // 维持0.3s特效
                        this.parryAngle = projAngle;
                        // 弹反分翻番
                        this.score += 50;
                        this.audio.playHit(); // 最好用重击音效
                        this.particles.emitSpark(p.x, p.y, 30, '#FFFFFF');
                        this.addFloatingText(this.center.x, this.center.y - 50, "PARRY!", "#FFF", 26);
                        
                        // 链式摧毁：摧毁与其处于同扇形角度的其他所有子弹
                        for (let j = this.projectiles.length - 1; j >= 0; j--) {
                            if (j === i) continue;
                            const op = this.projectiles[j];
                            const opAngle = Math.atan2(op.y - this.center.y, op.x - this.center.x);
                            let da = opAngle - projAngle;
                            while (da > Math.PI) da -= Math.PI * 2;
                            while (da < -Math.PI) da += Math.PI * 2;
                            // 半径内和角度内一并摧毁
                            if (Math.abs(da) < this.shield.arcSpan) {
                                this.particles.emitSpark(op.x, op.y, 10, this.particles._hexToRgb(this.secondaryColor));
                                this.projectiles.splice(j, 1);
                                this.score += 15;
                                if (j < i) i--; // 调整索引
                            }
                        }
                    } else {
                        // 普通格挡
                        this.audio.playClick();
                        this.particles.emitSpark(p.x, p.y, 10);
                        this.score += 10;
                    }
                    
                    this.blockedCount++;
                    this.projectiles.splice(i, 1);
                    continue;
                }
            }

            // 击中中心
            if (dToCenter < this.center.radius + 5) {
                this.audio.playHit();
                this.triggerHitFlash(0.15); // Core hit flash
                this.shakeScreen(0.2, 8);
                this.particles.emitSpark(p.x, p.y, 8, this.particles._hexToRgb(this.secondaryColor));
                this.center.health -= 8 + this.difficulty;
                this.score = Math.max(0, this.score - 5);
                this.projectiles.splice(i, 1);

                if (this.center.health <= 0) {
                    this.center.health = 0;
                    this.finished = true;
                    this.running = false;
                }
                continue;
            }

            // 飞出屏幕
            if (p.x < -50 || p.x > this.width + 50 || p.y < -50 || p.y > this.height + 50) {
                this.projectiles.splice(i, 1);
            }
        }

        // 存活加分
        this.score += dt * 2;
    }

    spawnProjectile() {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.max(this.width, this.height) * 0.7;
        const x = this.center.x + Math.cos(angle) * dist;
        const y = this.center.y + Math.sin(angle) * dist;
        const toCenter = Math.atan2(this.center.y - y, this.center.x - x);
        const baseSpeed = (2 + this.difficulty * 0.4) * this.speed * Math.max(0.2, this.physics.gravity);
        const speed = baseSpeed + Math.random() * 1.5;

        // 添加微小随机偏移让弹道更自然
        const spread = (Math.random() - 0.5) * 0.2;

        this.projectiles.push({
            x, y,
            vx: Math.cos(toCenter + spread) * speed,
            vy: Math.sin(toCenter + spread) * speed,
            size: 5 + Math.random() * 3,
        });

        // 高难度时同时生成多个
        if (this.difficulty >= 4 && Math.random() < 0.3) {
            const angle2 = angle + (Math.random() - 0.5) * 0.5;
            const x2 = this.center.x + Math.cos(angle2) * dist;
            const y2 = this.center.y + Math.sin(angle2) * dist;
            const toCenter2 = Math.atan2(this.center.y - y2, this.center.x - x2);
            this.projectiles.push({
                x: x2, y: y2,
                vx: Math.cos(toCenter2) * speed * 0.9,
                vy: Math.sin(toCenter2) * speed * 0.9,
                size: 4 + Math.random() * 3,
            });
        }
    }

    render() {
        const offset = this.applyShake();
        const ctx = this.ctx;

        // 绘制中心光源
        const pulse = 1 + Math.sin(this.center.pulsePhase) * 0.15;
        const healthRatio = this.center.health / 100;
        const glowAlpha = 0.3 + healthRatio * 0.5;

        // 外圈光晕
        const grad = ctx.createRadialGradient(
            this.center.x, this.center.y, 0,
            this.center.x, this.center.y, this.center.radius * 3 * pulse
        );
        grad.addColorStop(0, this.hexToRgba(this.primaryColor, glowAlpha));
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(this.center.x, this.center.y, this.center.radius * 3 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // 中心核
        this.drawGlowCircle(
            this.center.x, this.center.y,
            this.center.radius * pulse * healthRatio,
            this.primaryColor,
            30 * healthRatio
        );

        // 中心白点
        ctx.save();
        ctx.globalAlpha = healthRatio;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(this.center.x, this.center.y, this.center.radius * 0.35 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 绘制护盾弧
        ctx.save();
        ctx.strokeStyle = this.primaryColor;
        ctx.lineWidth = this.shield.width;
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.primaryColor;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(
            this.center.x, this.center.y,
            this.shield.radius,
            this.shield.angle - this.shield.arcSpan / 2,
            this.shield.angle + this.shield.arcSpan / 2
        );
        ctx.stroke();
        ctx.restore();

        // 护盾两端发光点
        for (const sign of [-1, 1]) {
            const a = this.shield.angle + sign * this.shield.arcSpan / 2;
            const px = this.center.x + Math.cos(a) * this.shield.radius;
            const py = this.center.y + Math.sin(a) * this.shield.radius;
            this.drawGlowCircle(px, py, 3, this.primaryColor, 10);
        }

        // 弹反冲击波特效
        if (this.parryEffectTimer > 0) {
            ctx.save();
            const alpha = this.parryEffectTimer / 0.3;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = this.primaryColor;
            
            // 绘制扇形震荡波
            ctx.beginPath();
            ctx.moveTo(this.center.x, this.center.y);
            ctx.arc(
                this.center.x, this.center.y,
                this.width * 1.5, // 足够覆盖屏幕
                this.parryAngle - this.shield.arcSpan,
                this.parryAngle + this.shield.arcSpan
            );
            ctx.closePath();
            ctx.fill();
            
            ctx.globalCompositeOperation = 'overlay';
            ctx.fillStyle = '#FFF';
            ctx.fill();
            ctx.restore();
        }

        // 绘制投射物
        for (const p of this.projectiles) {
            ctx.save();
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.secondaryColor;
            ctx.fillStyle = this.secondaryColor;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 生命值条
        const barWidth = 120;
        const barHeight = 4;
        const barX = this.center.x - barWidth / 2;
        const barY = this.center.y + this.shield.radius + 30;

        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#333';
        ctx.fillRect(barX, barY, barWidth, barHeight);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = healthRatio > 0.3 ? this.primaryColor : '#FF4757';
        ctx.shadowBlur = 8;
        ctx.shadowColor = healthRatio > 0.3 ? this.primaryColor : '#FF4757';
        ctx.fillRect(barX, barY, barWidth * healthRatio, barHeight);
        ctx.restore();

        this.restoreShake(offset);
    }
}
