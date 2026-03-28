/**
 * 主控模块 - 《一念之间》
 * 状态机：INTRO → INPUT → LOADING → GAME_INTRO → GAME → ENDING
 */

import { ParticleSystem } from './particles.js';
import { AudioManager } from './audio.js';
import { analyzeThought, hasApiKey, saveApiKey } from './ai.js';
import { DodgeGame } from './games/dodge.js';
import { ProtectGame } from './games/protect.js';
import { DestroyGame } from './games/destroy.js';
import { CollectGame } from './games/collect.js';
import { BalanceGame } from './games/balance.js';

// ========== 状态枚举 ==========
const State = {
    INTRO: 'intro',
    INPUT: 'input',
    LOADING: 'loading',
    GAME_INTRO: 'game_intro',
    GAME: 'game',
    ENDING: 'ending',
};

// ========== 游戏模板映射 ==========
const GAME_TEMPLATES = {
    dodge: DodgeGame,
    protect: ProtectGame,
    destroy: DestroyGame,
    collect: CollectGame,
    balance: BalanceGame,
};

// ========== 主控类 ==========
class GameApp {
    constructor() {
        // Canvas
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.resizeCanvas();

        // 模块
        this.particles = new ParticleSystem(this.canvas);
        this.audio = new AudioManager();

        // 状态
        this.state = State.INTRO;
        this.currentGame = null;
        this.currentConfig = null;
        this.currentThought = '';

        // DOM 元素
        this.screens = {
            intro: document.getElementById('intro-screen'),
            input: document.getElementById('input-screen'),
            loading: document.getElementById('loading-screen'),
            game_intro: document.getElementById('game-intro-screen'),
            game: document.getElementById('game-hud'),
            ending: document.getElementById('ending-screen'),
        };

        this.thoughtInput = document.getElementById('thought-input');
        this.hudTimer = document.getElementById('hud-timer');
        this.hudScore = document.getElementById('hud-score');
        this.hudThought = document.getElementById('hud-thought');
        this.gameOpening = document.getElementById('game-opening');
        this.endingThought = document.getElementById('ending-thought');
        this.endingScore = document.getElementById('ending-score');
        this.endingReflection = document.getElementById('ending-reflection');
        this.restartBtn = document.getElementById('restart-btn');

        // API Key
        this.apiModal = document.getElementById('api-modal');
        this.apiKeyInput = document.getElementById('api-key-input');
        this.apiKeySaveBtn = document.getElementById('api-key-save');
        this.apiKeySkipBtn = document.getElementById('api-key-skip');
        this.settingsBtn = document.getElementById('settings-btn');

        // 背景颜色（会被AI配置覆盖）
        this.bgColor = '#050510';

        // 绑定事件
        this.bindEvents();

        // 初始化首屏状态（激活 pointer-events）
        this.switchState(State.INTRO);

        // 开始游戏循环
        this.lastTime = performance.now();
        this.loop();
    }

