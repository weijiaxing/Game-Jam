/**
 * 突破模板 - 《一念之间》
 * 玩法：点击蓄力，释放冲撞破坏前方墙壁，突破层层障碍
 */

import { BaseGame } from './base.js';

export class DestroyGame extends BaseGame {
    init() {
        this.player = {
            x: this.width / 2,
            y: this.height * 0.8,
            radius: 15 * Math.max(0.5, this.physics.player_size_mod),
            charging: false,
            charge: 0,
            maxCharge: 100,
            dashing: false,
            dashVY: 0,
            dashTrail: [],
        };

        // ==== Juice: Hit-Stop & Pierce ====
        this.hitStopTimer = 0;
        this.isPiercing = false;

        this.walls = [];
        this.debris = [];
        this.wallsDestroyed = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.scrollSpeed = 0;
        this.totalScrolled = 0;

        // 初始墙壁
        this.generateWalls();
    }

    generateWalls() {
        const spacing = 100 + (5 - this.difficulty) * 15;
        for (let y = this.height * 0.1; y >= -this.height * 2; y -= spacing) {
            this.createWall(y);
        }
    }

    createWall(y) {
        const gapWidth = 0; // 无缝墙壁，必须突破
        const thickness = 8 + this.difficulty * 2 + Math.random() * 5;
        const hp = 1 + Math.floor(this.difficulty / 3);

        this.walls.push({
            y,
            thickness,
            hp,
            maxHp: hp,
            broken: false,
            segments: this.createWallSegments(y, thickness),
        });
    }

    createWallSegments(y, thickness) {
        // 墙壁由多段组成
        const segments = [];
        const segCount = 5 + Math.floor(Math.random() * 4);
        const segWidth = this.width / segCount;

        for (let i = 0; i < segCount; i++) {
            segments.push({
                x: i * segWidth,
                width: segWidth,
                y: y,
                height: thickness,
                alive: true,
                offsetY: 0,
            });
        }
        return segments;
    }

    handleMouseDown() {
        if (!this.player.dashing) {
            this.player.charging = true;
        }
    }

    handleMouseUp() {
        if (this.player.charging && this.player.charge > 10) {
            // 释放冲刺
            this.player.dashing = true;
            this.player.dashVY = -(8 + (this.player.charge / this.player.maxCharge) * 15) * this.speed;
            this.isPiercing = this.player.charge >= this.player.maxCharge - 5; // 近满蓄力即触发贯穿 (Pierce)
            this.player.charging = false;
            this.audio.playExplode();
        }
        this.player.charging = false;
    }

    updateGame(dt) {
        // 卡肉 (Hit Stop) 暂停一切物理逻辑更新
        if (this.hitStopTimer > 0) {
            this.hitStopTimer -= dt;
            return;
        }

        // 玩家水平跟踪鼠标
        if (!this.player.dashing) {
            const lerpFactor = Math.max(0.01, 0.1 * Math.pow(this.physics.friction, 2));
            this.player.x += (this.mouseX - this.player.x) * lerpFactor;
        }

        // 蓄力
        if (this.player.charging) {
            this.player.charge = Math.min(this.player.maxCharge, this.player.charge + dt * 80);
        }

        // 冲刺状态
        if (this.player.dashing) {
            this.player.y += this.player.dashVY * dt * 60;

            // 轨迹
            this.player.dashTrail.push({ x: this.player.x, y: this.player.y });
            if (this.player.dashTrail.length > 20) this.player.dashTrail.shift();

            // 碰撞检测：玩家 vs 墙壁
            for (const wall of this.walls) {
                if (wall.broken) continue;
                for (const seg of wall.segments) {
                    if (!seg.alive) continue;
                    if (this.player.y - this.player.radius < seg.y + seg.height &&
                        this.player.y + this.player.radius > seg.y &&
                        this.player.x + this.player.radius > seg.x &&
                        this.player.x - this.player.radius < seg.x + seg.width) {
                        // 击中墙段
                        seg.alive = false;
                        this.createDebris(seg);
                        this.particles.emitExplode(
                            seg.x + seg.width / 2, seg.y + seg.height / 2,
                            15, { color: this.particles._hexToRgb(this.primaryColor), force: 3 }
                        );
                        this.audio.playHit();
                        
                        // ==== Juice: Hit-Stop & Pierce ====
                        this.shakeScreen(0.25, 12);
                        this.hitStopTimer = 0.05; // 50ms 卡肉感
                        
                        if (!this.isPiercing) {
                            // 普通冲撞会撞得头破血流大减速，并且受闪白冲击
                            this.player.dashVY *= 0.4;
                            this.triggerHitFlash(0.05);
                        } else {
                            // 贯穿！如入无人之境！
                            this.player.dashVY *= 0.95; 
                            this.score += 15;
                            this.particles.emitSpark(seg.x + seg.width / 2, seg.y, 25, '#FFF');
                            this.addFloatingText(seg.x, seg.y, "PIERCE!", "#FFF", 20);
                        }
                    }
                }

                // 检查墙壁是否全部被破坏
                if (wall.segments.every(s => !s.alive) && !wall.broken) {
                    wall.broken = true;
                    this.wallsDestroyed++;
                    this.combo++;
                    this.maxCombo = Math.max(this.maxCombo, this.combo);
                    this.score += 20 * this.combo;
                }
            }

            // 冲刺减速 (受friction影响，越滑的减速越慢，越容易窜出去)
            this.player.dashVY *= (0.98 * this.physics.friction);
            if (Math.abs(this.player.dashVY) < 0.5) {
                this.player.dashing = false;
                this.player.dashVY = 0;
                this.player.charge = 0;
                this.player.dashTrail = [];
                this.combo = 0;
            }
        }

        // 让玩家和墙壁缓慢向下滚动（给予持续的紧迫感）
        this.scrollSpeed = 0.5 * this.speed * Math.max(0.2, this.physics.gravity);
        this.player.y += this.scrollSpeed;
        for (const wall of this.walls) {
            wall.y += this.scrollSpeed;
            for (const seg of wall.segments) {
                seg.y += this.scrollSpeed;
            }
        }

        // 玩家限制在屏幕内
        if (this.player.y > this.height * 0.9 && !this.player.dashing) {
            this.player.y = this.height * 0.9;
        }
        if (this.player.y < 0) {
            this.player.y = this.height * 0.3;
        }

        // 清理飞出屏幕的墙壁并生成新的
        for (let i = this.walls.length - 1; i >= 0; i--) {
            if (this.walls[i].y > this.height + 50) {
                this.walls.splice(i, 1);
            }
        }
        if (this.walls.length > 0) {
            const topWall = this.walls.reduce((min, w) => w.y < min.y ? w : min, this.walls[0]);
            if (topWall.y > -this.height * 0.5) {
                const spacing = 100 + (5 - this.difficulty) * 15;
                this.createWall(topWall.y - spacing);
            }
        }

        // 更新碎片
        for (let i = this.debris.length - 1; i >= 0; i--) {
            const d = this.debris[i];
            d.x += d.vx;
            d.y += d.vy;
            d.vy += 0.15; // 重力
            d.rotation += d.rotSpeed;
            d.alpha -= 0.015;
            if (d.alpha <= 0) this.debris.splice(i, 1);
        }

        // 基础存续加分
        this.score += dt;
    }

