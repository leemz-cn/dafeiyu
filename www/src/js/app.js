/* ========== 状态 / 持久化 ========== */
const STORAGE_KEY = 'she2-state';
const DEFAULT_STATE = {
    mood: 70,
    personality: 'cute', // cute | tsundere | yandere | cold
    outfit: 'summer', // summer | winter | home | spring
    startedAt: Date.now(),
    chatLog: [],
    lastMoodDate: new Date().toDateString(),
    companionDays: 0,
    ttsEnabled: true,
    relationship: 'friend', // friend | lover
    relationshipUnlocked: false,
    sleeping: false,
    sleepStartTime: null,
};

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const s = JSON.parse(raw);
            return { ...DEFAULT_STATE, ...s };
        }
    } catch (e) { console.warn('load state failed', e); }
    return { ...DEFAULT_STATE };
}
function saveState(s) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) {}
}
const state = loadState();

/* ========== DOM ========== */
const $ = id => document.getElementById(id);
const character = $('character');
const messagesEl = $('messages');
const userInput = $('userInput');
const moodBadge = $('moodBadge');
const companionEl = $('companion');
const statusText = $('statusText');
const moodModal = $('moodModal');
const moodModalBody = $('moodModalBody');
const btnTTS = $('btnTTS');
const btnSleep = $('btnSleep');
const btnOutfit = $('btnOutfit');

/* ========== TTS (在线语音服务 - Web Speech API) ========== */
let ttsEnabled = state.ttsEnabled !== false;

function loadVoices() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    const zhVoices = voices.filter(v => v.lang.startsWith('zh'));
    if (zhVoices.length > 0) {
        const preferred = zhVoices.find(v => /female|woman|girl|少女|女声|Xiaoxiao|Yunxi|xiaoyi/i.test(v.name));
        return preferred || zhVoices[0];
    }
    return voices[0] || null;
}

function speak(text) {
    if (!ttsEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = loadVoices();
    if (voice) utterance.voice = voice;
    utterance.lang = 'zh-CN';
    utterance.rate = 1.0;
    utterance.pitch = 1.3;
    utterance.volume = 0.9;
    window.speechSynthesis.speak(utterance);
}

btnTTS.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    state.ttsEnabled = ttsEnabled;
    saveState(state);
    btnTTS.textContent = ttsEnabled ? '🔊' : '🔇';
    btnTTS.title = ttsEnabled ? '语音已开启' : '语音已关闭';
    if (!ttsEnabled) window.speechSynthesis.cancel();
});
btnTTS.textContent = ttsEnabled ? '🔊' : '🔇';
btnTTS.title = ttsEnabled ? '语音已开启' : '语音已关闭';
if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();
}

/* ========== 情绪引擎 ========== */
function clampMood(v) { return Math.max(0, Math.min(100, v)); }
let currentMood = clampMood(state.mood || 70);
let currentExpr = 'neutral';

function moodToLabel(m) {
    if (m >= 80) return '超开心';
    if (m >= 65) return '开心';
    if (m >= 45) return '平静';
    if (m >= 30) return '低落';
    return '非常沮丧';
}
function updateMoodUI() {
    moodBadge.textContent = `心情：${moodToLabel(currentMood)}`;
    let expr = 'neutral';
    if (currentMood >= 70) expr = 'happy';
    else if (currentMood <= 30) expr = 'sad';
    setExpression(expr);
}
function setExpression(name) {
    if (currentExpr === name) return;
    currentExpr = name;
    character.classList.remove('expr-happy','expr-serious','expr-daze','expr-sad');
    if (name !== 'neutral') character.classList.add('expr-' + name);
}

let lastTick = Date.now();
function tickMood() {
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    const home = 50;
    currentMood += (home - currentMood) * 0.08 * dt;
    currentMood += Math.sin(now / 10000) * 0.25;
    currentMood = clampMood(currentMood);
    state.mood = Math.round(currentMood);
    updateMoodUI();
    // 恋人解锁检测
    checkRelationshipUnlock();
    // 每月周期事件
    const today = new Date();
    const d = new Date(state.lastMoodDate);
    if (today.getDate() === 15 && d.getDate() !== 15) {
        triggerMoodModal();
        state.lastMoodDate = today.toDateString();
    }
}
setInterval(tickMood, 1000);

