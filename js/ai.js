/**
 * AI 集成模块 - 《一念之间》
 * DeepSeek API 调用 + 离线兜底
 */

// 离线兜底映射表
const FALLBACK_MAP = {
    // 躲避类
    '恐惧': { template: 'dodge', color_primary: '#FF6B6B', color_secondary: '#C0392B', color_background: '#1A0A0A', entity_name: '你', threat_name: '恐惧的阴影', opening_text: '恐惧不是终点，是你尚未穿越的门。', ending_text: '在阴影中穿行，你发现恐惧不过是光的另一面。', difficulty: 3, speed: 1.2 },
    '危险': { template: 'dodge', color_primary: '#E74C3C', color_secondary: '#F39C12', color_background: '#1A0F05', entity_name: '幸存者', threat_name: '坠落的碎片', opening_text: '世界正在崩塌，而你选择奔跑。', ending_text: '活着本身，就是对危险最好的回答。', difficulty: 4, speed: 1.4 },
    '混乱': { template: 'dodge', color_primary: '#9B59B6', color_secondary: '#E74C3C', color_background: '#0D0A1A', entity_name: '秩序', threat_name: '混沌碎片', opening_text: '在混乱中寻找，那一丝清明。', ending_text: '你在风暴之眼中，看见了宁静。', difficulty: 4, speed: 1.3 },
    '逃跑': { template: 'dodge', color_primary: '#F1C40F', color_secondary: '#E67E22', color_background: '#0A0A15', entity_name: '逃亡者', threat_name: '追逐的影', opening_text: '有时候逃跑不是懦弱，是智慧。', ending_text: '你跑过了恐惧，却跑不出自己的心。', difficulty: 3, speed: 1.5 },

    // 守护类
    '爱': { template: 'protect', color_primary: '#FF6B9D', color_secondary: '#FFC3A0', color_background: '#1A0A10', entity_name: '真心', threat_name: '遗忘之风', opening_text: '爱是一团微弱的光，需要你用全部力量守护。', ending_text: '你守住了那团光。在无尽的黑暗中，它足以温暖一切。', difficulty: 3, speed: 1.0 },
    '家': { template: 'protect', color_primary: '#F39C12', color_secondary: '#E67E22', color_background: '#0F0A05', entity_name: '灯火', threat_name: '寒流', opening_text: '家是一盏不灭的灯，在风雪中摇曳。', ending_text: '风雪终会停，而灯火，因你而长明。', difficulty: 2, speed: 0.9 },
    '守护': { template: 'protect', color_primary: '#3498DB', color_secondary: '#2ECC71', color_background: '#050A15', entity_name: '誓言', threat_name: '岁月之箭', opening_text: '守护不是一瞬间的冲动，是每一刻的选择。', ending_text: '你选择了坚守。这本身就是最伟大的勇气。', difficulty: 3, speed: 1.1 },
    '母亲': { template: 'protect', color_primary: '#FFB6C1', color_secondary: '#FFF0F5', color_background: '#100508', entity_name: '温暖', threat_name: '时光碎片', opening_text: '她用一生守护你，现在轮到你了。', ending_text: '爱是最强的盾，而你，学会了她的方式。', difficulty: 2, speed: 0.8 },

    // 突破类
    '愤怒': { template: 'destroy', color_primary: '#FF4757', color_secondary: '#FF6348', color_background: '#1A0505', entity_name: '怒焰', threat_name: '压迫之墙', opening_text: '愤怒是一把双刃剑，握紧它，斩断枷锁。', ending_text: '墙碎了。你发现愤怒的尽头，是自由。', difficulty: 3, speed: 1.2 },
    '自由': { template: 'destroy', color_primary: '#00D2FF', color_secondary: '#3A7BD5', color_background: '#050A15', entity_name: '意志', threat_name: '无形的锁链', opening_text: '自由不是被给予的，是被争取的。', ending_text: '你打碎了最后一面墙，看见了无垠的天空。', difficulty: 4, speed: 1.3 },
    '力量': { template: 'destroy', color_primary: '#F9A825', color_secondary: '#FF6F00', color_background: '#0A0800', entity_name: '力量', threat_name: '沉重的壁障', opening_text: '力量不是破坏，是穿透一切的决心。', ending_text: '你的每一击都在对世界说：我在这里。', difficulty: 4, speed: 1.4 },
    '重生': { template: 'destroy', color_primary: '#00E676', color_secondary: '#76FF03', color_background: '#050A05', entity_name: '新芽', threat_name: '旧世界的残骸', opening_text: '要重生，先要勇敢地摧毁那个旧的自己。', ending_text: '废墟之上，新的世界正在生长。', difficulty: 3, speed: 1.1 },

    // 收集类
    '思念': { template: 'collect', color_primary: '#74B9FF', color_secondary: '#A29BFE', color_background: '#0A0A1A', entity_name: '记忆碎片', threat_name: '遗忘', opening_text: '那些散落的记忆，在风中渐渐消散。', ending_text: '你收集的每一片记忆，都在对抗遗忘的洪流。', difficulty: 3, speed: 1.0 },
    '记忆': { template: 'collect', color_primary: '#DDA0DD', color_secondary: '#BA55D3', color_background: '#0F0A15', entity_name: '时光碎片', threat_name: '流逝', opening_text: '记忆如星尘，你越想握紧，它越从指缝间溜走。', ending_text: '那些你收集到的光点，将成为永恒的星辰。', difficulty: 3, speed: 1.1 },
    '孤独': { template: 'collect', color_primary: '#636E72', color_secondary: '#B2BEC3', color_background: '#0A0A0F', entity_name: '微光', threat_name: '寂静', opening_text: '在无边的孤独中，每一点微光都是救赎。', ending_text: '你以为自己在孤独中，其实光一直在找你。', difficulty: 2, speed: 0.9 },
    '希望': { template: 'collect', color_primary: '#FFEAA7', color_secondary: '#FDCB6E', color_background: '#0A0A10', entity_name: '光之种子', threat_name: '黑暗', opening_text: '播种希望的人，终将在废墟中看到花开。', ending_text: '每一颗种子都是一个承诺：明天会更好。', difficulty: 2, speed: 1.0 },

    // 平衡类
    '平静': { template: 'balance', color_primary: '#00CEC9', color_secondary: '#55EFC4', color_background: '#050F0F', entity_name: '心', threat_name: '波澜', opening_text: '静水深流，在纷乱中守住内心的天平。', ending_text: '你在风暴中找到了眼，那里叫做平静。', difficulty: 2, speed: 0.8 },
    '生命': { template: 'balance', color_primary: '#00B894', color_secondary: '#E17055', color_background: '#050A08', entity_name: '生命', threat_name: '命运之力', opening_text: '生命是一场永恒的平衡术。', ending_text: '在倾斜与平衡之间，你感受到了呼吸的重量。', difficulty: 3, speed: 1.0 },
    '和谐': { template: 'balance', color_primary: '#81ECEC', color_secondary: '#74B9FF', color_background: '#050A10', entity_name: '天平', threat_name: '失序之风', opening_text: '和谐不是没有冲突，是在冲突中找到共鸣。', ending_text: '你让对立的力量跳了一支完美的双人舞。', difficulty: 3, speed: 0.9 },
    '呼吸': { template: 'balance', color_primary: '#A3CB38', color_secondary: '#C4E538', color_background: '#080A05', entity_name: '气息', threat_name: '紊乱', opening_text: '吸，呼。世界的节奏，始于你的一息。', ending_text: '你找到了自己的节奏。这是最古老的智慧。', difficulty: 2, speed: 0.7 },
};

