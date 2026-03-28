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
        
        // ==== Phase 5: Retaliation ====
        // ==== Phase 5: Retaliation ====
        this.retaliations = [];
        
        // ==== Phase 6: Ultimate Boss ====
        this.orbiters = [];
        this.beams = [];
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

        // 护盾自然恢复原型大小
        let isClashing = false;
        
        // ==== Phase 6: Beam Clash Logic (对波对决) ====
        for (let i = this.beams.length - 1; i >= 0; i--) {
            const b = this.beams[i];
            
            if (b.state === 'aiming') {
                b.timer -= dt;
                if (b.timer <= 0) {
                    b.state = 'firing';
                    b.timer = 5.0; // 对波持续 5 秒
                    b.clashForce = 0.5; // 进度条 50%
                    this.audio.playHit();
                    this.shakeScreen(0.5, 10);
                }
            } else if (b.state === 'firing') {
                b.timer -= dt;
                
                // 计算光束是否打在护盾上
                let angleDiff = b.angle - this.shield.angle;
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

                const isBlocked = Math.abs(angleDiff) < this.shield.arcSpan * 0.6;
                
                if (isBlocked) {
                    isClashing = true;
                    // 在护盾受击点产生大量火花爆裂
                    this.particles.emitSpark(
                        this.center.x + Math.cos(b.angle) * this.shield.radius,
                        this.center.y + Math.sin(b.angle) * this.shield.radius,
                        5,
                        this.particles._hexToRgb('#FF3333')
                    );
                    
                    // 对波角力！光束自然后退，玩家剧烈滑鼠反推
                    b.clashForce -= dt * 0.35; // 光束推力
                    b.clashForce += this.shieldAngularSpeed * 0.007; // 玩家反推力 (基于角速度)
                    
                    // 护盾半径随对波改变变形
                    this.shield.radius = 80 + (b.clashForce - 0.5) * 60; 
                    this.shakeScreen(0.2, 5);

                    if (b.clashForce >= 1.0) {
                        // 玩家对波胜利！
                        this.audio.playExplode();
                        this.shakeScreen(0.8, 20);
                        this.score += 800;
                        this.particles.emitExplode(
                            this.center.x + Math.cos(b.angle) * b.dist,
                            this.center.y + Math.sin(b.angle) * b.dist,
                            80, { color: '#FF3333', force: 10 }
                        );
                        this.addFloatingText(this.center.x, this.center.y - 80, "BEAM CRUSHED!", "#FFF", 36);
                        
                        this.projectiles = []; // 清屏
                        this.beams.splice(i, 1);
                        continue;
                    } else if (b.clashForce <= 0) {
                        // 玩家对波失败，核心受损
                        this.center.health -= dt * 50; 
                        this.triggerHitFlash(0.3);
                        this.shakeScreen(0.5, 10);
                        if (this.center.health <= 0) {
                            this.running = false;
                            this.finished = true;
                        }
                    }
                } else {
                    // 没有被挡住，直接造成极其巨大的伤害
                    b.clashForce = 0;
                    this.center.health -= dt * 40;
                    this.particles.emitSpark(this.center.x, this.center.y, 5, this.particles._hexToRgb('#FF3333'));
                    if (this.center.health <= 0) {
                        this.running = false;
                        this.finished = true;
                    }
                }

                if (b.timer <= 0) {
                    // 自然结束
                    this.beams.splice(i, 1);
                }
            }
        }

        if (!isClashing) {
            this.shield.radius += (80 - this.shield.radius) * Math.min(1, dt * 5);
        }

        // ==== Phase 6: 轨道炮更新 ====
        for (let i = this.orbiters.length - 1; i >= 0; i--) {
            const o = this.orbiters[i];
            o.angle += o.rotSpeed * dt;
            o.dist -= dt * 20; // 缓缓逼近
            o.life -= dt;
            
            o.shootTimer -= dt;
            if (o.shootTimer <= 0) {
                const ox = this.center.x + Math.cos(o.angle) * o.dist;
                const oy = this.center.y + Math.sin(o.angle) * o.dist;
                
                const tx = this.center.x - ox;
                const ty = this.center.y - oy;
                const moveDist = Math.sqrt(tx*tx + ty*ty);
                
                this.projectiles.push({
                    type: 'normal',
                    x: ox, 
                    y: oy,
                    vx: (tx / moveDist) * 300,
                    vy: (ty / moveDist) * 300,
                    size: 8
                });
                o.shootTimer = 0.5; // 每0.5秒一发
            }

            if (o.life <= 0 || o.dist < this.shield.radius + 20) {
                this.particles.emitExplode(
                    this.center.x + Math.cos(o.angle) * o.dist, 
                    this.center.y + Math.sin(o.angle) * o.dist, 
                    20, {color: '#FF3333'}
                );
                this.orbiters.splice(i, 1);
            }
        }

        // ==== Phase 5: 飞弹反击逻辑 ====
        for (let i = this.retaliations.length - 1; i >= 0; i--) {
            const r = this.retaliations[i];
            
            // 追踪最近的敌人
            let closest = null;
            let minDist = Infinity;
            for (const p of this.projectiles) {
                const pd = this.dist(p.x, p.y, r.x, r.y);
                if (pd < minDist) {
                    minDist = pd;
                    closest = p;
                }
            }

            if (closest) {
                const angleToEnemy = Math.atan2(closest.y - r.y, closest.x - r.x);
                const turnSpeed = 10.0 * dt; // 高速转向
                let angleDiff = angleToEnemy - r.angle;
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                r.angle += angleDiff * Math.min(1, turnSpeed);
            }

            r.x += Math.cos(r.angle) * r.speed * dt;
            r.y += Math.sin(r.angle) * r.speed * dt;
            r.life -= dt;
            
            if (Math.random() > 0.5) this.particles.emitSpark(r.x, r.y, 1, '#FFF'); // 尾迹

            let hit = false;
            for (let j = this.projectiles.length - 1; j >= 0; j--) {
                const p = this.projectiles[j];
                if (this.dist(r.x, r.y, p.x, p.y) < p.size + 15) {
                    this.particles.emitSpark(p.x, p.y, 25, this.particles._hexToRgb(this.secondaryColor));
                    this.audio.playExplode();
                    this.score += 20;
                    this.addFloatingText(p.x, p.y, "+20", "#FFF", 16);
                    this.projectiles.splice(j, 1);
                    hit = true;
                    break;
                }
            }

            if (hit || r.life <= 0 || r.x < -100 || r.x > this.width + 100 || r.y < -100 || r.y > this.height + 100) {
                this.retaliations.splice(i, 1);
            }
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
                        
                        // 链式摧毁：摧毁与其处于同扇形角度的附近子弹
                        for (let j = this.projectiles.length - 1; j >= 0; j--) {
                            if (j === i) continue;
                            const op = this.projectiles[j];
                            const opAngle = Math.atan2(op.y - this.center.y, op.x - this.center.x);
                            let da = opAngle - projAngle;
                            while (da > Math.PI) da -= Math.PI * 2;
                            while (da < -Math.PI) da += Math.PI * 2;
                            if (Math.abs(da) < this.shield.arcSpan) {
                                this.particles.emitSpark(op.x, op.y, 10, this.particles._hexToRgb(this.secondaryColor));
                                this.projectiles.splice(j, 1);
                                this.score += 15;
                                if (j < i) i--;
                            }
                        }

                        // ==== Phase 5: 释放追踪反击弹 ====
                        const numRetaliation = Math.min(5, 2 + Math.floor(this.difficulty / 2));
                        for(let k=0; k<numRetaliation; k++) {
                            this.retaliations.push({
                                x: p.x,
                                y: p.y,
                                angle: this.shield.angle + (Math.random() - 0.5) * 1.5,
                                speed: 800,
                                life: 2.0
                            });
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
        const dist = Math.max(this.width, this.height) * 0.7;
        const baseSpeed = (2 + this.difficulty * 0.4) * this.speed * Math.max(0.2, this.physics.gravity);
        
        // ==== Phase 5 & 6: 特殊阵型与Boss级威胁 ====
        if (this.difficulty >= 3 && Math.random() < 0.2) {
            const formationType = Math.random();
            
            if (formationType < 0.25) { // 25% 环形
                const num = 6 + Math.floor(this.difficulty * 1.5);
                const baseAngle = Math.random() * Math.PI * 2;
                for (let i = 0; i < num; i++) {
                    const angle = baseAngle + (i / num) * Math.PI * 2;
                    const x = this.center.x + Math.cos(angle) * dist;
                    const y = this.center.y + Math.sin(angle) * dist;
                    const toCenter = Math.atan2(this.center.y - y, this.center.x - x);
                    this.projectiles.push({
                        type: 'normal',
                        x, y,
                        vx: Math.cos(toCenter) * baseSpeed * 0.7, // 阵型速度慢，压迫感强
                        vy: Math.sin(toCenter) * baseSpeed * 0.7,
                        size: 6,
                    });
                }
            } else if (formationType < 0.5) { // 25% 波浪
                // wave (波浪切入)
                const num = 4 + Math.floor(this.difficulty);
                const baseAngle = Math.random() * Math.PI * 2;
                for (let i = 0; i < num; i++) {
                    const angle = baseAngle + (i - num/2) * 0.15;
                    const x = this.center.x + Math.cos(angle) * (dist + i * 20); // 阶梯距离
                    const y = this.center.y + Math.sin(angle) * (dist + i * 20);
                    const toCenter = Math.atan2(this.center.y - y, this.center.x - x);
                    this.projectiles.push({
                        type: 'normal',
                        x, y,
                        vx: Math.cos(toCenter) * baseSpeed * 1.2, // 阶梯波速度快
                        vy: Math.sin(toCenter) * baseSpeed * 1.2,
                        size: 8,
                    });
                }
            } else if (formationType < 0.8 || this.difficulty < 4) { // 30% 轨道炮 (低难度备选)
                const distOuter = Math.max(this.width, this.height) * 0.5;
                this.orbiters.push({
                    angle: Math.random() * Math.PI * 2,
                    dist: distOuter,
                    rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.8 + Math.random() * 0.5),
                    size: 15,
                    life: 6.0,
                    shootTimer: 0
                });
            } else {
                // 20% 高能激光对决 (仅高难度)
                this.beams.push({
                    angle: Math.random() * Math.PI * 2,
                    dist: Math.max(this.width, this.height) * 0.6,
                    state: 'aiming',
                    timer: 1.5,
                    clashForce: 0 
                });
            }
            return; // 阵型生成后跳过普通生成
        }

        const angle = Math.random() * Math.PI * 2;
        const x = this.center.x + Math.cos(angle) * dist;
        const y = this.center.y + Math.sin(angle) * dist;
        const toCenter = Math.atan2(this.center.y - y, this.center.x - x);
        const speed = baseSpeed + Math.random() * 1.5;

        // 添加微小随机偏移让弹道更自然
        const spread = (Math.random() - 0.5) * 0.2;

        this.projectiles.push({
            type: 'normal',
            x, y,
            vx: Math.cos(toCenter + spread) * speed,
            vy: Math.sin(toCenter + spread) * speed,
            size: 5 + Math.random() * 3,
        });

        // 高难度时同时生成多个散弹
        if (this.difficulty >= 4 && Math.random() < 0.3) {
            const angle2 = angle + (Math.random() - 0.5) * 0.5;
            const x2 = this.center.x + Math.cos(angle2) * dist;
            const y2 = this.center.y + Math.sin(angle2) * dist;
            const toCenter2 = Math.atan2(this.center.y - y2, this.center.x - x2);
            this.projectiles.push({
                type: 'normal',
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
            if (p.type === 'normal') {
                ctx.save();
                ctx.shadowBlur = 10;
                ctx.shadowColor = this.secondaryColor;
                ctx.fillStyle = this.secondaryColor;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // 绘制轨道炮
        for (const o of this.orbiters) {
            const ox = this.center.x + Math.cos(o.angle) * o.dist;
            const oy = this.center.y + Math.sin(o.angle) * o.dist;
            
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(o.angle);
            ctx.fillStyle = '#FF3333';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#FF3333';
            ctx.beginPath();
            ctx.arc(0, 0, o.size, 0, Math.PI * 2);
            ctx.fill();
            
            // orbit wings
            ctx.fillStyle = '#FFF';
            ctx.fillRect(-o.size, -2, o.size * 2, 4);
            ctx.restore();
        }

        // 绘制高能激光对决
        for (const b of this.beams) {
            ctx.save();
            const bx = this.center.x + Math.cos(b.angle) * b.dist;
            const by = this.center.y + Math.sin(b.angle) * b.dist;
            
            ctx.translate(bx, by);
            ctx.rotate(b.angle + Math.PI); // point towards center
            
            // 敌方炮口
            ctx.fillStyle = '#FF3333';
            ctx.fillRect(-20, -10, 40, 20);

            if (b.state === 'aiming') {
                ctx.strokeStyle = `rgba(255, 50, 50, ${1 - b.timer / 1.5})`;
                ctx.setLineDash([10, 10]);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(b.dist, 0);
                ctx.stroke();
            } else if (b.state === 'firing') {
                let strikeDist = b.dist; // Full distance to core
                if (b.clashForce > 0 && b.clashForce < 1) {
                    // Blocked by shield
                    strikeDist = b.dist - this.shield.radius;
                }
                
                // 激光本体
                const vibrate = (Math.random() - 0.5) * 8;
                ctx.shadowBlur = 20;
                ctx.shadowColor = '#FF3333';
                ctx.fillStyle = '#FF3333';
                ctx.fillRect(0, -15 + vibrate, strikeDist, 30);
                ctx.fillStyle = '#FFF';
                ctx.fillRect(0, -5 + vibrate, strikeDist, 10);
                
                // 如果正在对波，在碰撞点绘制激烈爆炸
                if (b.clashForce > 0 && b.clashForce < 1) {
                    ctx.fillStyle = '#FFF';
                    ctx.beginPath();
                    ctx.arc(strikeDist, 0 + vibrate, 40 + Math.random() * 20, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();
        }

        // 绘制追踪反击弹
        for (const r of this.retaliations) {
            ctx.save();
            ctx.translate(r.x, r.y);
            ctx.rotate(r.angle);
            ctx.fillStyle = '#FFF';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#FFF';
            ctx.fillRect(-10, -2, 20, 4);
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