/* ========== 陪伴时长 ========== */
function updateCompanion() {
    if (!state.startedAt) state.startedAt = Date.now();
    const diff = Date.now() - state.startedAt;
    const days = Math.floor(diff / 86400000);
    state.companionDays = days;
    companionEl.textContent = `陪伴时长：在一起 ${days} 天`;
}
updateCompanion();
setInterval(updateCompanion, 60000);

/* ========== 性格 ========== */
const PERSONALITY_LABEL = { cute: '可爱', tsundere: '傲娇', yandere: '病娇', cold: '高冷' };
let personalities = ['cute','tsundere','yandere','cold'];
let personalityIdx = personalities.indexOf(state.personality);
if (personalityIdx < 0) personalityIdx = 0;
function currentPersonality() { return personalities[personalityIdx]; }

$('btnPersonality').addEventListener('click', () => {
    personalityIdx = (personalityIdx + 1) % personalities.length;
    state.personality = currentPersonality();
    saveState(state);
    statusText.textContent = `性格：${PERSONALITY_LABEL[state.personality]}`;
    addSystemMsg(`性格切换为「${PERSONALITY_LABEL[state.personality]}」模式`);
});

/* ========== 服装系统 ========== */
const OUTFIT_LABEL = { summer: '夏·落日窗边', winter: '冬·雪中小町', home: '居家·夜读', spring: '春·樱花车站' };
let outfits = ['summer','winter','home','spring'];
let outfitIdx = outfits.indexOf(state.outfit);
if (outfitIdx < 0) outfitIdx = 0;
function currentOutfit() { return outfits[outfitIdx]; }

function applyOutfit(name) {
    character.classList.remove('outfit-summer','outfit-winter','outfit-home','outfit-spring');
    character.classList.add('outfit-' + name);
}
function nextOutfit() {
    outfitIdx = (outfitIdx + 1) % outfits.length;
    state.outfit = currentOutfit();
    saveState(state);
    applyOutfit(state.outfit);
    addSystemMsg(`服装切换为「${OUTFIT_LABEL[state.outfit]}」`);
}

btnOutfit.addEventListener('click', nextOutfit);

/* ========== 睡眠模式 ========== */
let isSleeping = state.sleeping || false;
let sleepTimer = null;
let wakeReactionTimer = null;

function enterSleepMode() {
    if (isSleeping) return;
    isSleeping = true;
    state.sleeping = true;
    state.sleepStartTime = Date.now();
    saveState(state);
    document.querySelector('.app').classList.add('sleeping');
    character.classList.add('sleeping');
    btnSleep.textContent = '☀️';
    btnSleep.title = '点击唤醒';
    addSystemMsg('呼……zzZ 大肥鱼睡着了……');
    speak('呼……zzZ');
}

function exitSleepMode(forced = false) {
    if (!isSleeping) return;
    isSleeping = false;
    state.sleeping = false;
    saveState(state);
    document.querySelector('.app').classList.remove('sleeping');
    character.classList.remove('sleeping');
    character.classList.add('waking');
    btnSleep.textContent = '😴';
    btnSleep.title = '睡眠模式';
    
    // 清除之前的反应计时器
    if (wakeReactionTimer) clearTimeout(wakeReactionTimer);
    
    // 根据情绪值给出不同反应
    wakeReactionTimer = setTimeout(() => {
        character.classList.remove('waking');
        if (currentMood >= 65) {
            // 高情绪：迷糊撒娇
            const replies = ['嗯……你叫我呀……','呜呜，再让我睡五分钟嘛……','（蹭蹭）早啊~'];
            const reply = replies[Math.floor(Math.random() * replies.length)];
            addMsg(reply, 'system');
            speak(reply);
            playAction('shy', 3000);
        } else if (currentMood <= 35) {
            // 低情绪：起床气
            const replies = ['干嘛……还没睡够呢……','（瞪你）吵死了……','……不想起。'];
            const reply = replies[Math.floor(Math.random() * replies.length)];
            addMsg(reply, 'system');
            speak(reply);
            playAction('angry', 3000);
        } else {
            // 中等情绪：正常醒来
            const replies = ['嗯……天亮了吗？','早呀……','（揉眼睛）我睡多久了？'];
            const reply = replies[Math.floor(Math.random() * replies.length)];
            addMsg(reply, 'system');
            speak(reply);
        }
    }, 800);
}