// 默认兜底（当关键词完全匹配不到时）
const DEFAULT_CONFIG = {
    template: 'collect',
    color_primary: '#4ECDC4',
    color_secondary: '#A855F7',
    color_background: '#0A0A1A',
    entity_name: '念头的回响',
    threat_name: '虚无',
    opening_text: '你的念头在虚空中回荡，化作点点星光。',
    ending_text: '每一个念头都值得被看见。你的，也不例外。',
    difficulty: 3,
    speed: 1.0,
    physics: {
        gravity: 1.0,
        friction: 1.0,
        player_size_mod: 1.0
    },
    rules: {
        threat_behavior: 'random',
        spawn_rate: 1.0
    }
};

/**
 * 调用 DeepSeek API 解析念头
 */
export async function analyzeThought(thought) {
    const apiKey = localStorage.getItem('deepseek_api_key');

    if (!apiKey) {
        console.warn('没有 API Key，使用离线兜底');
        return getOfflineFallback(thought);
    }

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000); // 8秒超时

        const response = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
            },
            signal: controller.signal,
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [
                    {
                        role: 'system',
                        content: `你是一个游戏设计AI。玩家在一款名为《一念之间》的硬核弹幕动作游戏中输入了一个念头。
你必须根据这个念头，返回一个JSON对象来配置一场高刺激度、高反馈的游戏体验。

游戏有5个模板可选，对应不同机制（注意：当 difficulty >= 3 时会自动解锁极高危、极狂躁的进阶玩法！对于极端、负面、狂暴的念头，请毫不犹豫地将 difficulty 设为 4 或 5）：
- "dodge": 躲避类（擦弹、子弹时间。高难度解锁：瞬发定点激光、延迟爆炸感应雷）
- "protect": 守护类（极速鼠标甩拽弹反、扇形清屏。高难度解锁：致命圆环/波浪阵型、反击追踪飞弹）
- "destroy": 突破类（满蓄力卡肉贯穿冲刺。高难度解锁：链式爆破核心、高速巡逻致命电锯）
- "collect": 收集类（连击扩大黑洞磁吸。高难度解锁：无敌全屏磁吸金色狂热碎片、主动追杀的红色腐化碎片）
- "balance": 平衡类（禅定共鸣全屏波纹清屏。高难度解锁：脚下平台每秒崩解缩短、天降巨型陨石产生致命扭矩）

你的JSON必须严格包含以下字段：
{
  "template": "dodge|protect|destroy|collect|balance",
  "color_primary": "主色调(HEX)",
  "color_secondary": "辅助色(HEX)",
  "color_background": "深色背景色(HEX，必须很暗)",
  "entity_name": "玩家/主体的名称（2-4字）",
  "threat_name": "威胁/障碍的名称（2-4字）",
  "opening_text": "一句诗意的开场白（15-25字，是对这个念头的回应）",
  "ending_text": "一段哲学反思（20-40字，深刻而温暖）",
  "difficulty": 1到5的整数,
  "speed": 0.5到2.0的浮点数,
  "physics": {
    "gravity": 0.0到2.0的浮点数 (0为失重，1为正常，>1则重力极大或吸引强烈),
    "friction": 0.8到1.0的浮点数 (越接近1惯性越大手感越滑),
    "player_size_mod": 0.5到2.0的浮点数 (影响玩家体型)
  },
  "rules": {
    "threat_behavior": "random" 或 "track" (代表随机乱步或死死追踪),
    "spawn_rate": 0.5到2.0的浮点数 (影响敌人/元素的生成频率)
  }
}

要求：
1. 开场白和反思必须有诗意和深度，像一位哲学家对你轻轻耳语
2. 根据念头的情绪特点精细化调整物理参数（例如愤怒可以导致高重力+高速度生成；极度绝望可以设高difficulty以激活高危实体）
3. 严格返回完整的JSON，所有字段不可缺失，不要加markdown格式，纯文本JSON！`
                    },
                    {
                        role: 'user',
                        content: `玩家的念头是：「${thought}」`
                    }
                ],
                response_format: { type: 'json_object' },
                temperature: 0.8,
                max_tokens: 500,
            }),
        });

        clearTimeout(timeout);

        if (!response.ok) {
            throw new Error(`API请求失败: ${response.status}`);
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content;

        if (!content) {
            throw new Error('API返回内容为空');
        }

        const config = JSON.parse(content);

        // 校验必需字段
        const required = ['template', 'color_primary', 'color_secondary', 'color_background',
                         'entity_name', 'threat_name', 'opening_text', 'ending_text',
                         'difficulty', 'speed', 'physics', 'rules'];
        for (const key of required) {
            if (!(key in config)) {
                throw new Error(`缺少字段: ${key}`);
            }
        }

        // 校验 template 值
        const validTemplates = ['dodge', 'protect', 'destroy', 'collect', 'balance'];
        if (!validTemplates.includes(config.template)) {
            config.template = 'collect'; // 默认走收集
        }

        // 校验数值范围
        config.difficulty = Math.max(1, Math.min(5, Math.round(config.difficulty)));
        config.speed = Math.max(0.5, Math.min(2.0, config.speed));

        return config;

    } catch (error) {
        console.warn('AI API 调用失败，使用离线兜底:', error.message);
        return getOfflineFallback(thought);
    }
}

