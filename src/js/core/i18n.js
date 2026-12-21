// 国际化（i18n）：中英文文案表、系统语言检测、界面语言切换与 DOM 自动翻译
// 语言偏好保存在 localStorage（'auto' | 'zh' | 'en'），默认 'auto' 跟随系统语言；
// 不支持的系统语言回退为英语。新增语言时在 STRINGS 中添加对应语言表即可。
export { initI18n, t, getLang, getLangPref, setLangPref, resolveLang, applyI18n, onLangChange };

const LANG_PREF_KEY = 'ashen_lang';
const listeners = [];
let langPref = 'auto';
let lang = 'zh';
let _inited = false;

const STRINGS = {
  zh: {
    'app.name': '灰烬镇',
    'app.title': '灰烬镇 · ASHEN TOWN — 第一人称射击',
    'app.subtitle': 'ASHEN TOWN · 废弃工业小镇生存射击',

    'loading.tip': '建议使用 Chrome / Edge 浏览器 · 支持 WebGL2',
    'loading.renderer': '正在初始化渲染器…',
    'loading.textures': '正在生成程序化 PBR 纹理…',
    'loading.decals': '正在生成贴花 / 招牌 / 材质…',
    'loading.sky': '正在生成天空与环境光照…',
    'loading.world': '正在搭建废弃工业小镇…',
    'loading.fx': '正在初始化粒子与贴花池…',
    'loading.lights': '正在点亮火焰与应急灯…',
    'loading.weapons': '正在装配武器与第一人称视图模型…',
    'loading.enemies': '正在部署敌人模型与寻路网格…',
    'loading.post': '正在构建后期处理链…',
    'loading.shaders': '正在预编译着色器…',
    'loading.ui': '正在准备界面与音频…',
    'loading.ready': '准备就绪',
    'loading.failed': '初始化失败：',

    'diag.file': '不能直接双击打开 file:// 页面。请在项目根目录运行：python -m http.server 8080 --directory src，然后访问 http://localhost:8080/',
    'diag.script': '模块加载失败：请确认通过 HTTP 服务器访问，且浏览器能联网加载 cdn.jsdelivr.net 上的 Three.js（按 F12 查看控制台错误）。',
    'diag.timeout': '加载超时：请确认通过 HTTP 服务器访问（不能直接双击 file://），且浏览器能联网加载 cdn.jsdelivr.net 上的 Three.js（按 F12 查看控制台错误）。',

    'menu.controls': '操作说明',
    'key.move': '移动',
    'key.mouse': '鼠标',
    'key.mouseDesc': '视角 / 左键射击 · 右键瞄准',
    'key.sprint': '奔跑',
    'key.space': '空格',
    'key.jump': '跳跃',
    'key.reload': '换弹',
    'key.weapon': '1 - 4 / 滚轮',
    'key.switchWeapon': '切换武器',
    'key.grenade': '投掷手雷',
    'key.fullscreen': '全屏 / 退出全屏',
    'key.pause': '暂停游戏',
    'key.leftStick': '左摇杆',
    'key.moveTouch': '移动（推到底自动奔跑）',
    'key.dragLook': '右屏拖动',
    'key.look': '转动视角',
    'key.fire': '开火',
    'key.fireDesc': '按住连续射击（半自动武器点按）',
    'key.aim': '瞄准',
    'key.aimDesc': '点按切换开镜',
    'key.jumpReload': '跳跃 / 换弹',
    'key.rightButtons': '屏幕右侧圆形按钮',
    'key.grenadeSwitch': '手雷 / 切枪',
    'key.pauseTouch': '暂停',
    'key.topCenter': '屏幕顶部中间按钮',
    'key.padMove': '左摇杆',
    'key.padMoveDesc': '移动（推到底自动奔跑）',
    'key.padLook': '右摇杆',
    'key.padLookDesc': '转动视角',
    'key.padTriggers': 'RT / LT',
    'key.padTriggersDesc': '射击 / 瞄准',
    'key.padFace': 'A / B',
    'key.padFaceDesc': '跳跃 / 手雷（阵亡时 A 重生）',
    'key.padFace2': 'X / Y',
    'key.padFace2Desc': '换弹 / 切换武器',
    'key.padBumper': 'LB / RB',
    'key.padBumperDesc': '上一把 / 下一把武器',
    'key.padStart': 'Start',
    'key.padStartDesc': '开始 / 暂停 / 继续',

    'menu.settings': '游戏设置',
    'settings.quality': '画质档位',
    'settings.qHigh': '高',
    'settings.qMedium': '中',
    'settings.qLow': '低',
    'settings.sensMouse': '鼠标灵敏度',
    'settings.sensTouch': '视角灵敏度',
    'settings.touch': '触屏操作',
    'settings.touchAuto': '自动',
    'settings.touchOn': '开启',
    'settings.touchOff': '关闭',
    'settings.lang': '语言',
    'settings.langAuto': '自动',
    'settings.langZh': '中文',
    'settings.langEn': 'English',
    'settings.qualityDesc': '画质档位可随时切换：<br><span style="color:#d8d3ca;">高</span>：全分辨率 · GTAO · 4x MSAA · 2048 阴影<br><span style="color:#d8d3ca;">中</span>：0.85 倍率 · GTAO · 2x MSAA · 1024 阴影<br><span style="color:#d8d3ca;">低</span>：0.65 倍率 · 关闭 AO · 关闭 MSAA · 512 阴影',

    'btn.start': '开始游戏',
    'btn.install': '安装应用',
    'btn.fullscreen': '进入全屏',
    'btn.exitFullscreen': '退出全屏',
    'btn.resume': '继续游戏',
    'btn.restart': '重新开始',
    'btn.respawn': '立即重生',
    'menu.tip': '提示：红色油桶可被引爆并引发连环爆炸；连续击杀可触发补给与炮火覆盖。',
    'menu.touchTip': '触屏提示：横屏游玩体验更佳；左摇杆移动，拖动右屏转动视角，右侧按钮开火 / 瞄准 / 跳跃 / 换弹 / 手雷 / 切枪。',
    'menu.padTip': '手柄提示：连接后自动识别；左摇杆移动，右摇杆视角，RT 射击，LT 瞄准，A 跳跃，B 手雷，X 换弹，Y 切枪，Start 暂停。',

    'pause.title': '已暂停',
    'pause.sub': 'PAUSED',
    'pause.foot': '按 Esc 也可继续游戏；若鼠标未被锁定，请点击“继续游戏”。',

    'death.title': '你已阵亡',
    'death.sub': 'Y O U \u00a0 D I E D',
    'death.kills': '击杀数',
    'death.score': '得分',
    'death.wave': '抵达波次',
    'death.respawnTimer': '{s} 秒后自动重生',

    'hud.objective': '目标：肃清全部敌人',
    'hud.enemiesAlive': '存活敌人：0',
    'hud.score': '得分',
    'hud.kills': '击杀',
    'hud.wave': '波次',
    'hud.waveBanner': '第 1 波',
    'hud.waveSub': '敌人正在接近…',
    'hud.reloadHint': '按 R 换弹',
    'hud.grenadeWarn': '⚠ 手雷！',
    'hud.invulnTag': '重新部署 · 短暂无敌',
    'hud.health': '生命值',
    'hud.grenades': '手雷 × 3',

    'touch.pause': '暂停',
    'touch.fire': '开火',
    'touch.aim': '瞄准',
    'touch.jump': '跳跃',
    'touch.reload': '换弹',
    'touch.grenade': '手雷',
    'touch.switch': '切枪',

    'rotate.title': '请横屏游玩',
    'rotate.sub': '旋转设备以获得更好的视野与操作体验',

    'weapon.ar.name': '突击步枪',
    'weapon.ar.type': '全自动 · 5.56',
    'weapon.smg.name': '冲锋枪',
    'weapon.smg.type': '全自动 · 9mm',
    'weapon.shotgun.name': '泵动霰弹枪',
    'weapon.shotgun.type': '泵动 · 12 号霰弹',
    'weapon.dmr.name': '精确射手步枪',
    'weapon.dmr.type': '半自动 · 7.62',

    'enemy.rifleman.name': '步枪兵',
    'enemy.rusher.name': '突击手',
    'enemy.heavy.name': '重装兵',

    'score.kill': '击杀 {name}',
    'score.headshotKill': '爆头击杀 {name}',
    'score.explosiveKill': '{head}爆炸击杀 {name}',
    'score.headshotPrefix': '爆头',
    'score.multi2': '双杀',
    'score.multi3': '三杀',
    'score.multi4': '四杀',
    'score.multiRampage': '狂暴连杀',
    'score.points': '+{pts} 分',
    'score.streak3.title': '三连杀',
    'score.streak3.sub': '备弹已补满 · +100',
    'score.streak5.title': '五连杀',
    'score.streak5.sub': '生命回满 · 手雷 +2 · +200',
    'score.streak7.title': '七连杀',
    'score.streak7.sub': '炮击支援已呼叫 · +300',
    'score.streak10.title': '十连杀',
    'score.streak10.sub': '全部武器弹药补满 · +500',

    'wave.banner': '第 {n} 波',
    'wave.sub1': '敌人数量 {n} · 守住阵地',
    'wave.sub3': '重装兵出现 · 瞄准头部',
    'wave.subN': '敌人数量 {n} · 强度提升',
    'wave.clearedTitle': '第 {n} 波已肃清',
    'wave.clearedSub': '补给已投放 · 奖励 +{bonus}',
    'wave.clearedStreakTitle': '波次肃清',
    'wave.clearedStreakSub': '生命 +45 · 手雷 +2 · 备弹补给',

    'hud.grenadeCount': '手雷 × {n}',
    'hud.enemiesCount': '存活敌人：{alive} / {total}',
    'hud.enemiesReinforce': '（增援 {n}）',
    'hud.areaClear': '区域已肃清 · 下一波即将到来…',
    'hud.getReady': '准备迎战…',
    'hud.streak': '连杀 ×{n}',
    'hud.toAmmo': ' · 距备弹补给 {n}',
    'hud.toHeal': ' · 距回满生命 {n}',
    'hud.toArtillery': ' · 距炮击支援 {n}',
    'hud.toFullAmmo': ' · 距全弹补给 {n}',
    'hud.reloadKey': '按 R 换弹',
    'hud.reloadTouch': '点击「换弹」按钮',
    'hud.reloadingShell': '装填霰弹中…（开火可打断）',
    'hud.reloading': '换弹中…',
    'hud.noAmmo': '弹药耗尽 · 切换武器',
    'hud.grenadeIncoming': '⚠ 手雷来袭！ {d}m · {t}s',
    'hud.invuln': '重新部署 · 短暂无敌 {t}s',
    'hud.respawnIn': '{t} 秒后自动重生',
  },

  en: {
    'app.name': 'ASHEN TOWN',
    'app.title': 'ASHEN TOWN — First-Person Shooter',
    'app.subtitle': 'ASHEN TOWN · Abandoned Industrial Town Survival Shooter',

    'loading.tip': 'Recommended: Chrome / Edge · Requires WebGL2',
    'loading.renderer': 'Initializing renderer…',
    'loading.textures': 'Generating procedural PBR textures…',
    'loading.decals': 'Generating decals / signs / materials…',
    'loading.sky': 'Building sky and ambient lighting…',
    'loading.world': 'Constructing the abandoned industrial town…',
    'loading.fx': 'Initializing particle and decal pools…',
    'loading.lights': 'Lighting fires and emergency lamps…',
    'loading.weapons': 'Assembling weapons and first-person viewmodels…',
    'loading.enemies': 'Deploying enemy models and nav grid…',
    'loading.post': 'Building post-processing chain…',
    'loading.shaders': 'Precompiling shaders…',
    'loading.ui': 'Preparing UI and audio…',
    'loading.ready': 'Ready',
    'loading.failed': 'Initialization failed: ',

    'diag.file': 'Cannot open via file:// directly. Run in the project root: python -m http.server 8080 --directory src, then visit http://localhost:8080/',
    'diag.script': 'Module failed to load: make sure you are serving over HTTP and the browser can reach cdn.jsdelivr.net for Three.js (press F12 to check console errors).',
    'diag.timeout': 'Loading timed out: make sure you are serving over HTTP (not file://) and the browser can reach cdn.jsdelivr.net for Three.js (press F12 to check console errors).',

    'menu.controls': 'Controls',
    'key.move': 'Move',
    'key.mouse': 'Mouse',
    'key.mouseDesc': 'Look / LMB fire · RMB aim',
    'key.sprint': 'Sprint',
    'key.space': 'Space',
    'key.jump': 'Jump',
    'key.reload': 'Reload',
    'key.weapon': '1 - 4 / Wheel',
    'key.switchWeapon': 'Switch weapon',
    'key.grenade': 'Throw grenade',
    'key.fullscreen': 'Fullscreen / Exit fullscreen',
    'key.pause': 'Pause game',
    'key.leftStick': 'Left stick',
    'key.moveTouch': 'Move (push to sprint)',
    'key.dragLook': 'Drag right side',
    'key.look': 'Look around',
    'key.fire': 'Fire',
    'key.fireDesc': 'Hold to fire (tap for semi-auto)',
    'key.aim': 'Aim',
    'key.aimDesc': 'Tap to toggle scope/aim',
    'key.jumpReload': 'Jump / Reload',
    'key.rightButtons': 'Round buttons on the right',
    'key.grenadeSwitch': 'Grenade / Switch',
    'key.pauseTouch': 'Pause',
    'key.topCenter': 'Top-center button',
    'key.padMove': 'Left stick',
    'key.padMoveDesc': 'Move (push to sprint)',
    'key.padLook': 'Right stick',
    'key.padLookDesc': 'Look around',
    'key.padTriggers': 'RT / LT',
    'key.padTriggersDesc': 'Fire / Aim',
    'key.padFace': 'A / B',
    'key.padFaceDesc': 'Jump / Grenade (A respawns when dead)',
    'key.padFace2': 'X / Y',
    'key.padFace2Desc': 'Reload / Switch weapon',
    'key.padBumper': 'LB / RB',
    'key.padBumperDesc': 'Previous / Next weapon',
    'key.padStart': 'Start',
    'key.padStartDesc': 'Start / Pause / Resume',

    'menu.settings': 'Settings',
    'settings.quality': 'Quality',
    'settings.qHigh': 'High',
    'settings.qMedium': 'Medium',
    'settings.qLow': 'Low',
    'settings.sensMouse': 'Mouse sensitivity',
    'settings.sensTouch': 'Look sensitivity',
    'settings.touch': 'Touch controls',
    'settings.touchAuto': 'Auto',
    'settings.touchOn': 'On',
    'settings.touchOff': 'Off',
    'settings.lang': 'Language',
    'settings.langAuto': 'Auto',
    'settings.langZh': '中文',
    'settings.langEn': 'English',
    'settings.qualityDesc': 'Quality can be changed at any time:<br><span style="color:#d8d3ca;">High</span>: Full resolution · GTAO · 4x MSAA · 2048 shadows<br><span style="color:#d8d3ca;">Medium</span>: 0.85x scale · GTAO · 2x MSAA · 1024 shadows<br><span style="color:#d8d3ca;">Low</span>: 0.65x scale · AO off · MSAA off · 512 shadows',

    'btn.start': 'Start Game',
    'btn.install': 'Install App',
    'btn.fullscreen': 'Enter Fullscreen',
    'btn.exitFullscreen': 'Exit Fullscreen',
    'btn.resume': 'Resume',
    'btn.restart': 'Restart',
    'btn.respawn': 'Respawn Now',
    'menu.tip': 'Tip: Red barrels explode and chain-react; kill streaks trigger supplies and artillery support.',
    'menu.touchTip': 'Touch tip: Landscape is recommended; left stick to move, drag the right side to look, right buttons for fire / aim / jump / reload / grenade / switch.',
    'menu.padTip': 'Gamepad tip: auto-detected; left stick move, right stick look, RT fire, LT aim, A jump, B grenade, X reload, Y switch, Start pause.',

    'pause.title': 'PAUSED',
    'pause.sub': 'GAME PAUSED',
    'pause.foot': 'Press Esc to resume; if the mouse is not locked, click "Resume".',

    'death.title': 'YOU DIED',
    'death.sub': 'Y O U \u00a0 D I E D',
    'death.kills': 'Kills',
    'death.score': 'Score',
    'death.wave': 'Wave Reached',
    'death.respawnTimer': 'Respawning in {s}s',

    'hud.objective': 'Objective: Eliminate all enemies',
    'hud.enemiesAlive': 'Enemies alive: 0',
    'hud.score': 'Score',
    'hud.kills': 'Kills',
    'hud.wave': 'Wave',
    'hud.waveBanner': 'Wave 1',
    'hud.waveSub': 'Enemies approaching…',
    'hud.reloadHint': 'Press R to reload',
    'hud.grenadeWarn': '⚠ Grenade!',
    'hud.invulnTag': 'Redeploying · Brief invulnerability',
    'hud.health': 'Health',
    'hud.grenades': 'Grenades × 3',

    'touch.pause': 'Pause',
    'touch.fire': 'Fire',
    'touch.aim': 'Aim',
    'touch.jump': 'Jump',
    'touch.reload': 'Reload',
    'touch.grenade': 'Grenade',
    'touch.switch': 'Switch',

    'rotate.title': 'Rotate to Landscape',
    'rotate.sub': 'Rotate your device for a better view and controls',

    'weapon.ar.name': 'Assault Rifle',
    'weapon.ar.type': 'Full-Auto · 5.56',
    'weapon.smg.name': 'SMG',
    'weapon.smg.type': 'Full-Auto · 9mm',
    'weapon.shotgun.name': 'Pump Shotgun',
    'weapon.shotgun.type': 'Pump · 12 Gauge',
    'weapon.dmr.name': 'Marksman Rifle',
    'weapon.dmr.type': 'Semi-Auto · 7.62',

    'enemy.rifleman.name': 'Rifleman',
    'enemy.rusher.name': 'Rusher',
    'enemy.heavy.name': 'Heavy',

    'score.kill': 'Kill {name}',
    'score.headshotKill': 'Headshot Kill {name}',
    'score.explosiveKill': '{head}Explosive Kill {name}',
    'score.headshotPrefix': 'Headshot ',
    'score.multi2': 'Double Kill',
    'score.multi3': 'Triple Kill',
    'score.multi4': 'Quad Kill',
    'score.multiRampage': 'Rampage',
    'score.points': '+{pts} pts',
    'score.streak3.title': '3 Kill Streak',
    'score.streak3.sub': 'Reserve ammo refilled · +100',
    'score.streak5.title': '5 Kill Streak',
    'score.streak5.sub': 'Health restored · +2 grenades · +200',
    'score.streak7.title': '7 Kill Streak',
    'score.streak7.sub': 'Artillery support called · +300',
    'score.streak10.title': '10 Kill Streak',
    'score.streak10.sub': 'All ammo refilled · +500',

    'wave.banner': 'Wave {n}',
    'wave.sub1': 'Enemies: {n} · Hold your ground',
    'wave.sub3': 'Heavies incoming · Aim for the head',
    'wave.subN': 'Enemies: {n} · Intensity rising',
    'wave.clearedTitle': 'Wave {n} Cleared',
    'wave.clearedSub': 'Supplies delivered · Bonus +{bonus}',
    'wave.clearedStreakTitle': 'Wave Cleared',
    'wave.clearedStreakSub': '+45 health · +2 grenades · ammo resupply',

    'hud.grenadeCount': 'Grenades × {n}',
    'hud.enemiesCount': 'Enemies alive: {alive} / {total}',
    'hud.enemiesReinforce': ' (reinforcements {n})',
    'hud.areaClear': 'Area clear · Next wave incoming…',
    'hud.getReady': 'Get ready…',
    'hud.streak': 'Streak ×{n}',
    'hud.toAmmo': ' · {n} to ammo resupply',
    'hud.toHeal': ' · {n} to full heal',
    'hud.toArtillery': ' · {n} to artillery',
    'hud.toFullAmmo': ' · {n} to full resupply',
    'hud.reloadKey': 'Press R to reload',
    'hud.reloadTouch': 'Tap Reload',
    'hud.reloadingShell': 'Loading shells… (fire to interrupt)',
    'hud.reloading': 'Reloading…',
    'hud.noAmmo': 'Out of ammo · Switch weapon',
    'hud.grenadeIncoming': '⚠ Incoming grenade! {d}m · {t}s',
    'hud.invuln': 'Redeploying · Invulnerable {t}s',
    'hud.respawnIn': 'Respawning in {t}s',
  },
};