    // ========== Canvas 尺寸 ==========
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    // ========== 事件绑定 ==========
    bindEvents() {
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            if (this.particles) {
                this.particles.canvas = this.canvas;
                this.particles.ctx = this.canvas.getContext('2d');
            }
        });

        // 点击开始（INTRO 画面）
        this.screens.intro.addEventListener('click', () => {
            if (this.state === State.INTRO) {
                this.audio.init();
                this.audio.startAmbient();
                this.audio.playClick();
                this.enterInputOrAskKey();
            }
        });

        // 念头输入回车
        this.thoughtInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && this.state === State.INPUT) {
                const thought = this.thoughtInput.value.trim();
                if (thought.length > 0) {
                    // 再次检查 API Key
                    if (!hasApiKey()) {
                        this.showApiModal();
                        return;
                    }
                    this.audio.playClick();
                    this.currentThought = thought;
                    this.startAIAnalysis(thought);
                }
            }
        });

        // 重新开始按钮
        this.restartBtn.addEventListener('click', () => {
            this.audio.playClick();
            this.switchState(State.INPUT);
        });

        // API Key 保存
        this.apiKeySaveBtn.addEventListener('click', () => {
            const key = this.apiKeyInput.value.trim();
            if (key) {
                saveApiKey(key);
                // 清除之前的跳过标记
                sessionStorage.removeItem('skip_api_key');
                this.apiModal.classList.remove('active');
                this.audio.playClick();
                this.switchState(State.INPUT);
            }
        });

        // 跳过 API Key
        this.apiKeySkipBtn.addEventListener('click', () => {
            sessionStorage.setItem('skip_api_key', 'true');
            this.apiModal.classList.remove('active');
            this.audio.playClick();
            this.switchState(State.INPUT);
        });

        this.apiKeyInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.apiKeySaveBtn.click();
            }
        });

        // 点击设置按钮
        if (this.settingsBtn) {
            this.settingsBtn.addEventListener('click', () => {
                this.audio.playClick();
                this.showApiModal();
            });
        }

        // 鼠标事件
        this.canvas.addEventListener('mousemove', (e) => {
            if (this.currentGame && this.state === State.GAME) {
                this.currentGame.handleMouseMove(e.clientX, e.clientY);
            }
        });

        this.canvas.addEventListener('mousedown', (e) => {
            if (this.currentGame && this.state === State.GAME) {
                this.currentGame.handleMouseDown(e.clientX, e.clientY);
            }
        });

        this.canvas.addEventListener('mouseup', (e) => {
            if (this.currentGame && this.state === State.GAME) {
                this.currentGame.handleMouseUp(e.clientX, e.clientY);
            }
        });

        this.canvas.addEventListener('click', (e) => {
            if (this.currentGame && this.state === State.GAME) {
                this.currentGame.handleClick(e.clientX, e.clientY);
            }
        });

        // 触摸支持
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (this.currentGame && this.state === State.GAME) {
                const touch = e.touches[0];
                this.currentGame.handleMouseMove(touch.clientX, touch.clientY);
            }
        }, { passive: false });

        this.canvas.addEventListener('touchstart', (e) => {
            if (this.currentGame && this.state === State.GAME) {
                const touch = e.touches[0];
                this.currentGame.handleMouseDown(touch.clientX, touch.clientY);
                this.currentGame.handleMouseMove(touch.clientX, touch.clientY);
            }
        });

        this.canvas.addEventListener('touchend', (e) => {
            if (this.currentGame && this.state === State.GAME) {
                this.currentGame.handleMouseUp(0, 0);
            }
        });
    }

    // ========== 检查 Key 并决定进入输入还是弹窗 ==========
    enterInputOrAskKey() {
        if (!hasApiKey() && !sessionStorage.getItem('skip_api_key')) {
            this.showApiModal();
        } else {
            this.switchState(State.INPUT);
        }
    }

    // ========== API Key 弹窗 ==========
    showApiModal() {
        const savedKey = localStorage.getItem('deepseek_api_key');
        if (savedKey) {
            this.apiKeyInput.value = savedKey;
        }
        this.apiModal.classList.add('active');
        setTimeout(() => this.apiKeyInput.focus(), 100);
    }

    // ========== 状态切换 ==========
    switchState(newState) {
        // 隐藏所有画面
        Object.values(this.screens).forEach(s => s.classList.remove('active'));

        this.state = newState;

        switch (newState) {
            case State.INTRO:
                this.screens.intro.classList.add('active');
                this.particles.setMode('float');
                this.bgColor = '#050510';
                break;

            case State.INPUT:
                this.screens.input.classList.add('active');
                this.thoughtInput.value = '';
                this.particles.setMode('float');
                this.bgColor = '#050510';

                // 渐次显示文字
                const promptTexts = this.screens.input.querySelectorAll('.prompt-text');
                const inputContainer = this.screens.input.querySelector('.input-container');
                const hintText = this.screens.input.querySelector('.hint-text');
                const settingsBtn = this.screens.input.querySelector('.settings-icon');

                [...promptTexts, inputContainer, hintText, settingsBtn].forEach((el, i) => {
                    if (el) {
                        el.classList.remove('show');
                        setTimeout(() => {
                            el.classList.add('show');
                        }, 300 + i * 500);
                    }
                });

                setTimeout(() => this.thoughtInput.focus(), 2200);
                break;

            case State.LOADING:
                this.screens.loading.classList.add('active');
                this.particles.setMode('converge');
                break;

            case State.GAME_INTRO:
                this.screens.game_intro.classList.add('active');
                this.particles.setMode('float');
                break;

            case State.GAME:
                this.screens.game.classList.add('active');
                this.particles.setMode('float');
                this.particles.emitting = true;
                break;

            case State.ENDING:
                this.screens.ending.classList.add('active');
                this.particles.setMode('float');
                break;
        }
    }

    // ========== AI 分析流程 ==========
    async startAIAnalysis(thought) {
        this.switchState(State.LOADING);

        try {
            const config = await analyzeThought(thought);
            this.currentConfig = config;

            // 应用 AI 返回的配色
            this.particles.setColors(config.color_primary, config.color_secondary);
            this.bgColor = config.color_background || '#050510';

            // 切换到游戏开场白
            this.gameOpening.textContent = config.opening_text;
            this.switchState(State.GAME_INTRO);

            // 开场白展示2.5秒后进入游戏
            setTimeout(() => {
                this.startGame(config);
            }, 2500);

        } catch (error) {
            console.error('AI分析失败:', error);
            // 使用默认配置
            this.startGame({
                template: 'collect',
                color_primary: '#4ECDC4',
                color_secondary: '#A855F7',
                color_background: '#0A0A1A',
                entity_name: '念头',
                threat_name: '虚无',
                opening_text: '你的念头在虚空中回荡...',
                ending_text: '每一个念头都值得被看见。',
                difficulty: 3,
                speed: 1.0,
            });
        }
    }

    // ========== 启动游戏 ==========
    startGame(config) {
        this.switchState(State.GAME);

        // 更新 HUD
        this.hudThought.textContent = this.currentThought;

        // 创建游戏实例
        const GameClass = GAME_TEMPLATES[config.template] || CollectGame;
        this.currentGame = new GameClass(this.canvas, config, this.particles, this.audio);
        this.currentGame.start();
    }

    // ========== 游戏结束 ==========
    endGame() {
        const score = this.currentGame.getScore();
        this.currentGame.stop();

        this.audio.playReveal();

        // 填充结算画面
        this.endingThought.textContent = this.currentThought;
        this.endingReflection.textContent = this.currentConfig?.ending_text || '每一个念头都值得被看见。';

        // 分数动画
        this.switchState(State.ENDING);
        this.animateScore(score);
    }

    animateScore(targetScore) {
        let currentScore = 0;
        const duration = 1500;
        const startTime = performance.now();

        const animate = () => {
            const elapsed = performance.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // easeOutExpo
            const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
            currentScore = Math.round(targetScore * eased);
            this.endingScore.textContent = currentScore;

            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        animate();
    }

    // ========== 主循环 ==========
    loop() {
        const now = performance.now();
        const dt = Math.min((now - this.lastTime) / 1000, 0.05); // 限制最大dt
        this.lastTime = now;

        this.update(dt);
        this.render();

        requestAnimationFrame(() => this.loop());
    }

    update(dt) {
        // 粒子始终更新
        this.particles.update();

        // 游戏状态更新
        if (this.state === State.GAME && this.currentGame) {
            this.currentGame.update(dt);

            // 更新 HUD
            this.hudTimer.textContent = this.currentGame.getTimer();
            this.hudScore.textContent = this.currentGame.getScore();

            // 计时器变红警告
            if (this.currentGame.getTimer() <= 10) {
                this.hudTimer.classList.add('hud-timer-warning');
            } else {
                this.hudTimer.classList.remove('hud-timer-warning');
            }

            // 检查游戏结束
            if (this.currentGame.isFinished()) {
                this.endGame();
            }
        }
    }

    render() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        // 清屏（带微透明实现拖尾效果）
        ctx.fillStyle = this.bgColor;
        ctx.fillRect(0, 0, w, h);

        // 背景微弱渐变（中心亮边缘暗）
        const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
        bgGrad.addColorStop(0, 'rgba(255,255,255,0.02)');
        bgGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // 粒子
        this.particles.render();

        // 游戏渲染
        if (this.state === State.GAME && this.currentGame) {
            this.currentGame.render();

            // ==== Juice: 渲染受击闪烁 (由刺眼白闪改为柔和的红色受损警报) ====
            if (this.currentGame.hitFlashTimer > 0) {
                // 透明度最高控制在 0.2 以下，绝对避免“亮瞎眼”和“像bug一样的白屏”
                const alpha = this.currentGame.hitFlashTimer * 1.5; 
                ctx.fillStyle = `rgba(255, 50, 50, ${alpha})`;
                ctx.fillRect(0, 0, w, h);
            }

            // ==== Juice: 渲染浮动战斗文字 ====
            for (const ft of this.currentGame.floatingTexts || []) {
                ctx.save();
                ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
                ctx.fillStyle = ft.color;
                ctx.font = `bold ${ft.size}px "Noto Sans SC"`;
                ctx.textAlign = 'center';
                ctx.shadowBlur = 10;
                ctx.shadowColor = ft.color;
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.restore();
            }

            // ==== Juice: AI 参数 HUD ====
            this.renderAIHud(ctx, w, h);
        }
    }

    // ==== Juice: 极简科幻 AI 控制面板 ====
    renderAIHud(ctx, w, h) {
        if (!this.currentConfig) return;
        const p = this.currentConfig.physics || {};
        const r = this.currentConfig.rules || {};
        
        ctx.save();
        ctx.fillStyle = 'rgba(0, 255, 213, 0.7)'; // 赛博青
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        
        const lines = [
            `SYS.OVERRIDE :: ACTIVE`,
            `SYS.GRAVITY  :: ${(p.gravity || 1.0).toFixed(2)}G`,
            `SYS.FRICTION :: ${(p.friction || 1.0).toFixed(2)}`,
            `SYS.THREAT   :: ${(r.threat_behavior || 'NORMAL').toUpperCase()}`
        ];
        
        lines.forEach((line, i) => {
            ctx.fillText(line, w - 20, 30 + i * 16);
        });
        
        // 偶尔加点赛博乱码/噪点扫描线视觉以强调 AI 介入
        if (Math.random() < 0.08) {
            ctx.fillStyle = 'rgba(255, 0, 85, 0.6)';
            const rx = w - 120 + Math.random() * 100;
            const ry = 15 + Math.random() * 50;
            ctx.fillRect(rx, ry, Math.random() * 30, 1 + Math.random() * 2);
        }
        ctx.restore();
    }
}

// ========== 启动 ==========
window.addEventListener('DOMContentLoaded', () => {
    new GameApp();
});