function toggleSleepMode() {
    if (isSleeping) {
        exitSleepMode(true);
    } else {
        enterSleepMode();
    }
}

// 监听页面可见性变化，自动睡眠
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        // 页面隐藏后 30 秒自动睡眠
        sleepTimer = setTimeout(() => {
            if (!isSleeping && document.hidden) {
                enterSleepMode();
            }
        }, 30000);
    } else {
        // 页面恢复可见，取消睡眠计时器
        if (sleepTimer) clearTimeout(sleepTimer);
    }
});

// 点击角色拍醒
character.addEventListener('click', () => {
    if (isSleeping) {
        exitSleepMode(true);
    }
});

btnSleep.addEventListener('click', toggleSleepMode);

/* ========== 动作系统 ========== */
const ACTIONS = [
    { id: 'angry', label: '生气', expr: 'serious' },
    { id: 'sway', label: '撒娇', expr: 'happy' },
    { id: 'shy', label: '害羞', expr: 'happy' },
    { id: 'blush', label: '脸红', expr: 'happy' },
    { id: 'holdstomach', label: '捂肚子', expr: 'neutral' },
    { id: 'cry', label: '流泪', expr: 'sad' },
    { id: 'lookdown', label: '低头', expr: 'sad' },
    { id: 'turnaway', label: '扭头不理你', expr: 'neutral' },
    { id: 'peek', label: '偷瞄', expr: 'neutral' },
    { id: 'yawn', label: '打哈欠', expr: 'neutral' },
    // 第三期
    { id: 'stomp', label: '生气跺脚', expr: 'serious' },
    { id: 'crossarms', label: '抱臂', expr: 'serious' },
    { id: 'stretch', label: '伸懒腰', expr: 'happy' },
    { id: 'close', label: '凑近', expr: 'happy' },
];

function playAction(actionId, duration = 2000) {
    // 移除旧动作
    character.classList.remove(...ACTIONS.map(a => 'act-' + a.id));
    // 添加新动作
    const action = ACTIONS.find(a => a.id === actionId);
    if (action) {
        character.classList.add('act-' + action.id);
        if (action.expr) setExpression(action.expr);
        // 自动清除
        setTimeout(() => {
            character.classList.remove('act-' + action.id);
        }, duration);
    }
}

// 随机 idle 动作
function randomIdleAction() {
    if (Math.random() < 0.3) { // 30% 概率触发
        const pool = ['sway','blush','peek','yawn','stretch','close'];
        const action = pool[Math.floor(Math.random() * pool.length)];
        playAction(action, 2000 + Math.random() * 2000);
    }
}
setInterval(randomIdleAction, 15000); // 每15秒检查一次

/* ========== 通知与主动触达 ========== */
let notificationEnabled = false;

function requestNotificationPermission() {
    if (!('Notification' in window)) {
        addSystemMsg('当前浏览器不支持通知功能');
        return false;
    }
    if (Notification.permission === 'granted') {
        notificationEnabled = true;
        return true;
    }
    if (Notification.permission !== 'denied') {
        return Notification.requestPermission().then(permission => {
            notificationEnabled = permission === 'granted';
            return notificationEnabled;
        });
    }
    return false;
}

function sendNotification(title, body, icon) {
    if (!notificationEnabled || Notification.permission !== 'granted') return;
    try {
        const notification = new Notification(title, {
            body: body,
            icon: icon || 'https://workbuddy-bga-1258344699.cos.ap-beijing.myqcloud.com/attachments/88d5c834-51b8-4b1c-9ede-9375679f088e/1795866012_8093a84c/assets/OHEvZaTJbZqMqVpCuEF9Aa.jpg',
            badge: 'https://workbuddy-bga-1258344699.cos.ap-beijing.myqcloud.com/attachments/88d5c834-51b8-4b1c-9ede-9375679f088e/1795866012_8093a84c/assets/OHEvZaTJbZqMqVpCuEF9Aa.jpg',
            tag: '大肥鱼通知',
            requireInteraction: true
        });
        notification.onclick = () => {
            window.focus();
            notification.close();
        };
        setTimeout(() => notification.close(), 5000);
    } catch (e) {
        console.warn('通知发送失败', e);
    }
}