    createDebris(seg) {
        for (let i = 0; i < 4; i++) {
            this.debris.push({
                x: seg.x + Math.random() * seg.width,
                y: seg.y + Math.random() * seg.height,
                width: 5 + Math.random() * 10,
                height: 3 + Math.random() * 6,
                vx: (Math.random() - 0.5) * 5,
                vy: (Math.random() - 0.5) * 5,
                rotation: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() - 0.5) * 0.2,
                alpha: 0.8,
            });
        }
    }

    render() {
        const offset = this.applyShake();
        const ctx = this.ctx;

        // ===== 贯穿时的屏幕流光滤镜 =====
        if (this.isPiercing && this.player.dashing) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.fillRect(0, 0, this.width, this.height);
        }

        // 绘制墙壁
        for (const wall of this.walls) {
            for (const seg of wall.segments) {
                if (!seg.alive) continue;
                ctx.save();
                ctx.fillStyle = this.hexToRgba(this.secondaryColor, 0.7);
                ctx.shadowBlur = 5;
                ctx.shadowColor = this.secondaryColor;
                ctx.fillRect(seg.x, seg.y, seg.width - 2, seg.height);
                ctx.restore();
            }
        }

        // 绘制碎片
        for (const d of this.debris) {
            ctx.save();
            ctx.globalAlpha = d.alpha;
            ctx.translate(d.x, d.y);
            ctx.rotate(d.rotation);
            ctx.fillStyle = this.secondaryColor;
            ctx.fillRect(-d.width / 2, -d.height / 2, d.width, d.height);
            ctx.restore();
        }

        // 绘制冲刺轨迹
        if (this.player.dashing) {
            for (let i = 0; i < this.player.dashTrail.length; i++) {
                const t = this.player.dashTrail[i];
                const alpha = (i / this.player.dashTrail.length) * 0.5;
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.fillStyle = this.primaryColor;
                ctx.beginPath();
                ctx.arc(t.x, t.y, this.player.radius * 0.6, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // 绘制玩家
        const playerGlow = this.player.charging
            ? 20 + (this.player.charge / this.player.maxCharge) * 40
            : (this.player.dashing ? 35 : 20);
        this.drawGlowCircle(this.player.x, this.player.y, this.player.radius, this.primaryColor, playerGlow);

        // 蓄力指示器
        if (this.player.charging) {
            const chargeRatio = this.player.charge / this.player.maxCharge;
            ctx.save();
            ctx.strokeStyle = this.hexToRgba(this.primaryColor, 0.5 + chargeRatio * 0.5);
            ctx.lineWidth = 3;
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.primaryColor;
            ctx.beginPath();
            ctx.arc(this.player.x, this.player.y, this.player.radius + 10 + chargeRatio * 10,
                -Math.PI / 2,
                -Math.PI / 2 + Math.PI * 2 * chargeRatio
            );
            ctx.stroke();
            ctx.restore();
        }

        // 连击显示
        if (this.combo >= 2) {
            ctx.save();
            ctx.globalAlpha = 0.7;
            ctx.fillStyle = this.primaryColor;
            ctx.font = `bold 20px "Noto Sans SC"`;
            ctx.textAlign = 'center';
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.primaryColor;
            ctx.fillText(`突破 × ${this.combo}`, this.width / 2, this.height * 0.12);
            if (this.isPiercing) {
                ctx.fillText(`贯穿!`, this.width / 2, this.height * 0.12 + 25);
            }
            ctx.restore();
        }

        this.restoreShake(offset);
    }
}