/* ---------------- 语言检测与偏好 ---------------- */
function detectSystemLang() {
  const list = (navigator.languages && navigator.languages.length)
    ? navigator.languages
    : [navigator.language || 'zh-CN'];
  for (const l of list) {
    const s = String(l).toLowerCase();
    if (s.indexOf('zh') === 0) return 'zh';
    if (s.indexOf('en') === 0) return 'en';
  }
  return 'en'; // 其他未支持的系统语言默认使用英语
}

function resolveLang(pref = langPref) {
  if (pref === 'zh' || pref === 'en') return pref;
  return detectSystemLang();
}

function loadLangPref() {
  try {
    const p = localStorage.getItem(LANG_PREF_KEY);
    if (p === 'auto' || p === 'zh' || p === 'en') return p;
  } catch (err) { /* 忽略存储不可用 */ }
  return 'auto';
}

function saveLangPref(pref) {
  try { localStorage.setItem(LANG_PREF_KEY, pref); } catch (err) { /* 忽略存储不可用 */ }
}

/* ---------------- 文案查询 ---------------- */
// t('key', { name: 'x' })：支持 {name} 占位符替换；缺失时回退中文，再回退 key 本身
function t(key, params) {
  const dict = STRINGS[lang] || STRINGS.zh;
  let s = dict[key];
  if (s === undefined) s = STRINGS.zh[key];
  if (s === undefined) return key;
  if (params) {
    s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? params[k] : m));
  }
  return s;
}

