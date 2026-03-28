/**
 * 躲避模板 - 《一念之间》
 * 玩法：鼠标控制主体左右移动，躲避从上方落下的威胁
 */

import { BaseGame } from './base.js';

export class DodgeGame extends BaseGame {
    init() {
        this.player = {
            x: this.width / 2,
            y: this.height * 0.85,
            radius: 12 * Math.max(0.5, this.physics.player_size_mod),
            trail: [],
        };

        this.threats = [];
        this.threats = [];
        this.spawnTimer = 0;
        this.spawnInterval = (1.5 / this.speed) / Math.max(0.1, this.rules.spawn_rate);
        this.nearMissBonus = 0;
        this.combo = 0;
        this.maxCombo = 0;

        // 难度递增
        this.elapsedTime = 0;
    }

    updateGame(dt) {
        this.elapsedTime += dt;

        // 玩家跟踪鼠标
        // 玩家跟踪鼠标 (friction 影响滑行手感，值越小越冰面滑行)
        const targetX = this.mouseX;
        const lerpFactor = Math.max(0.01, 0.25 * this.physics.friction);
        this.player.x += (targetX - this.player.x) * lerpFactor;
        this.player.x = Math.max(this.player.radius, Math.min(this.width - this.player.radius, this.player.x));

        // 保存轨迹
        this.player.trail.push({ x: this.player.x, y: this.player.y });
        if (this.player.trail.length > 15) this.player.trail.shift();

        // 生成威胁
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
            this.spawnThreat();
            // 难度递增：加快生成速度
            const progressFactor = 1 + this.elapsedTime * 0.03;
            this.spawnTimer = this.spawnInterval / progressFactor;
        }

        // 更新威胁
        for (let i = this.threats.length - 1; i >= 0; i--) {
            const t = this.threats[i];
            t.y += t.speed;
            
            // 如果是追踪行为，x 坐标会试图逼近玩家
            if (t.isTracking) {
                t.x += (this.player.x - t.x) * 0.02 * this.physics.gravity;
            }

            t.rotation += t.rotSpeed;

            // 接近检测（near miss）
            const d = this.dist(this.player.x, this.player.y, t.x, t.y);
            if (d < 60 && !t.nearMissTriggered && d > this.player.radius + t.size) {
                t.nearMiss = true;
            }

            // 碰撞检测
            if (d < this.player.radius + t.size) {
                // 被击中
                this.audio.playHit();
                this.particles.emitSpark(t.x, t.y, 12, this.particles._hexToRgb(this.secondaryColor));
                this.score = Math.max(0, this.score - 15);
                this.combo = 0;
                this.threats.splice(i, 1);
                continue;
            }

            // 飞出屏幕
            if (t.y > this.height + 30) {
                // near miss 加分
                if (t.nearMiss && !t.nearMissTriggered) {
                    this.nearMissBonus += 5;
                    this.score += 5;
                    this.combo++;
                    this.maxCombo = Math.max(this.maxCombo, this.combo);
                }
                // 基础存活加分
                this.score += 2;
                this.threats.splice(i, 1);
            }
        }
    }

    spawnThreat() {
        const progressFactor = 1 + this.elapsedTime * 0.02;
        // 重力影响基础下落速度
        const baseSpeed = 2.5 * this.speed * progressFactor * Math.max(0.2, this.physics.gravity);
        const count = Math.random() < 0.3 * (this.difficulty / 5) ? 2 : 1;

        for (let i = 0; i < count; i++) {
            this.threats.push({
                x: Math.random() * (this.width - 60) + 30,
                y: -20,
                size: Math.random() * 10 + 8,
                speed: baseSpeed + Math.random() * 1.5,
                rotation: 0,
                rotSpeed: (Math.random() - 0.5) * 0.1,
                nearMiss: false,
                nearMissTriggered: false,
                isTracking: this.rules.threat_behavior === 'track' && Math.random() > 0.3 // 追踪模式下70%的方块会追踪
            });
        }
    }

    render() {
        const ctx = this.ctx;

        // 绘制玩家轨迹
        for (let i = 0; i < this.player.trail.length; i++) {
            const t = this.player.trail[i];
            const alpha = (i / this.player.trail.length) * 0.3;
            const size = this.player.radius * (i / this.player.trail.length) * 0.8;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = this.primaryColor;
            ctx.beginPath();
            ctx.arc(t.x, t.y, size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 绘制玩家
        this.drawGlowCircle(this.player.x, this.player.y, this.player.radius, this.primaryColor, 25);

        // 内核白光
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(this.player.x, this.player.y, this.player.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 绘制威胁
        for (const t of this.threats) {
            ctx.save();
            ctx.translate(t.x, t.y);
            ctx.rotate(t.rotation);

            // 菱形威胁
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.secondaryColor;
            ctx.fillStyle = this.hexToRgba(this.secondaryColor, 0.8);
            ctx.beginPath();
            ctx.moveTo(0, -t.size);
            ctx.lineTo(t.size * 0.7, 0);
            ctx.lineTo(0, t.size);
            ctx.lineTo(-t.size * 0.7, 0);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
        }

        // Combo 显示
        if (this.combo >= 3) {
            ctx.save();
            ctx.globalAlpha = 0.6;
            ctx.fillStyle = this.primaryColor;
            ctx.font = '16px "Noto Sans SC"';
            ctx.textAlign = 'center';
            ctx.fillText(`× ${this.combo} COMBO`, this.width / 2, this.height * 0.15);
            ctx.restore();
        }
    }
}
