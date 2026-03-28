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
        
        // ==== Phase 5: Fever Time ====
        this.feverTimer = 0;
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

        // ==== Phase 5: Fever Mode ====
        if (this.feverTimer > 0) {
            this.feverTimer -= dt;
            // 狂热模式背景
            this.ctx.fillStyle = 'rgba(255, 215, 0, 0.05)';
            this.ctx.fillRect(0, 0, this.width, this.height);
        }

        // 生成碎片
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
            this.spawnFragment();
            this.spawnTimer = this.spawnInterval;
        }

        // 更新碎片
        for (let i = this.fragments.length - 1; i >= 0; i--) {
            const f = this.fragments[i];

            // 飘动或追踪
            if (f.type === 'corrupted' && this.feverTimer <= 0) {
                // ==== Phase 6: 裂变与净化 ====
                const turnSpeed = (0.03 + f.chaseBonus) * this.physics.gravity; // 随着裂变越来越快
                f.x += (this.player.x - f.x) * turnSpeed;
                f.y += (this.player.y - f.y) * turnSpeed;
                
                // 净化判断 (悬停在死亡边缘)
                const dToPlayer = this.dist(this.player.x, this.player.y, f.x, f.y);
                const hitRadius = this.player.radius + f.radius;
                
                if (dToPlayer > hitRadius + 5 && dToPlayer < hitRadius + 50) {
                    f.purifyTimer += dt;
                    if (Math.random() < 0.2) this.particles.emitSpark(f.x, f.y, 2, '#FFD700');
                    if (f.purifyTimer > 1.5) {
                        // 净化成功！直接变成超级狂热碎片
                        this.audio.playReveal();
                        this.shakeScreen(0.5, 15);
                        this.particles.emitExplode(f.x, f.y, 50, { color: '#FFD700', force: 10 });
                        this.addFloatingText(f.x, f.y - 20, "PURIFIED!", "#FFD700", 30);
                        this.score += 500;
                        
                        f.type = 'fever';
                        f.color = '#FFD700';
                        f.radius *= 1.5;
                        continue;
                    }
                } else {
                    f.purifyTimer = Math.max(0, f.purifyTimer - dt * 2); // 离开范围快速衰退
                }

                // 增殖分裂判断
                f.splitTimer -= dt;
                if (f.splitTimer <= 0 && f.splits < 2) {
                    f.splits++;
                    f.splitTimer = 3.0;
                    this.particles.emitExplode(f.x, f.y, 15, {color: f.color});
                    this.addFloatingText(f.x, f.y, "SPLIT!", f.color, 16);
                    
                    // 生成子碎片
                    this.fragments.push({
                        type: 'corrupted',
                        color: f.color,
                        x: f.x + (Math.random() - 0.5) * 40,
                        y: f.y + (Math.random() - 0.5) * 40,
                        radius: f.radius * 0.8,
                        life: f.life,
                        maxLife: f.maxLife,
                        alpha: f.alpha,
                        phase: Math.random() * Math.PI * 2,
                        freqX: f.freqX, freqY: f.freqY, driftX: 0, driftY: 0, floatSpeed: 0,
                        decayRate: f.decayRate,
                        pulsePhase: Math.random() * Math.PI * 2,
                        
                        chaseBonus: f.chaseBonus + 0.015,
                        purifyTimer: 0,
                        splitTimer: 3.0,
                        splits: f.splits
                    });
                }
            } else if (f.type === 'normal' && this.feverTimer > 0) {
                // Fever Time: 普通碎片被强制极速吸入
                f.x += (this.player.x - f.x) * 0.1;
                f.y += (this.player.y - f.y) * 0.1;
            } else if (f.type === 'corrupted' && this.feverTimer > 0) {
                // Fever Time: 污染碎片被极速推开
                f.x += (f.x - this.player.x) * 0.05;
                f.y += (f.y - this.player.y) * 0.05;
            } else {
                f.x += Math.sin(f.phase + this.elapsedTime * f.freqX) * f.driftX;
                f.y += Math.cos(f.phase + this.elapsedTime * f.freqY) * f.driftY;
                f.y -= f.floatSpeed; // 缓缓上升
            }

            // 衰减
            if (this.feverTimer <= 0 || f.type === 'corrupted') {
                f.life -= dt * f.decayRate;
            }
            f.alpha = Math.max(0, f.life / f.maxLife);
            f.pulsePhase += dt * 4;

            // 收集检测
            const d = this.dist(this.player.x, this.player.y, f.x, f.y);
            let collectRadius = this.player.radius + f.radius + 5;
            if (f.type === 'fever') collectRadius += 30; // 金色超大判定范围

            // 接近时吸引效果 (Juice: 磁吸随Combo增强)
            if (d < this.magnetRadius && f.type !== 'corrupted' && this.feverTimer <= 0) {
                const pullForce = 0.05 + this.combo * 0.005; // 连击越高吸力越强
                const pull = (1 - d / this.magnetRadius) * pullForce;
                f.x += (this.player.x - f.x) * pull;
                f.y += (this.player.y - f.y) * pull;
            }

            if (d < collectRadius) {
                if (f.type === 'corrupted') {
                    if (this.feverTimer <= 0) { // Fever直接无视腐化碰撞伤害
                        // 惩罚机制
                        this.combo = 0;
                        this.magnetRadius = this.baseMagnet;
                        this.score = Math.max(0, this.score - 50);
                        this.triggerHitFlash(0.2);
                        this.shakeScreen(0.4, 15);
                        this.audio.playHit();
                        this.particles.emitExplode(f.x, f.y, 20, { color: f.color, force: 4 });
                        this.addFloatingText(f.x, f.y, "CORRUPTED!", f.color, 20);
                        this.fragments.splice(i, 1);
                    }
                    continue;
                } else if (f.type === 'fever') {
                    // 触发 Fever Time
                    this.feverTimer = 3.0; // 3 秒狂热
                    this.combo += 10;
                    this.score += 150;
                    this.audio.playReveal(); // 播放史诗音效
                    this.shakeScreen(0.5, 10);
                    this.particles.emitExplode(this.player.x, this.player.y, 100, { color: f.color, force: 10 });
                    this.addFloatingText(this.player.x, this.player.y - 40, "FEVER TIME!", f.color, 36);
                    this.fragments.splice(i, 1);
                    continue;
                }

                // 正常收集成功
                this.collected++;
                this.combo++;
                this.maxCombo = Math.max(this.maxCombo, this.combo);
                this.magnetRadius = Math.min(350, this.baseMagnet + this.combo * 25); // 引力圈扩大

                this.score += 15 + Math.round(f.alpha * 10) + this.combo * 2; // 连击附加分
                this.audio.playCollect();
                this.particles.emitSpark(f.x, f.y, 12, this.particles._hexToRgb(f.color));
                if (this.combo > 1 && this.combo % 3 === 0) {
                    this.addFloatingText(f.x, f.y, `${this.combo} COMBO!`, f.color, 16);
                }
                this.fragments.splice(i, 1);
                continue;
            }

            if (f.life <= 0) {
                if (f.type === 'normal') {
                    this.missed++;
                    if (this.combo > 0) this.triggerHitFlash(0.05); // 断连击惩罚小闪烁
                    this.combo = 0; // 连击中断
                    this.magnetRadius = this.baseMagnet; // 引力场重置
                }
                this.particles.emitSpark(f.x, f.y, 4, { r: 100, g: 100, b: 100 });
                this.fragments.splice(i, 1);
            }
        }
    }

    spawnFragment() {
        this.totalSpawned++;
        const margin = 80;
        
        // ==== Phase 5: Types ====
        const rand = Math.random();
        let type = 'normal';
        let color = this.primaryColor;
        let radiusMod = 1.0;
        
        if (this.difficulty >= 3) {
            // High difficulty introduces fever and corrupted
            if (rand < 0.03 && this.feverTimer <= 0) {
                type = 'fever';
                color = '#FFD700'; // 金色
                radiusMod = 2.0;
            } else if (rand < 0.25) {
                type = 'corrupted';
                color = '#FF3333'; // 红色
                radiusMod = 1.2;
            }
        }

        this.fragments.push({
            type,
            color,
            x: margin + Math.random() * (this.width - margin * 2),
            y: this.height * 0.3 + Math.random() * (this.height * 0.5),
            radius: (6 + Math.random() * 6) * radiusMod,
            life: 6 + (5 - this.difficulty) * 1.5,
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
            
            // ==== Phase 6 Props ====
            chaseBonus: 0,
            purifyTimer: 0,
            splitTimer: 2.5 + Math.random() * 1.5,
            splits: 0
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
        const playerColor = this.feverTimer > 0 ? '#FFD700' : this.primaryColor;
        this.drawGlowCircle(this.player.x, this.player.y, this.player.radius, playerColor, this.feverTimer > 0 ? 40 : 20);

        // 收集范围指示（动态磁吸圈）
        ctx.save();
        ctx.globalAlpha = 0.15 + (this.combo * 0.01); // 连击越高越亮
        ctx.strokeStyle = playerColor;
        ctx.lineWidth = 1 + this.combo * 0.1;
        ctx.setLineDash([5, 10]);
        // 如果有连击，让线段转动起来
        if (this.combo > 0) ctx.lineDashOffset = -this.elapsedTime * 50; 
        
        ctx.beginPath();
        // fever 状态时全屏磁吸特效
        ctx.arc(this.player.x, this.player.y, this.feverTimer > 0 ? this.width : this.magnetRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 绘制碎片
        for (const f of this.fragments) {
            const pulse = 1 + Math.sin(f.pulsePhase) * (f.type === 'fever' ? 0.5 : 0.2);

            // 外圈光晕
            ctx.save();
            ctx.globalAlpha = f.alpha * 0.3;
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 3 * pulse);
            grad.addColorStop(0, f.color);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius * 3 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 核心
            ctx.save();
            ctx.globalAlpha = f.alpha;
            ctx.fillStyle = f.color;
            ctx.shadowBlur = (15 + (f.type === 'fever' ? 10 : 0)) * f.alpha;
            ctx.shadowColor = f.color;
            ctx.beginPath();
            
            if (f.type === 'corrupted') {
                // 刺球绘制
                for(let i=0; i<8; i++) {
                    const ang = (i / 8) * Math.PI * 2;
                    ctx.lineTo(f.x + Math.cos(ang) * f.radius * pulse * 1.5, f.y + Math.sin(ang) * f.radius * pulse * 1.5);
                    ctx.lineTo(f.x + Math.cos(ang+0.4) * f.radius * pulse * 0.5, f.y + Math.sin(ang+0.4) * f.radius * pulse * 0.5);
                }
            } else {
                ctx.arc(f.x, f.y, f.radius * pulse, 0, Math.PI * 2);
            }
            
            ctx.fill();
            ctx.restore();
            
            // ==== Phase 6: 净化进度环 ====
            if (f.type === 'corrupted' && f.purifyTimer > 0) {
                const ratio = Math.min(1, f.purifyTimer / 1.5);
                ctx.save();
                ctx.strokeStyle = '#FFD700';
                ctx.lineWidth = 3;
                ctx.shadowBlur = 10;
                ctx.shadowColor = '#FFD700';
                ctx.beginPath();
                // 画一个收缩的环圈，或者一圈进度
                ctx.arc(f.x, f.y, f.radius + 15 - ratio * 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
                ctx.stroke();
                ctx.restore();
            }

            // 内核点
            ctx.save();
            ctx.globalAlpha = f.alpha * 0.8;
            ctx.fillStyle = f.type === 'corrupted' ? '#000' : '#fff';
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