function getLang() { return lang; }
function getLangPref() { return langPref; }
function onLangChange(fn) { if (typeof fn === 'function') listeners.push(fn); }

/* ---------------- DOM 应用与切换 ---------------- */
function applyI18n() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('app.title');
  const meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (meta) meta.setAttribute('content', t('app.name'));
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll('[data-role="lang"] .qbtn').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === langPref);
  });
  for (const fn of listeners) {
    try { fn(lang); } catch (err) { console.warn('[i18n] listener error', err); }
  }
}

function setLangPref(pref) {
  if (pref !== 'auto' && pref !== 'zh' && pref !== 'en') return;
  langPref = pref;
  saveLangPref(pref);
  lang = resolveLang();
  applyI18n();
}

function initI18n() {
  if (_inited) return;
  _inited = true;
  langPref = loadLangPref();
  lang = resolveLang();
  document.querySelectorAll('[data-role="lang"] .qbtn').forEach((b) => {
    b.addEventListener('click', () => setLangPref(b.dataset.lang));
  });
  // 偏好为“自动”时，系统语言变化后实时切换
  window.addEventListener('languagechange', () => {
    if (langPref !== 'auto') return;
    const next = resolveLang();
    if (next !== lang) { lang = next; applyI18n(); }
  });
  applyI18n();
}
