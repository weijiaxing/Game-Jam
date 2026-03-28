/**
 * 游戏模板基类 - 《一念之间》
 * 所有微游戏共享此基类
 */

export class BaseGame {
    constructor(canvas, config, particles, audio) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.config = config;
        this.particles = particles;
        this.audio = audio;

        this.width = canvas.width;
        this.height = canvas.height;

        this.score = 0;
        this.timer = 45; // 45秒一局
        this.running = false;
        this.finished = false;

        this.mouseX = this.width / 2;
        this.mouseY = this.height / 2;

        // 从配置中解析颜色
        this.primaryColor = config.color_primary || '#4ECDC4';
        this.secondaryColor = config.color_secondary || '#A855F7';
        this.bgColor = config.color_background || '#0A0A1A';

        this.difficulty = config.difficulty || 3;
        this.speed = config.speed || 1.0;

        // 深度物理和规则参数 (Phase 2)
        this.physics = Object.assign({
            gravity: 1.0,
            friction: 1.0,
            player_size_mod: 1.0
        }, config.physics || {});

        this.rules = Object.assign({
            threat_behavior: 'random',
            spawn_rate: 1.0
        }, config.rules || {});

        // ==== Juice: 屏幕震动 ====
        this.shakeTime = 0;
        this.shakeForce = 0;
    }

    start() {
        this.running = true;
        this.finished = false;
        this.init();
    }

    stop() {
        this.running = false;
    }

    init() {
        // 子类实现
    }

    update(dt) {
        if (!this.running || this.finished) return;

        this.timer -= dt;
        if (this.timer <= 0) {
            this.timer = 0;
            this.finished = true;
            this.running = false;
        }

        this.updateGame(dt);
    }

    updateGame(dt) {
        // 子类实现
    }

    render() {
        // 子类实现
    }

    handleMouseMove(x, y) {
        this.mouseX = x;
        this.mouseY = y;
    }

    handleClick(x, y) {
        // 子类实现
    }

    handleMouseDown(x, y) {
        // 子类实现
    }

    handleMouseUp(x, y) {
        // 子类实现
    }

    getScore() {
        return Math.round(this.score);
    }

    isFinished() {
        return this.finished;
    }

    getTimer() {
        return Math.max(0, Math.ceil(this.timer));
    }

    // 辅助方法：绘制发光圆
    drawGlowCircle(x, y, radius, color, glowSize = 20) {
        const ctx = this.ctx;
        ctx.save();
        ctx.shadowBlur = glowSize;
        ctx.shadowColor = color;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // 辅助方法：绘制发光线
    drawGlowLine(x1, y1, x2, y2, color, width = 2, glowSize = 10) {
        const ctx = this.ctx;
        ctx.save();
        ctx.shadowBlur = glowSize;
        ctx.shadowColor = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
    }

    // 辅助方法：距离计算
    dist(x1, y1, x2, y2) {
        return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    }

    // 辅助方法：hex颜色转rgba
    hexToRgba(hex, alpha = 1) {
        let r = 0, g = 0, b = 0;
        if (hex.length === 4) {
            r = parseInt(hex[1] + hex[1], 16);
            g = parseInt(hex[2] + hex[2], 16);
            b = parseInt(hex[3] + hex[3], 16);
        } else if (hex.length === 7) {
            r = parseInt(hex.substring(1, 3), 16);
            g = parseInt(hex.substring(3, 5), 16);
            b = parseInt(hex.substring(5, 7), 16);
        }
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    // ==== Juice: Screenshake helpers ====
    shakeScreen(duration, force) {
        this.shakeTime = duration;
        this.shakeForce = force;
    }

    applyShake() {
        if (this.shakeTime > 0) {
            const dx = (Math.random() - 0.5) * this.shakeForce;
            const dy = (Math.random() - 0.5) * this.shakeForce;
            this.ctx.translate(dx, dy);
            this.shakeTime -= 0.016; // 约定俗成按 60fps 衰减
            return { dx, dy };
        }
        return null;
    }

    restoreShake(shakeOffset) {
        if (shakeOffset) {
            this.ctx.translate(-shakeOffset.dx, -shakeOffset.dy);
        }
    }
}
