/**
 * 平衡模板 - 《一念之间》
 * 玩法：鼠标左右控制平台倾斜，保持光球不坠落
 */

import { BaseGame } from './base.js';

export class BalanceGame extends BaseGame {
    init() {
        this.basePlatformWidth = 200;
        this.platform = {
            x: this.width / 2,
            y: this.height * 0.6,
            width: this.basePlatformWidth,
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
        
        // ==== Phase 5: Meteors ====
        this.meteors = [];
        this.meteorTimer = 2.0;

        // ==== Phase 6: Black Holes & Home Runs ====
        this.blackholes = [];
        this.blackholeTimer = 5.0;
        this.lastPlatformAngle = 0;
        this.angularVelocity = 0;
    }

    updateGame(dt) {
        if (this.resonanceEffectTimer > 0) {
            this.resonanceEffectTimer -= dt;
        }

        this.elapsedTime += dt;
        this.orb.pulsePhase += dt * 3;

        // ==== Phase 5: 平台持续风化缩短 ====
        const shrinkRate = 2 + this.difficulty * 0.5;
        this.platform.width = Math.max(40, this.platform.width - dt * shrinkRate);

        // 平台角度跟踪鼠标
        const mouseRatio = (this.mouseX - this.width / 2) / (this.width / 2);
        this.platform.targetAngle = mouseRatio * (Math.PI / 6); // 最大倾斜30度
        this.platform.angle += (this.platform.targetAngle - this.platform.angle) * 0.08;

        // 计算角速度用于 Phase 6 全垒打判定
        this.angularVelocity = (this.platform.angle - this.lastPlatformAngle) / dt;
        this.lastPlatformAngle = this.platform.angle;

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
        } // 补充缺失的括号
        
        // ==== Phase 6: 黑洞生成与牵引力 ====
        this.blackholeTimer -= dt;
        if (this.difficulty >= 4 && this.blackholeTimer <= 0 && this.blackholes.length < 2) {
            const side = Math.random() > 0.5 ? 1 : -1;
            this.blackholes.push({
                x: this.platform.x + side * (this.platform.width * 1.5 + Math.random() * 50),
                y: this.platform.y - 100 - Math.random() * 100,
                radius: 20,
                strength: 50 + this.difficulty * 10,
                age: 0
            });
            this.blackholeTimer = 6.0 + Math.random() * 4.0;
        }

        for (let i = this.blackholes.length - 1; i >= 0; i--) {
            const bh = this.blackholes[i];
            bh.age += dt;
            
            if (this.orb.onPlatform) {
                const dx = bh.x - this.orb.x;
                const dy = bh.y - this.orb.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                
                const dirX = dx / dist; // 沿 X 轴的拉扯比例
                const localPull = dirX * Math.cos(-this.platform.angle); // 映射到平台倾角方向
                
                this.orb.vx += localPull * bh.strength * 0.02 * dt * 60; // 持续的牵引力
                
                // 飘出黑暗粒子特效指示方向
                if (Math.random() < 0.1) this.particles.emitSpark(this.orb.x, this.orb.y, 1, '#1A1A1A');
            }
        }

        // ==== Phase 5: 陨石坠击 ====
        this.meteorTimer -= dt;
        if (this.difficulty >= 3 && this.meteorTimer <= 0) {
            this.meteors.push({
                x: this.platform.x + (Math.random() - 0.5) * this.platform.width * 1.5,
                y: -50,
                radius: 8 + Math.random() * 6,
                vy: 400 + Math.random() * 200,
                vx: (Math.random() - 0.5) * 50
            });
            this.meteorTimer = 1.5 + Math.random() * 2.5;
        }

        for (let i = this.meteors.length - 1; i >= 0; i--) {
            const m = this.meteors[i];
            m.y += m.vy * dt;
            m.x += m.vx * dt;

            // 碰撞检测：陨石 vs 倾斜平台
            const dx = m.x - this.platform.x;
            const dy = m.y - this.platform.y;
            // 将陨石坐标转换到平台的局部坐标系
            const localX = dx * Math.cos(-this.platform.angle) - dy * Math.sin(-this.platform.angle);
            const localY = dx * Math.sin(-this.platform.angle) + dy * Math.cos(-this.platform.angle);

            if (Math.abs(localX) < this.platform.width / 2 + m.radius && Math.abs(localY) < m.radius + 3) {
                if (!m.isDeflected) {
                    // ==== Phase 6: HOME RUN! (触板瞬间鼠标急速往反方向抬起) ====
                    let isHomeRun = false;
                    // 如果陨石砸在右侧，玩家需往左猛甩鼠标使右侧平台急速抬升（角度急速减小，角速度为负极大值）
                    if (localX > this.platform.width * 0.25 && this.angularVelocity < -2.5) isHomeRun = true;
                    // 如果陨石砸在左侧，玩家需往右猛甩使左侧急速抬升（角度急速变大，角速度正极大值）
                    if (localX < -this.platform.width * 0.25 && this.angularVelocity > 2.5) isHomeRun = true;
                    
                    if (isHomeRun) {
                        this.audio.playReveal();
                        this.shakeScreen(0.8, 25);
                        this.particles.emitExplode(m.x, m.y, 60, { color: '#00E676', force: 10 });
                        this.addFloatingText(m.x, m.y - 30, "HOME RUN!", "#00E676", 36);
                        this.score += 300;
                        
                        m.isDeflected = true;
                        m.color = '#00E676';
                        
                        // 反弹轨迹
                        const outDir = localX > 0 ? 1 : -1;
                        m.vy = -600; 
                        m.vx = outDir * 500;
                        
                        // 导向距离最近的黑洞
                        let targetBH = null;
                        for (let bh of this.blackholes) {
                            if ((bh.x - this.platform.x) * outDir > 0) { // 同侧黑洞
                                targetBH = bh;
                                break;
                            }
                        }
                        if (targetBH) {
                            const bhDir = Math.atan2(targetBH.y - m.y, targetBH.x - m.x);
                            m.vx = Math.cos(bhDir) * 900;
                            m.vy = Math.sin(bhDir) * 900;
                        }
                        
                        continue; // 不产生负面扭矩
                    }

                    // 普通挨砸
                    this.audio.playExplode();
                    this.shakeScreen(0.4, 20);
                    this.particles.emitExplode(m.x, m.y, 25, { color: '#FF3333', force: 6 });
                    
                    // 产生剧烈扭矩 (距离越远扭矩越大)
                    const torqueLimit = Math.PI / 3; 
                    const torque = (localX / (this.platform.width / 2)) * torqueLimit; 
                    this.platform.angle += torque; // 直接修改角度
                    this.score = Math.max(0, this.score - 30);
                    this.addFloatingText(m.x, m.y, "CRASH!", "#FF3333", 20);
                    
                    this.meteors.splice(i, 1);
                    continue;
                }
            }
            
            // ==== Phase 6: 反弹的陨石击中黑洞 ====
            if (m.isDeflected) {
                let hitHole = false;
                for (let j = this.blackholes.length - 1; j >= 0; j--) {
                    const bh = this.blackholes[j];
                    if (this.dist(m.x, m.y, bh.x, bh.y) < bh.radius + m.radius) {
                        this.audio.playExplode();
                        this.shakeScreen(0.6, 20);
                        this.addFloatingText(bh.x, bh.y, "BLACKHOLE DESTROYED!", "#FFF", 24);
                        this.particles.emitExplode(bh.x, bh.y, 100, { color: '#A855F7', force: 15 });
                        this.score += 500;
                        this.blackholes.splice(j, 1);
                        hitHole = true;
                        break;
                    }
                }
                if (hitHole) {
                    this.meteors.splice(i, 1);
                    continue;
                }
            }

            if (m.y > this.height + 50) this.meteors.splice(i, 1);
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
                        this.meteors = []; // 清屏：消除所有陨石
                        this.blackholes = []; // 清屏：消除所有黑洞
                        this.platform.width = this.basePlatformWidth; // 恢复平台长度！
                        this.score += 100;
                        this.audio.playReveal();
                        this.shakeScreen(0.5, 5);
                        this.resonanceTimer = 0;
                        this.particles.emitExplode(this.orb.x, this.orb.y, 30, { color: '#FFF', force: 4 });
                        this.addFloatingText(this.orb.x, this.orb.y - 30, "RESONANCE & RESTORE!", "#FFF", 26);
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

        // ==== Phase 6: 绘制黑洞 ====
        for (const bh of this.blackholes) {
            ctx.save();
            ctx.translate(bh.x, bh.y);
            
            // 脉动核心
            const pulse = 1 + Math.sin(bh.age * 5) * 0.15;
            ctx.shadowBlur = 30;
            ctx.shadowColor = '#A855F7';
            ctx.fillStyle = '#0a0a0a';
            ctx.beginPath();
            ctx.arc(0, 0, bh.radius * pulse, 0, Math.PI * 2);
            ctx.fill();
            
            // 事件视界光环
            ctx.fillStyle = this.hexToRgba('#A855F7', 0.5);
            ctx.beginPath();
            ctx.arc(0, 0, bh.radius * 1.5 * pulse, 0, Math.PI * 2);
            ctx.fill();
            
            // 吸积盘
            ctx.strokeStyle = '#A855F7';
            ctx.lineWidth = 3;
            ctx.rotate(bh.age * 2);
            ctx.beginPath();
            ctx.ellipse(0, 0, bh.radius * 2.8, bh.radius * 0.6, 0, 0, Math.PI * 2);
            ctx.stroke();
            
            ctx.restore();
        }

        // ==== Phase 5 & 6: 绘制陨石 ====
        for (const m of this.meteors) {
            ctx.save();
            ctx.translate(m.x, m.y);
            
            const color = m.color || '#FF3333';
            
            // Motion blur trail
            ctx.strokeStyle = this.hexToRgba(color, 0.6);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-m.vx * 0.08, -m.vy * 0.08);
            ctx.lineWidth = m.radius * 1.5;
            ctx.lineCap = 'round';
            ctx.stroke();

            // Core
            ctx.shadowBlur = 15;
            ctx.shadowColor = color;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFF';
            ctx.beginPath();
            ctx.arc(0, 0, m.radius * 0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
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