/**
 * 离线兜底：简单关键词匹配
 */
function getOfflineFallback(thought) {
    // 兜底补齐函数，确保 physics 和 rules 存在
    const fillDefaults = (conf) => {
        return {
            ...conf,
            physics: { ...DEFAULT_CONFIG.physics, ...(conf.physics || {}) },
            rules: { ...DEFAULT_CONFIG.rules, ...(conf.rules || {}) }
        };
    };

    // 先精确匹配
    if (FALLBACK_MAP[thought]) {
        return fillDefaults({ ...FALLBACK_MAP[thought] });
    }

    // 再模糊匹配（关键词包含）
    for (const [keyword, config] of Object.entries(FALLBACK_MAP)) {
        if (thought.includes(keyword) || keyword.includes(thought)) {
            return fillDefaults({ ...config });
        }
    }

    // 兜底：根据输入长度随机选一个模板
    const templates = ['dodge', 'protect', 'destroy', 'collect', 'balance'];
    const index = thought.length % templates.length;
    const fallback = { ...DEFAULT_CONFIG };
    fallback.template = templates[index];
    fallback.opening_text = `"${thought}"——这个念头在虚空中回荡。`;
    fallback.ending_text = `关于"${thought}"，你找到了属于自己的答案。`;
    return fallback;
}

/**
 * 检查是否已设置 API Key
 */
export function hasApiKey() {
    return !!localStorage.getItem('deepseek_api_key');
}

/**
 * 保存 API Key
 */
export function saveApiKey(key) {
    localStorage.setItem('deepseek_api_key', key);
}
