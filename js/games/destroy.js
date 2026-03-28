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
        this.hazards = []; // ==== Phase 5: Sawblades ====
        this.bullets = []; // ==== Phase 6: Demon Eye Bullets ====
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
            this.createHazards(y - spacing / 2);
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
        const segments = [];
        const segCount = 5 + Math.floor(Math.random() * 4);
        const segWidth = this.width / segCount;

        for (let i = 0; i < segCount; i++) {
            // ==== Phase 5: Explosive Nodes ====
            const isExplosive = Math.random() < 0.15; // 15% 几率为引爆节点
            // ==== Phase 6: Demon Eye ====
            const isEye = this.difficulty >= 4 && !isExplosive && Math.random() < 0.15;
            
            segments.push({
                x: i * segWidth,
                width: segWidth,
                y: y,
                height: thickness,
                alive: true,
                offsetY: 0,
                isExplosive,
                isEye,
                eyeTimer: isEye ? 2.0 : 0
            });
        }
        return segments;
    }

    createHazards(y) {
        // ==== Phase 5: Moving Sawblades ====
        if (this.difficulty >= 3 && Math.random() < 0.4) {
            this.hazards.push({
                x: Math.random() * this.width,
                y: y,
                radius: 14,
                vx: (Math.random() > 0.5 ? 1 : -1) * (150 + this.difficulty * 20),
                rotation: 0
            });
        }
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
                        
                        this.audio.playHit();
                        this.hitStopTimer = 0.05; // 50ms 卡肉感
                        
                        // ==== Phase 5: 爆炸核心被击中 ====
                        if (seg.isExplosive) {
                            this.audio.playExplode();
                            this.shakeScreen(0.5, 20);
                            this.addFloatingText(seg.x, seg.y, "BOOM!", "#FF3333", 24);
                            this.particles.emitExplode(seg.x + seg.width/2, seg.y, 40, { color: '#FF3333', force: 8 });
                            
                            // 破坏左右两侧墙段
                            const idx = wall.segments.indexOf(seg);
                            if (idx > 0 && wall.segments[idx-1].alive) {
                                wall.segments[idx-1].alive = false;
                                this.createDebris(wall.segments[idx-1]);
                            }
                            if (idx < wall.segments.length-1 && wall.segments[idx+1].alive) {
                                wall.segments[idx+1].alive = false;
                                this.createDebris(wall.segments[idx+1]);
                            }
                            
                            // 极强推进力
                            if (this.player.dashVY > -(15 * this.speed)) {
                                this.player.dashVY -= 6 * this.speed;
                            }
                            this.score += 50;
                        } else {
                            this.particles.emitExplode(
                                seg.x + seg.width / 2, seg.y + seg.height / 2,
                                15, { color: this.particles._hexToRgb(this.primaryColor), force: 3 }
                            );
                            this.shakeScreen(0.25, 12);
                            
                            // ==== Phase 6: Demon Eye Deflect ====
                            if (seg.isEye && this.isPiercing) {
                                this.audio.playReveal();
                                this.shakeScreen(0.6, 25);
                                this.particles.emitExplode(seg.x + seg.width/2, seg.y, 60, { color: '#00E676', force: 10 });
                                this.addFloatingText(seg.x, seg.y - 30, "DEFLECT!", "#00E676", 36);
                                this.score += 200;
                                
                                // 反射全屏跟踪弹
                                for (let b of this.bullets) {
                                    if (!b.isDeflected) {
                                        b.isDeflected = true;
                                        b.vx *= -1.5;
                                        b.vy = -Math.abs(b.vy * 1.5) - 400; // 强势射回上方
                                    }
                                }
                            }
                            
                            if (!this.isPiercing) {
                                this.player.dashVY *= 0.4; // 减速惩罚
                                this.triggerHitFlash(0.05);
                            } else {
                                this.player.dashVY *= 0.95; 
                                this.score += 15;
                                this.particles.emitSpark(seg.x + seg.width / 2, seg.y, 25, '#FFF');
                                this.addFloatingText(seg.x, seg.y, "PIERCE!", "#FFF", 20);
                            }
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
                
                // ==== Phase 6: 恶魔之眼开火逻辑 ====
                if (seg.isEye && seg.alive && seg.y > 0) {
                    seg.eyeTimer -= dt;
                    if (seg.eyeTimer <= 0) {
                        const angle = Math.atan2(this.player.y - seg.y, this.player.x - (seg.x + seg.width/2));
                        this.bullets.push({
                            x: seg.x + seg.width/2,
                            y: seg.y + seg.height,
                            vx: Math.cos(angle) * 350,
                            vy: Math.sin(angle) * 350,
                            isDeflected: false,
                            radius: 6
                        });
                        seg.eyeTimer = 0.8;
                    }
                }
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
                this.createHazards(topWall.y - spacing * 1.5);
            }
        }

        // ==== Phase 5: 巡逻电锯更新 ====
        for(let i = this.hazards.length - 1; i >= 0; i--) {
            const h = this.hazards[i];
            h.x += h.vx * dt;
            h.y += this.scrollSpeed;
            h.rotation += 15 * dt * (h.vx > 0 ? 1 : -1);
            
            if (h.x - h.radius < 0 || h.x + h.radius > this.width) {
                h.vx *= -1;
            }

            if (this.player.dashing && this.dist(this.player.x, this.player.y, h.x, h.y) < this.player.radius + h.radius) {
                if (this.isPiercing) {
                    // 绞碎电锯
                    this.score += 30;
                    this.addFloatingText(h.x, h.y, "CRUSH!", "#FFF", 20);
                    this.particles.emitExplode(h.x, h.y, 20, { color: '#FF3333', force: 5 });
                    this.hazards.splice(i, 1);
                    continue;
                } else {
                    // 弹回惩罚
                    this.player.dashVY = Math.abs(this.player.dashVY) * 0.5 + 2 * this.speed;
                    this.player.dashing = false;
                    this.player.charge = 0;
                    this.audio.playHit();
                    this.shakeScreen(0.4, 15);
                    this.triggerHitFlash(0.2);
                    this.combo = 0;
                    this.score = Math.max(0, this.score - 30);
                }
            }

            if (h.y > this.height + 50) this.hazards.splice(i, 1);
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

        // ==== Phase 6: 更新子弹 ====
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.x += b.vx * dt;
            b.y += Math.max(-500, b.vy * dt);

            if (!b.isDeflected) {
                // 击中玩家
                if (this.dist(this.player.x, this.player.y, b.x, b.y) < this.player.radius + b.radius) {
                    this.score = Math.max(0, this.score - 20);
                    this.audio.playHit();
                    this.triggerHitFlash(0.2);
                    this.shakeScreen(0.3, 10);
                    if (!this.isPiercing && this.player.dashing) this.player.dashVY *= 0.5;
                    this.bullets.splice(i, 1);
                    continue;
                }
            } else {
                // 返弹击中墙壁
                let hitWall = false;
                for (const wall of this.walls) {
                    if (wall.broken) continue;
                    for (const seg of wall.segments) {
                        if (!seg.alive) continue;
                        if (b.y - b.radius < seg.y + seg.height &&
                            b.y + b.radius > seg.y &&
                            b.x + b.radius > seg.x &&
                            b.x - b.radius < seg.x + seg.width) {
                                
                            seg.alive = false;
                            this.createDebris(seg);
                            this.particles.emitExplode(b.x, b.y, 20, {color: '#FFF'});
                            this.score += 20;
                            hitWall = true;
                            // 如果是炸弹核心被偏转子弹打中，也引爆！
                            if (seg.isExplosive) {
                                this.audio.playExplode();
                                this.shakeScreen(0.5, 20);
                                this.addFloatingText(seg.x, seg.y, "BOOM!", "#FF3333", 24);
                                this.particles.emitExplode(seg.x + seg.width/2, seg.y, 40, { color: '#FF3333', force: 8 });
                            }
                            break;
                        }
                    }
                    if (hitWall) break;
                }
                if (hitWall) {
                    this.bullets.splice(i, 1);
                    continue;
                }
            }
            if (b.y > this.height + 50 || b.y < -50 || b.x < -50 || b.x > this.width + 50) {
                this.bullets.splice(i, 1);
            }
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
                ctx.fillStyle = seg.isExplosive ? this.hexToRgba('#FF3333', 0.8) : this.hexToRgba(this.secondaryColor, 0.7);
                ctx.shadowBlur = seg.isExplosive ? 15 : 5;
                ctx.shadowColor = seg.isExplosive ? '#FF3333' : this.secondaryColor;
                ctx.fillRect(seg.x, seg.y, seg.width - 2, seg.height);
                
                // ==== Phase 6: Demon Eye 发光核心 ====
                if (seg.isEye) {
                    ctx.fillStyle = '#1A0000';
                    ctx.fillRect(seg.x + seg.width/2 - 8, seg.y + seg.height/2 - 4, 16, 8);
                    const pupil = seg.eyeTimer < 0.2 ? '#FFF' : '#FF3333';
                    ctx.fillStyle = pupil;
                    ctx.shadowBlur = 10;
                    ctx.shadowColor = pupil;
                    ctx.fillRect(seg.x + seg.width/2 - 3, seg.y + seg.height/2 - 3, 6, 6);
                }
                
                ctx.restore();
            }
        }

        // ==== Phase 5: 绘制电锯 ====
        for (const h of this.hazards) {
            ctx.save();
            ctx.translate(h.x, h.y);
            ctx.rotate(h.rotation);
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#FF3333';
            ctx.fillStyle = '#FF3333';
            
            ctx.beginPath();
            for(let i=0; i<8; i++) {
                const angle = (i * Math.PI) / 4;
                ctx.lineTo(Math.cos(angle) * h.radius, Math.sin(angle) * h.radius);
                ctx.lineTo(Math.cos(angle + 0.3) * (h.radius * 0.5), Math.sin(angle + 0.3) * (h.radius * 0.5));
            }
            ctx.closePath();
            ctx.fill();
            
            ctx.fillStyle = '#FFF';
            ctx.beginPath();
            ctx.arc(0, 0, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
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

        // ==== Phase 6: 绘制子弹 ====
        for (const b of this.bullets) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
            ctx.fillStyle = b.isDeflected ? '#FFF' : '#FF3333';
            ctx.shadowBlur = 10;
            ctx.shadowColor = b.isDeflected ? '#FFF' : '#FF3333';
            ctx.fill();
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