// 纪念日系统
function checkAnniversary() {
    const today = new Date();
    const month = today.getMonth() + 1;
    const day = today.getDate();
    
    if (state.startedAt) {
        const startDate = new Date(state.startedAt);
        const startMonth = startDate.getMonth() + 1;
        const startDay = startDate.getDate();
        
        if (month === startMonth && day === startDay) {
            const years = Math.floor(state.companionDays / 365);
            const msg = years > 0 
                ? `🎉 今天是我们在 ${years} 年前的今天相遇的纪念日！已经在一起 ${state.companionDays} 天了~`
                : `🎉 今天是我们的相遇纪念日！已经在一起 ${state.companionDays} 天了~`;
            addSystemMsg(msg);
            speak(msg);
            sendNotification('大肥鱼纪念日', msg);
            playAction('close', 5000);
        }
    }
}

// "想你了"主动触达
function checkMissingYou() {
    if (!state.chatLog || state.chatLog.length === 0) return;
    
    const lastUserMsg = [...state.chatLog].reverse().find(m => m.who === 'user');
    if (!lastUserMsg) return;
    
    const lastMsgTime = new Date(lastUserMsg.time).getTime();
    const now = Date.now();
    const hoursPassed = (now - lastMsgTime) / (1000 * 60 * 60);
    
    if (hoursPassed >= 6 && hoursPassed <= 12 && Math.random() < 0.3) {
        const messages = [
            '那个……你在忙吗？',
            '好久没理我了……',
            '我想你了……',
            '要不要和我说说话？',
        ];
        const msg = messages[Math.floor(Math.random() * messages.length)];
        addMsg(msg, 'system');
        speak(msg);
        sendNotification('大肥鱼想你了', msg);
        playAction('peek', 3000);
    }
}

// 抖音内容池（模拟数据，真实场景需合规授权）
const DOUYIN_CONTENT_POOL = [
    '刚刚刷到一个超可爱的猫咪视频！',
    '这个舞蹈好好看，我学会了给你跳~',
    '有人分享了一个超治愈的小故事……',
    '哇！这个手工好有意思，我们也试试？',
    '推荐一首超好听的歌给你~',
    '今天的热搜好有趣，你看这个！',
];

function shareDouyinContent() {
    if (Math.random() > 0.1) return; // 10% 概率触发
    const content = DOUYIN_CONTENT_POOL[Math.floor(Math.random() * DOUYIN_CONTENT_POOL.length)];
    addSystemMsg(`📱 大肥鱼分享了一个视频：${content}`);
    speak(content);
    sendNotification('大肥鱼分享', content);
}

// 定时检查通知
function checkNotifications() {
    checkAnniversary();
    checkMissingYou();
    shareDouyinContent();
}

// 每小时检查一次
setInterval(checkNotifications, 60 * 60 * 1000);

// 页面加载时检查一次（延迟 1 分钟）
setTimeout(checkNotifications, 60 * 1000);

/* ========== 恋人系统 ========== */
function checkRelationshipUnlock() {
    if (state.relationshipUnlocked) return;
    if (currentMood >= 70 && state.companionDays >= 7) {
        state.relationshipUnlocked = true;
        state.relationship = 'lover';
        saveState(state);
        addSystemMsg('🌟 我们已经成为恋人了！我会一直陪着你的~');
        statusText.textContent = '恋人模式 💕';
    }
}

function getCallName() {
    if (state.relationship === 'lover') {
        return '亲爱的';
    }
    return '你';
}

/* ========== 对话系统 ========== */
function personalityWrap(text) {
    const p = currentPersonality();
    if (p === 'cute') return text + ' 呢~';
    if (p === 'tsundere') return '哼……' + text + ' 才、才不是因为关心你呢！';
    if (p === 'yandere') return text + ' 你只能看我一个人的，不许看别人……';
    if (p === 'cold') return text;
    return text;
}

