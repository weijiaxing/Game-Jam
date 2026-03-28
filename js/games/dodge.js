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

        // 擦弹系统 (Graze) 和 子弹时间 (Slow Motion)
        this.grazeRadius = this.player.radius + 20;
        this.isSlowingDown = false;
        this.stamina = 100; // 用于限制子弹时间

        // 难度递增
        this.elapsedTime = 0;

        // ==== Juice: Dash (极速甩拽无敌帧) ====
        this.lastMouseX = this.player.x;
        this.dashTimer = 0;
        this.dashCooldown = 0;
        this.ghostCombo = 0;
    }

    handleMouseDown(x, y) {
        this.isSlowingDown = true;
    }

    handleMouseUp(x, y) {
        this.isSlowingDown = false;
    }

    updateGame(dt) {
        // ==== 子弹时间逻辑 ====
        let timeScale = 1.0;
        if (this.isSlowingDown && this.stamina > 0) {
            timeScale = 0.3; // 时间变慢
            this.stamina = Math.max(0, this.stamina - dt * 30); // 消耗耐力
            this.score = Math.max(0, this.score - dt * 2); // 消耗些许分数换取安全
        } else {
            this.stamina = Math.min(100, this.stamina + dt * 15); // 恢复耐力
        }
        
        const effectiveDt = dt * timeScale;
        this.elapsedTime += effectiveDt;

        // 玩家跟踪鼠标 (friction 影响滑行手感，值越小越冰面滑行)
        const targetX = this.mouseX;
        const lerpFactor = Math.max(0.01, 0.25 * this.physics.friction);
        this.player.x += (targetX - this.player.x) * lerpFactor;
        this.player.x = Math.max(this.player.radius, Math.min(this.width - this.player.radius, this.player.x));

        // 检测急速甩拽触发 Dash 无敌帧
        const dx = this.mouseX - this.lastMouseX;
        const mouseSpeed = Math.abs(dx) / effectiveDt;
        if (mouseSpeed > 4000 && this.dashCooldown <= 0) {
            this.dashTimer = 0.2; // 200ms 无敌
            this.dashCooldown = 1.0;
            this.addFloatingText(this.player.x, this.player.y - 20, "DASH!", "#FFF", 16);
            this.audio.playClick();
        }
        this.lastMouseX = this.mouseX;

        if (this.dashTimer > 0) this.dashTimer -= effectiveDt;
        if (this.dashCooldown > 0) this.dashCooldown -= effectiveDt;

        // 保存轨迹
        this.player.trail.push({ x: this.player.x, y: this.player.y });
        if (this.player.trail.length > 15) this.player.trail.shift();

        // 生成威胁
        this.spawnTimer -= effectiveDt;
        if (this.spawnTimer <= 0) {
            this.spawnThreat();
            // 难度递增：加快生成速度
            const progressFactor = 1 + this.elapsedTime * 0.03;
            this.spawnTimer = this.spawnInterval / progressFactor;
        }

        // 更新威胁
        for (let i = this.threats.length - 1; i >= 0; i--) {
            const t = this.threats[i];
            
            if (t.type === 'normal') {
                t.y += t.speed * timeScale;
                
                // 追踪行为
                if (t.isTracking) t.x += (this.player.x - t.x) * 0.02 * this.physics.gravity * timeScale;
                t.rotation += t.rotSpeed * timeScale;

                // 接近检测（near miss & graze）
                const d = this.dist(this.player.x, this.player.y, t.x, t.y);
                
                if (d < this.player.radius + t.size + 18 && d > this.player.radius + t.size) {
                    if (!t.grazed) {
                        this.score += 8;
                        this.combo++;
                        t.grazed = true;
                        this.audio.playHit();
                        this.particles.emitSpark(this.player.x, this.player.y, 5, '#FFFFFF');
                        this.addFloatingText(t.x, t.y, "GRAZE!", "#FFF", 16);
                    }
                }

                if (d < 60 && !t.nearMissTriggered && d > this.player.radius + t.size) t.nearMiss = true;

                // 碰撞检测
                if (d < this.player.radius + t.size) {
                    if (this.dashTimer > 0) {
                        // Dash 幽灵穿透
                        if (!t.ghosted) {
                            t.ghosted = true;
                            this.ghostCombo++;
                            this.score += 20 * this.ghostCombo;
                            this.addFloatingText(this.player.x, this.player.y, "GHOST!", this.primaryColor, 20);
                            this.audio.playClick(); // 替换为更好听的音效
                        }
                    } else {
                        // 受击
                        this.audio.playHit();
                        this.shakeScreen(0.3, 10);
                        this.triggerHitFlash(0.1);
                        this.particles.emitSpark(t.x, t.y, 15, this.particles._hexToRgb(this.secondaryColor));
                        this.score = Math.max(0, this.score - 15);
                        this.combo = 0;
                        this.ghostCombo = 0;
                        this.stamina -= 20;
                        this.threats.splice(i, 1);
                        continue;
                    }
                }

                if (t.y > this.height + 30) {
                    if (t.nearMiss && !t.nearMissTriggered) {
                        this.nearMissBonus += 5;
                        this.score += 5;
                        this.combo++;
                        this.maxCombo = Math.max(this.maxCombo, this.combo);
                    }
                    this.score += 2;
                    this.threats.splice(i, 1);
                }
            } else if (t.type === 'ghost') {
                // ==== Phase 6: Ghost Missile ====
                t.age += effectiveDt;
                t.speed += effectiveDt * 80; // 越活越快
                
                // 死死追踪玩家
                const dx = this.player.x - t.x;
                const dy = this.player.y - t.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                
                t.x += (dx / dist) * t.speed * timeScale;
                t.y += (dy / dist) * t.speed * timeScale;
                t.rotation = Math.atan2(dy, dx) + Math.PI / 2; 

                // 碰撞检测
                if (dist < this.player.radius + t.size) {
                    if (this.dashTimer > 0) {
                        if (!t.ghosted) {
                            t.ghosted = true;
                            this.ghostCombo++;
                            this.score += 50 * this.ghostCombo;
                            this.addFloatingText(this.player.x, this.player.y, "PHANTOM DODGE!", '#A855F7', 24);
                            this.audio.playClick();
                        }
                    } else {
                        // 被死神击中，惩罚极重
                        this.audio.playHit();
                        this.shakeScreen(0.5, 20);
                        this.triggerHitFlash(0.3);
                        this.particles.emitExplode(t.x, t.y, 40, { color: '#A855F7', force: 6 });
                        this.score = Math.max(0, this.score - 50);
                        this.combo = 0;
                        this.ghostCombo = 0;
                        this.stamina -= 50;
                        this.threats.splice(i, 1);
                        continue;
                    }
                }
            } else if (t.type === 'laser') {
                if (t.state === 'aiming') {
                    // 瞄准玩家x轴
                    t.x += (this.player.x - t.x) * 0.05 * timeScale;
                    t.fuse -= effectiveDt;
                    if (t.fuse <= 0) {
                        t.state = 'firing';
                        t.fuse = 0.2; // 开火持续 0.2s
                        this.shakeScreen(0.2, 5);
                        this.audio.playHit(); // Laser sound
                    }
                } else if (t.state === 'firing') {
                    t.fuse -= effectiveDt;
                    // X轴直线判定
                    if (Math.abs(this.player.x - t.x) < this.player.radius + 15) {
                        if (this.dashTimer > 0) {
                            if (!t.ghosted) {
                                t.ghosted = true;
                                this.ghostCombo++;
                                this.score += 30;
                                this.addFloatingText(this.player.x, this.player.y, "SHADOW!", this.primaryColor, 20);
                            }
                        } else if (!t.hitTriggered) {
                            t.hitTriggered = true;
                            this.audio.playHit();
                            this.shakeScreen(0.3, 15);
                            this.triggerHitFlash(0.15);
                            this.score = Math.max(0, this.score - 20);
                            this.combo = 0;
                            this.ghostCombo = 0;
                            this.stamina -= 30;
                        }
                    }
                    if (t.fuse <= 0) {
                        this.threats.splice(i, 1);
                        continue;
                    }
                }
            } else if (t.type === 'bomb') {
                t.y += t.speed * timeScale;
                t.rotation += t.rotSpeed * timeScale;
                
                if (t.y > this.height * 0.4 && !t.primed) {
                    t.primed = true;
                    t.speed = 0;
                    t.fuse = 1.0;
                }
                
                if (t.primed) {
                    t.fuse -= effectiveDt;
                    
                    // ==== Phase 6: Bomb Energy Reversal (极限反弹) ====
                    // 在炸弹即将爆炸（高频闪红，fuse < 0.3）的瞬间穿过炸弹核心
                    const d = this.dist(this.player.x, this.player.y, t.x, t.y);
                    if (t.fuse > 0 && t.fuse <= 0.3 && this.dashTimer > 0 && d < this.player.radius + t.size + 15) {
                        this.shakeScreen(0.8, 30); // 史诗级震屏
                        this.triggerHitFlash(0.5);
                        this.audio.playReveal(); 
                        this.particles.emitExplode(t.x, t.y, 100, { color: '#00E676', force: 15 });
                        this.addFloatingText(t.x, t.y - 40, "ENERGY REVERSAL!", "#00E676", 36);
                        this.score += 500;
                        this.stamina = 100; // 回满耐力
                        
                        // 秒杀全屏敌人
                        this.threats = []; 
                        break; 
                    }

                    if (t.fuse <= 0) {
                        // 爆炸
                        this.shakeScreen(0.4, 15);
                        this.audio.playExplode();
                        this.particles.emitExplode(t.x, t.y, 30, { color: '#FF3333', force: 5 });
                        
                        const d = this.dist(this.player.x, this.player.y, t.x, t.y);
                        if (d < 150) { // 爆炸半径
                            if (this.dashTimer > 0) {
                                this.score += 40;
                                this.addFloatingText(this.player.x, this.player.y, "GHOST!", this.primaryColor, 20);
                            } else {
                                this.audio.playHit();
                                this.triggerHitFlash(0.2);
                                this.score = Math.max(0, this.score - 30);
                                this.combo = 0;
                                this.ghostCombo = 0;
                                this.stamina -= 40;
                            }
                        }
                        this.threats.splice(i, 1);
                        continue;
                    }
                }
            }
        }
    }

    spawnThreat() {
        const progressFactor = 1 + this.elapsedTime * 0.02;
        const baseSpeed = 2.5 * this.speed * progressFactor * Math.max(0.2, this.physics.gravity);
        const count = Math.random() < 0.3 * (this.difficulty / 5) ? 2 : 1;

        for (let i = 0; i < count; i++) {
            const rand = Math.random();
            let type = 'normal';
            if (this.difficulty >= 3) {
                if (rand < 0.1) type = 'laser';
                else if (rand < 0.2) type = 'bomb';
                else if (rand < 0.25) type = 'ghost'; // ==== Phase 6: 死神导弹 ====
            }

            this.threats.push({
                type,
                x: Math.random() * (this.width - 60) + 30,
                y: type === 'laser' ? 0 : -20,
                size: Math.random() * 10 + 8,
                speed: baseSpeed + Math.random() * 1.5,
                rotation: 0,
                rotSpeed: (Math.random() - 0.5) * 0.1,
                nearMiss: false,
                nearMissTriggered: false,
                isTracking: this.rules.threat_behavior === 'track' && Math.random() > 0.3,
                
                // 特定属性
                state: 'aiming',
                fuse: type === 'laser' ? 1.0 : 0,
                primed: false,
                age: 0
            });
        }
    }

    render() {
        const offset = this.applyShake();
        const ctx = this.ctx;

        // 子弹时间变暗滤镜
        if (this.isSlowingDown && this.stamina > 0) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
            ctx.fillRect(0, 0, this.width, this.height);
        }

        // 绘制玩家轨迹
        for (let i = 0; i < this.player.trail.length; i++) {
            const t = this.player.trail[i];
            const alpha = (i / this.player.trail.length) * 0.3;
            const size = this.player.radius * (i / this.player.trail.length) * 0.8;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = this.dashTimer > 0 ? '#FFF' : this.primaryColor;
            ctx.beginPath();
            ctx.arc(t.x, t.y, size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 绘制玩家
        const playerColor = this.dashTimer > 0 ? '#FFF' : this.primaryColor;
        this.drawGlowCircle(this.player.x, this.player.y, this.player.radius, playerColor, 25);

        // 内核白光
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(this.player.x, this.player.y, this.player.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 绘制玩家外围擦弹环
        ctx.save();
        ctx.globalAlpha = 0.2 + 0.1 * Math.sin(this.elapsedTime * 10);
        ctx.strokeStyle = this.primaryColor;
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(this.player.x, this.player.y, this.player.radius + 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 绘制威胁
        for (const t of this.threats) {
            ctx.save();
            ctx.translate(t.x, t.y);
            
            if (t.type === 'normal') {
                ctx.rotate(t.rotation);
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
            } else if (t.type === 'laser') {
                if (t.state === 'aiming') {
                    // 警戒线
                    ctx.strokeStyle = `rgba(255, 50, 50, ${1 - t.fuse})`;
                    ctx.setLineDash([10, 10]);
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(0, this.height);
                    ctx.stroke();
                } else if (t.state === 'firing') {
                    // 激光柱
                    ctx.shadowBlur = 20;
                    ctx.shadowColor = '#FF3333';
                    ctx.fillStyle = '#FF3333';
                    ctx.fillRect(-t.size, 0, t.size * 2, this.height);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(-t.size * 0.5, 0, t.size, this.height);
                }
            } else if (t.type === 'bomb') {
                ctx.rotate(t.rotation);
                const pulse = t.primed ? 1 + Math.sin(this.elapsedTime * (t.fuse <= 0.3 ? 50 : 20)) * 0.5 : 1;
                ctx.shadowBlur = 20;
                // 快要爆时变绿光提示反弹时机
                const bombColor = (t.primed && t.fuse <= 0.3) ? '#00E676' : '#FF3333';
                ctx.shadowColor = bombColor;
                ctx.fillStyle = this.hexToRgba(bombColor, 0.9);
                ctx.beginPath();
                ctx.arc(0, 0, t.size * pulse, 0, Math.PI * 2);
                ctx.fill();
            } else if (t.type === 'ghost') {
                // 死神导弹：带残影的紫色箭头
                ctx.rotate(t.rotation);
                ctx.shadowBlur = 15;
                ctx.shadowColor = '#A855F7';
                ctx.fillStyle = this.hexToRgba('#A855F7', 0.9);
                ctx.beginPath();
                ctx.moveTo(0, t.size * 1.5);
                ctx.lineTo(t.size * 0.8, -t.size);
                ctx.lineTo(0, -t.size * 0.5);
                ctx.lineTo(-t.size * 0.8, -t.size);
                ctx.closePath();
                ctx.fill();
            }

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
        // 耐力条 (用来施放子弹时间)
        ctx.save();
        ctx.fillStyle = '#333';
        ctx.fillRect(this.width / 2 - 50, this.player.y + 35, 100, 4);
        ctx.fillStyle = this.isSlowingDown ? '#FFFFFF' : this.primaryColor;
        ctx.fillRect(this.width / 2 - 50, this.player.y + 35, this.stamina, 4);
        ctx.restore();

        this.restoreShake(offset);
    }
}