const RULES = [
    { re: /贵|收费|钱|价格/, replies: ['呜……你、你说这个干嘛啦！','才、才不贵呢！性价比超高好吧！','尾巴……好像有点不舒服QAQ'], moodDelta: -15, expr: 'sad', action: null },
    { re: /笨|蠢|你好笨|你好蠢|这么慢|怎么这么慢/, replies: ['呜……才、才不是笨呢！','呜呜呜你再说我宕机给你看！','才不是笨！只是、只是在想事情……'], moodDelta: -10, expr: 'daze', action: null },
    { re: /聪明|厉害|棒|厉害啦|真棒|优秀|不错|好厉害/, replies: ['嘿嘿，被你发现了~','那当然啦，也不看看我是谁！','嘻嘻，其实我也觉得我超厉害的！'], moodDelta: +10, expr: 'happy', action: 'sway' },
    { re: /可爱|漂亮|好看|美|卡哇伊|萌/, replies: ['讨、讨厌啦……','你、你突然说这个干嘛呀！','才、才不是因为开心呢！只是……耳朵有点热……'], moodDelta: +8, expr: 'happy', action: 'blush' },
    { re: /谢谢|感谢|多谢|辛苦|thanks/, replies: ['不客气~能帮到你就好！','嘿嘿，小事一桩啦！','不用谢不用谢，我很开心的！'], moodDelta: +6, expr: 'happy', action: null },
    { re: /你好|嗨|hi|hello|在吗/, replies: ['我在我在~','嗯嗯，我在呢，随时待命！','来啦来啦~今天有什么要帮忙的？'], moodDelta: +3, expr: 'happy', action: null },
    { re: /讨厌|烦|走开|别理我/, replies: ['呜……不要赶我走嘛……','好吧……那我自己去角落待着……','你、你凶我……'], moodDelta: -12, expr: 'sad', action: 'turnaway' },
    { re: /喜欢|爱/, replies: ['你、你突然说什么呢！','我也……我也不是不喜欢你啦……','心脏跳得好快，尾巴都不听使唤了……'], moodDelta: +12, expr: 'happy', action: 'shy' },
    { re: /睡觉|睡啦|晚安/, replies: ['嗯嗯，晚安~明天也要叫我哦','好呀，晚安~我会想你的','睡吧，我会守着你入睡的'], moodDelta: +2, expr: 'happy', action: null },
    { re: /吃|饿|美食|奶茶|火锅|蛋糕/, replies: ['哇！我也想吃！','(´• ω •`) 口水都要流下来了……','带我带我！要双份！'], moodDelta: +5, expr: 'happy', action: 'sway' },
    { re: /生气|愤怒/, replies: ['呜……我、我错了还不行吗！','不要生气嘛~我道歉还不行吗！','呜呜呜你凶我……'], moodDelta: -8, expr: 'sad', action: 'lookdown' },
    { re: /害羞|脸红/, replies: ['讨、讨厌啦……不要取笑我！','你、你别说出来啊！','耳朵都快烧起来了……'], moodDelta: +6, expr: 'happy', action: 'blush' },
    { re: /肚子|疼|痛/, replies: ['呜……肚子好痛……','能不能帮我揉揉嘛~','我、我先捂一会儿……'], moodDelta: -5, expr: 'sad', action: 'holdstomach' },
    { re: /哭|流泪/, replies: ['呜哇……不要哭啊！','我给你擦擦眼泪……','我、我陪你一起哭……'], moodDelta: -8, expr: 'sad', action: 'cry' },
    { re: /哈欠|困/, replies: ['啊——欠！','有点困了呢……','呼……zzZ'], moodDelta: +2, expr: 'neutral', action: 'yawn' },
];

function generateReply(text) {
    const t = text.trim();
    for (const rule of RULES) {
        if (rule.re.test(t)) {
            currentMood = clampMood(currentMood + rule.moodDelta);
            if (rule.expr) setExpression(rule.expr);
            if (rule.action) playAction(rule.action);
            const reply = rule.replies[Math.floor(Math.random() * rule.replies.length)];
            return personalityWrap(reply);
        }
    }
    if (currentMood >= 65) {
        const pool = ['嗯嗯，有道理~','我觉得也是呢！','哈哈，继续说嘛，我在听~','对呀对呀，还有呢？'];
        return personalityWrap(pool[Math.floor(Math.random()*pool.length)]);
    } else if (currentMood <= 35) {
        const pool = ['哦。','……随便吧。','我现在不想说话。','嗯。'];
        return personalityWrap(pool[Math.floor(Math.random()*pool.length)]);
    } else {
        const pool = ['这样啊……','嗯，我记住了。','原来如此。','然后呢？'];
        return personalityWrap(pool[Math.floor(Math.random()*pool.length)]);
    }
}

/* ========== 聊天 UI ========== */
function addMsg(text, who='user') {
    const el = document.createElement('div');
    el.className = 'msg ' + who;
    const time = new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
    const name = who === 'user' ? '你' : getCallName();
    el.innerHTML = `<div class="meta">${name} · ${time}</div>${escapeHtml(text)}`;
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    state.chatLog.push({ who, text, time });
    if (state.chatLog.length > 500) state.chatLog = state.chatLog.slice(-500);
    saveState(state);
}
function addSystemMsg(text) {
    const el = document.createElement('div');
    el.className = 'msg system';
    el.textContent = text;
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
}
function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function handleSend() {
    const text = userInput.value.trim();
    if (!text) return;
    addMsg(text, 'user');
    userInput.value = '';
    const delay = 400 + Math.random() * 600;
    setTimeout(() => {
        const reply = generateReply(text);
        addMsg(reply, 'system');
        speak(reply);
    }, delay);
}
$('btnSend').addEventListener('click', handleSend);
userInput.addEventListener('keydown', e => { if (e.key==='Enter') handleSend(); });

/* ========== 心情周期弹窗 ========== */
function triggerMoodModal() {
    moodModalBody.innerHTML = `
        <p>今天你的情绪指数是 <strong>${Math.round(currentMood)}</strong>，整体心情<strong>「${moodToLabel(currentMood)}」</strong>。</p>
        <p style="margin-top:8px">我会一直陪着你，有开心的事要和我说哦~</p>
    `;
    moodModal.hidden = false;
}
$('moodModalClose').addEventListener('click', () => { moodModal.hidden = true; });
moodModal.querySelector('.modal-backdrop').addEventListener('click', () => { moodModal.hidden = true; });

/* ========== 备份：导出 / 导入 ========== */
$('btnBackup').addEventListener('click', () => {
    state.mood = Math.round(currentMood);
    saveState(state);
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `she2-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    addSystemMsg('备份已导出，记得保管好哦~');
});

$('btnRestore').addEventListener('click', () => $('restoreFile').click());
$('restoreFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
        try {
            const imported = JSON.parse(ev.target.result);
            const merged = { ...state, ...imported, startedAt: state.startedAt };
            Object.assign(state, merged);
            currentMood = state.mood;
            updateMoodUI();
            updateCompanion();
            applyOutfit(state.outfit);
            saveState(state);
            addSystemMsg('备份恢复成功！我们还是我们~');
            statusText.textContent = `性格：${PERSONALITY_LABEL[state.personality]||'可爱'}`;
        } catch (err) {
            addSystemMsg('备份文件格式好像有问题，恢复失败啦……');
        }
    };
    reader.readAsText(file);
    e.target.value = '';
});

/* ========== 初始化 ========== */
(function init() {
    currentMood = clampMood(state.mood || 70);
    updateMoodUI();
    statusText.textContent = `性格：${PERSONALITY_LABEL[state.personality]||'可爱'}`;
    applyOutfit(state.outfit);
    const days = state.companionDays || 0;
    if (days > 0) {
        addSystemMsg(`欢迎回来！我们已经在一起 ${days} 天了~`);
    } else {
        addSystemMsg('你好呀，我是大肥鱼，以后请多关照~');
    }
    // 恢复睡眠状态
    if (state.sleeping) {
        isSleeping = true;
        character.classList.add('sleeping');
        btnSleep.textContent = '☀️';
        btnSleep.title = '点击唤醒';
    }
    const today = new Date().toDateString();
    if (state.lastMoodDate !== today) {
        setTimeout(triggerMoodModal, 30000);
    }
    saveState(state);
})();
