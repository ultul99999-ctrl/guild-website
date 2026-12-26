// 沒有坎可以過 血盟帳務網站（原創設計，無外部套件，Node.js 內建功能）
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const CUR = ['天幣', '元寶'];
const FEATURES = ['transfer', 'withdraw', 'deposit', 'market', 'trend', 'attendance', 'pricing', 'drops', 'fund', 'bosses', 'openOrder'];
// 幹部可以做的事情：最高管理員在「功能權限」開關，預設全部開放
const CADRE_PERMS = ['createAuction', 'settleAuction', 'deleteAuction', 'manageItems', 'manageBosses', 'manageDrops', 'reviewWithdraw', 'reviewDeposit', 'reviewPeople', 'pricingCadre', 'workManage'];
// 誰看得到：最高管理員在「功能權限」設定每一項給誰看（admin=只有最高管理員、cadre=幹部也可以、member=全部成員也可以），預設只有最高管理員
const VISIBILITY_KEYS = ['review', 'permissions', 'fund', 'guildSettings', 'members', 'memberAccounts', 'operationLog', 'featurePerms', 'attendanceRecords'];
const id = () => crypto.randomUUID();
// 有人註冊／建立血盟時寄信通知總管理（Resend；金鑰只認環境變數，不寫進程式碼）
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const RESEND_API_URL = process.env.RESEND_API_URL || 'https://api.resend.com/emails';
const NOTIFY_TO_EMAIL = process.env.NOTIFY_TO_EMAIL || '';
const notifyEnabled = () => !!(RESEND_API_KEY && NOTIFY_TO_EMAIL);
async function sendNotifyEmail(subject, message) {
  if (!notifyEnabled()) return { ok: false, error: '尚未設定通知信箱金鑰' };
  try {
    const r = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + RESEND_API_KEY },
      body: JSON.stringify({ from: '火焰分寶 <onboarding@resend.dev>', to: [NOTIFY_TO_EMAIL], subject, text: message }),
      signal: AbortSignal.timeout(8000)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('註冊通知信寄送失敗：', r.status, String(d.message || JSON.stringify(d)).slice(0, 200)); return { ok: false, error: '通知信寄送失敗，請檢查通知信箱金鑰是否正確' }; }
    console.log('註冊通知信已寄出');
    return { ok: true };
  } catch (e) { console.error('註冊通知信寄送失敗：', e.message); return { ok: false, error: '通知信寄送失敗，請稍後再試' }; }
}
function notifyRegistration(subject, lines) {
  if (!notifyEnabled()) { console.log('提醒：未設定註冊通知信箱金鑰，有人註冊不會寄信通知'); return; }
  const when = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
  const totalUsers = root.guilds.reduce((n, g) => n + g.users.length, 0);
  const text = lines.join('\n') + '\n時間：' + when + '\n目前共 ' + root.guilds.length + ' 個血盟、' + totalUsers + ' 個帳號。\n\n火焰分寶：https://guild-website-onc0.onrender.com';
  sendNotifyEmail(subject, text).catch(() => {});
}
// 註冊信箱檢查（建立血盟、申請加入血盟共用；忘記密碼不檢查）：格式要正確，且不接受一次性信箱
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const DISPOSABLE_EMAIL_DOMAINS = ['email.live', 'mailinator.com', 'yopmail.com', 'dispostable.com', 'getnada.com', 'maildrop.cc', 'sharklasers.com', 'fakeinbox.com', 'mohmal.com', 'inboxkitten.com', 'minuteinbox.com', 'emailondeck.com', 'spamgourmet.com', 'mytemp.email', 'tempmailo.com', 'discard.email', 'mailnesia.com', 'sogetthis.com', 'nada.email', '33mail.com'];
const DISPOSABLE_EMAIL_LABELS = ['tempmail', 'temp-mail', '10minutemail', 'guerrillamail', 'throwaway', 'trashmail', 'tempinbox', 'burnermail', 'tmpmail'];
const normEmail = v => String(v || '').trim().toLowerCase();
function emailError(email) {
  const local = email.slice(0, email.indexOf('@'));
  if (email.length > 254 || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') || !EMAIL_RE.test(email)) return '請填正確的信箱';
  const domain = email.slice(email.indexOf('@') + 1);
  const domainLabels = domain.split('.');
  if (DISPOSABLE_EMAIL_DOMAINS.some(d => domain === d || domain.endsWith('.' + d)) || domainLabels.slice(0, -1).some(l => DISPOSABLE_EMAIL_LABELS.includes(l))) return '不接受一次性信箱，請用正常信箱註冊';
  return '';
}
async function sendBuyerEmail(to, subject, message) {
  if (!RESEND_API_KEY) return { ok: false, error: '尚未設定寄信金鑰' };
  try {
    const r = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + RESEND_API_KEY },
      body: JSON.stringify({ from: '火焰分寶 <onboarding@resend.dev>', to: [to], subject, text: message }),
      signal: AbortSignal.timeout(8000)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('開通信寄送失敗：', r.status, String(d.message || JSON.stringify(d)).slice(0, 300)); return { ok: false, error: String(d.message || '寄送失敗') }; }
    console.log('開通信已寄出：', to);
    return { ok: true };
  } catch (e) { console.error('開通信寄送失敗：', e.message); return { ok: false, error: e.message }; }
}
function activatedLetter(guildName, username, isLeader) {
  return '您好，感謝使用「火焰分寶」血盟分寶系統\n\n'
    + (isLeader ? '您的血盟「' + guildName + '」已經開通，您是會長／最高管理員，可以使用了！\n' : '您申請加入血盟「' + guildName + '」已審核通過，帳號已經開通，可以使用了！\n')
    + '帳號：' + username + '\n'
    + '網站網址：https://guild-website-onc0.onrender.com\n'
    + '登入時先選對血盟，再用申請時設定的密碼登入。\n\n'
    + '【使用方法】\n'
    + '1. 集體打 BOSS 噴寶物，獲得寶物的人開單繳交倉庫。\n'
    + '2. 參與打王的人到血盟大廳點 +1 參與分紅。\n'
    + '3. 結單後進入競標，出價最高的人得標。\n'
    + '4. 倉庫收款給寶物、結標，系統自動分配公積金與分紅到參與者帳戶。\n'
    + (isLeader ? '5. 成員用「申請加入血盟」選你的血盟申請，你在人員審核通過他們就能進來。\n' : '')
    + '\n【下載成 App（免費加入主畫面）】\n'
    + 'iPhone：用 Safari 打開網站 → 點下方「分享」按鈕 → 選「加入主畫面」→ 按「新增」，桌面就會出現火焰圖示。\n'
    + 'Android：用 Chrome 打開網站 → 點右上「⋮」選單 → 選「安裝應用程式」或「加到主畫面」→ 按「安裝」。\n'
    + '也可以在網站首頁最下面點「安裝APP」看說明。\n\n'
    + '【提醒】\n'
    + '・第一次打開或太久沒開，網站喚醒約需等 50 秒，請耐心等頁面載入。\n'
    + '・前 7 天免費試用，試用後月付 NT$999、季付 NT$2,699、年付 NT$9,999。\n'
    + '・帳號密碼請自己記好，不要跟遊戲密碼相同，也不要告訴任何人。\n'
    + '・有問題加官方 LINE @036wntvk 詢問。\n';
}
function makeTempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.randomBytes(8)).map(x => chars[x % chars.length]).join('');
}
async function approveResetRequest(r) {
  const g = guildById(r.guildId); if (!g) return { ok: false, error: '找不到血盟' };
  const u = g.users.find(x => x.username === r.account); if (!u) return { ok: false, error: '找不到帳號' };
  const temp = makeTempPassword();
  setPw(u, temp); u.mustChangePassword = true; r.status = 'done'; save();
  let emailSent = false;
  if (u.email) {
    const res = await sendBuyerEmail(u.email, '【火焰分寶】您的密碼已重設',
      '您好，您的「火焰分寶」密碼已重設。\n\n血盟：' + g.guild.name + '\n帳號：' + u.username + '\n臨時密碼：' + temp + '\n網站網址：https://guild-website-onc0.onrender.com\n\n登入時先選對血盟，用臨時密碼登入，登入後到「設置」點「修改密碼」換成您自己記得住的新密碼。');
    emailSent = res.ok;
  }
  return { ok: true, tempPassword: temp, emailSent, email: u.email || '', account: u.username };
}
const now = () => new Date().toISOString();

// 多血盟架構：root = { guilds: [每個血盟一份完整資料], sessions: {} }
// db 指向「目前正在處理的那個血盟」，所有既有功能都只動 db，天然隔離。
let root, db;
function defaultGuild(name, leader, gid) {
  return {
    id: gid || id(),
    guild: { name: name || '沒有坎可以過', leader: leader || '坎離', game: '天堂經典服' },
    vault: { '天幣': 0, '元寶': 0 },
    users: [], auctions: [], ledger: [], history: [], announcements: [],
    requests: [], listings: [], itemPrices: [], drops: [], attendance: [], items: [], orderTemplates: [], bosses: [],
    features: Object.fromEntries(FEATURES.map(f => [f, true])),
    cadrePerms: Object.fromEntries(CADRE_PERMS.map(f => [f, true])),
    visibility: Object.fromEntries(VISIBILITY_KEYS.map(f => [f, 'admin'])),
    exchangeRate: 100, // 預設匯率：1 元寶 = 100 天幣
    settings: { announcement: '', bidMinutes: 5, periodMinutes: 5, fundRate: 0, fixedManual: true, bidStep: 100, joinOnlyBid: false, baseCurrency: '元寶', customCurrencies: [], currencyOn: { '天幣': true, '元寶': true }, discordWebhook: '', orgLabel: '血盟', currency1Label: '天幣', currency2Label: '元寶' },
    createdAt: now(), expiresAt: null, suspended: false
  };
}
// 最早建立的血盟只用來當未登入時的預設顯示，沒有任何特殊權限
const firstGuild = () => root.guilds.slice().sort((a, b) =>
  (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) ||
  root.guilds.indexOf(a) - root.guilds.indexOf(b))[0] || null;
const mainGuild = firstGuild;
const guildById = gid => root.guilds.find(g => g.id === gid) || null;
// 相容舊 data.json：缺的欄位補預設，不動既有帳號資料
function normalizeGuild(g) {
  const d = defaultGuild(g.guild && g.guild.name, g.guild && g.guild.leader, g.id);
  for (const k of Object.keys(d)) if (g[k] === undefined && k !== 'expiresAt') g[k] = d[k];
  g.guild = { ...d.guild, ...g.guild };
  if (!g.createdAt || isNaN(Date.parse(g.createdAt))) g.createdAt = now();
  if (g.expiresAt === undefined) g.expiresAt = new Date(Date.now() + 7 * 864e5).toISOString(); // expiresAt=null 代表永不到期
  if (g.expiresAt && isNaN(Date.parse(g.expiresAt))) g.expiresAt = null;
  g.suspended = !!g.suspended;
  if (!(Number(g.exchangeRate) > 0)) g.exchangeRate = 100;
  g.settings = Object.assign({ announcement: '', bidMinutes: 5, periodMinutes: 5, fundRate: 0, fixedManual: true, bidStep: 100, joinOnlyBid: false, baseCurrency: '元寶', customCurrencies: [], currencyOn: { '天幣': true, '元寶': true }, discordWebhook: '', orgLabel: '血盟', currency1Label: '天幣', currency2Label: '元寶' }, g.settings || {});
  CUR.forEach(c => { if (typeof g.vault[c] !== 'number') g.vault[c] = 0; });
  g.features = { ...d.features, ...(g.features || {}) };
  g.cadrePerms = { ...d.cadrePerms, ...(g.cadrePerms || {}) };
  g.visibility = { ...d.visibility, ...(g.visibility || {}) };
  g.users.forEach(u => { u.balance = u.balance || {}; CUR.forEach(c => { if (typeof u.balance[c] !== 'number') u.balance[c] = 0; }); });
  g.auctions.forEach(a => { a.bossId = a.bossId || null; a.bossName = a.bossName || ''; a.bids = a.bids || []; a.mode = a.mode === 'fixed' ? 'fixed' : 'bid'; a.location = ['warehouse','holder','given'].includes(a.location) ? a.location : 'holder'; a.locationName = a.locationName || ''; if (a.status === 'closed' && a.winnerId && !a.delivery) a.delivery = 'pending'; a.stockAfterJoin = !!a.stockAfterJoin; if (['open','pending_settle','inventory'].includes(a.status)) ensureCreatorParticipant(a); normalizeAuctionPrices(a, g.exchangeRate); });
}
// ---- 雙幣換算：以天幣為基準，rate = 1 元寶換多少天幣 ----
const round2 = n => Math.round(n * 100) / 100;
const toBase = (amount, currency, rate) => currency === '元寶' ? amount * rate : amount;
function setCurrent(a, base, currency, amount) {
  a.currentPriceBase = round2(base);
  a.currentPriceTian = round2(base);
  a.currentPriceYuan = a.rate > 0 ? round2(base / a.rate) : 0;
  if (currency) { a.currency = currency; a.currentPrice = amount; }
}
// 舊競標相容：只有單一幣別價格時，用血盟匯率補出另一幣別
function normalizeAuctionPrices(a, guildRate) {
  a.currency = CUR.includes(a.currency) ? a.currency : '天幣';
  a.startPrice = Number(a.startPrice) || 0;
  if (!(Number(a.rate) > 0)) {
    a.rate = (Number(a.startPriceTian) > 0 && Number(a.startPriceYuan) > 0)
      ? a.startPriceTian / a.startPriceYuan : (Number(guildRate) > 0 ? Number(guildRate) : 100);
  }
  if (a.startPriceTian === undefined || a.startPriceYuan === undefined) {
    if (a.currency === '元寶') { a.startPriceYuan = a.startPrice; a.startPriceTian = round2(a.startPrice * a.rate); }
    else { a.startPriceTian = a.startPrice; a.startPriceYuan = a.rate > 0 ? round2(a.startPrice / a.rate) : 0; }
  }
  a.startPriceTian = Number(a.startPriceTian) || 0;
  a.startPriceYuan = Number(a.startPriceYuan) || 0;
  a.bids = a.bids || [];
  a.bids.forEach(b => { if (!CUR.includes(b.currency)) b.currency = a.currency; if (b.amountBase === undefined) b.amountBase = round2(toBase(Number(b.amount) || 0, b.currency, a.rate)); });
  const top = a.bids.length ? a.bids.reduce((m, x) => x.amountBase > m.amountBase ? x : m, a.bids[0]) : null;
  if (top && a.status !== 'closed') setCurrent(a, top.amountBase, top.currency, top.amount);
  else if (a.currentPriceBase === undefined) setCurrent(a, toBase(a.currentPrice || a.startPrice, a.currency, a.rate));
  else setCurrent(a, a.currentPriceBase);
  if (!a.winnerCurrency && a.winnerId) { a.winnerCurrency = a.currency; a.winnerAmount = a.currentPrice; }
}
// 開單者開單時自動算進分紅參與，不用再按 +1；但開單者本人可撤銷／重新參與。
// 撤銷時在單上記 creatorOptOut，之後載入、編輯、進待結算都不能自動加回；
// 開單者重新參與或幹部補登記開單者時清掉旗標。
function ensureCreatorParticipant(a, at) {
  if (!a) return;
  a.dividendIds = [...new Set(Array.isArray(a.dividendIds) ? a.dividendIds.filter(Boolean) : [])];
  a.dividendLog = Array.isArray(a.dividendLog) ? a.dividendLog.filter(x => x && x.id) : [];
  const creatorId = a.createdBy;
  if (!creatorId) return;
  if (a.creatorOptOut) {
    a.dividendIds = a.dividendIds.filter(x => x !== creatorId);
    a.dividendLog = a.dividendLog.filter(x => x.id !== creatorId);
    return;
  }
  if (!a.dividendIds.includes(creatorId)) a.dividendIds.unshift(creatorId);
  if (!a.dividendLog.some(x => x.id === creatorId)) a.dividendLog.unshift({ id: creatorId, at: at || a.createdAt || now() });
}
// ---- 資料儲存 ----
// 有 DATABASE_URL（Neon 免費 Postgres）就存雲端資料庫，重新部署／重啟不會清空；
// 沒有就存本機 data.json（本機測試用，Render 免費版重啟會清）。
const DATABASE_URL = process.env.DATABASE_URL || '';
const STORAGE_MODE = DATABASE_URL ? 'database' : 'file';
// 瀏覽人次：只統計主網站首頁造訪，數字只在總管理後台顯示，公開狀態不回傳
function taipeiDateKey(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date || new Date());
}
function dateKeyOffset(key, offsetDays) {
  const parts = String(key).split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offsetDays));
  return d.toISOString().slice(0, 10);
}
function cleanVisits(v) {
  const out = { total: 0, days: {}, ipDays: {}, sources: {}, sourceDays: {}, startedAt: now() };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  if (Number.isFinite(v.total) && v.total > 0) out.total = Math.floor(v.total);
  if (v.startedAt && !isNaN(Date.parse(v.startedAt))) out.startedAt = new Date(v.startedAt).toISOString();
  if (v.days && typeof v.days === 'object' && !Array.isArray(v.days)) {
    const cutoff = dateKeyOffset(taipeiDateKey(), -89); // 只保留最近約 90 天
    Object.entries(v.days).forEach(([key, value]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < cutoff) return;
      if (isNaN(Date.parse(key + 'T00:00:00Z'))) return;
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) out.days[key] = Math.floor(n);
    });
  }
  // 來源統計：只存分類名稱與計數（不存完整 Referer 網址、不存 IP 明文）
  const cleanSourceMap = m => {
    const r = {};
    if (!m || typeof m !== 'object' || Array.isArray(m)) return r;
    Object.entries(m).slice(0, 200).forEach(([key, value]) => {
      const label = String(key).slice(0, 60);
      const n = Number(value);
      if (label && Number.isFinite(n) && n > 0) r[label] = Math.floor(n);
    });
    return r;
  };
  out.sources = cleanSourceMap(v.sources);
  if (v.sourceDays && typeof v.sourceDays === 'object' && !Array.isArray(v.sourceDays)) {
    const cutoff = dateKeyOffset(taipeiDateKey(), -89);
    Object.entries(v.sourceDays).forEach(([key, value]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < cutoff) return;
      const m = cleanSourceMap(value);
      if (Object.keys(m).length) out.sourceDays[key] = m;
    });
  }
  // 同 IP 一天只計一次：只存 IP 的 sha256 雜湊（不存原始 IP），只保留今天與昨天避免膨脹
  if (v.ipDays && typeof v.ipDays === 'object' && !Array.isArray(v.ipDays)) {
    const today = taipeiDateKey();
    [today, dateKeyOffset(today, -1)].forEach(key => {
      const list = v.ipDays[key];
      if (!Array.isArray(list)) return;
      const hashes = [...new Set(list.filter(h => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)))];
      if (hashes.length) out.ipDays[key] = hashes;
    });
  }
  return out;
}
function visitIpHash(req) {
  const xff = req && req.headers ? req.headers['x-forwarded-for'] : '';
  let ip = (Array.isArray(xff) ? xff[0] : String(xff || '')).split(',')[0].trim();
  if (!ip) ip = String((req && req.socket && req.socket.remoteAddress) || '').trim();
  ip = ip.replace(/^\[|\]$/g, '').replace(/^::ffff:/i, '').toLowerCase();
  return crypto.createHash('sha256').update('flame-visits-ip:' + (ip || 'unknown')).digest('hex');
}
// 來源分類：網址參數 ?from= 優先（宣傳文可標記分社團/粉專），其次看 Referer 網域
const SOURCE_PARAM_LABELS = {
  'fb-group': 'Facebook 社團', 'fb-page': 'Facebook 粉專',
  'facebook': 'Facebook', 'fb': 'Facebook',
  'bahamut': '巴哈姆特', 'gamer': '巴哈姆特',
  'threads': 'Threads', 'instagram': 'Instagram', 'ig': 'Instagram',
  'line': '官方 LINE', 'overview': '商品總覽',
  'google': 'Google 搜尋', 'shopee': '蝦皮',
  'youtube': 'YouTube', 'yt': 'YouTube', 'direct': '直接輸入/無來源'
};
function classifySource(req, url) {
  const from = url && url.searchParams ? String(url.searchParams.get('from') || '').trim().toLowerCase() : '';
  if (from) return SOURCE_PARAM_LABELS[from] || '其他網站';
  const referer = req && req.headers ? String(req.headers.referer || req.headers.referrer || '') : '';
  let host = '';
  try { host = new URL(referer).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { host = ''; }
  if (!host) return '直接輸入/無來源';
  const ownHost = String((req && req.headers && req.headers.host) || '').toLowerCase().split(':')[0];
  if (host === ownHost) return '直接輸入/無來源'; // 站內跳轉不算外部來源
  const is = d => host === d || host.endsWith('.' + d);
  if (is('facebook.com') || is('fb.com')) return 'Facebook';
  if (is('gamer.com.tw')) return '巴哈姆特';
  if (is('threads.com') || is('threads.net')) return 'Threads';
  if (is('instagram.com')) return 'Instagram';
  if (is('line.me') || is('lin.ee')) return '官方 LINE';
  if (host === 'ultul99999-ctrl.github.io') return '商品總覽';
  if (host.startsWith('google.') || host.includes('.google.')) return 'Google 搜尋';
  if (host.startsWith('shopee.') || host.includes('.shopee.')) return '蝦皮';
  if (is('youtube.com') || is('youtu.be')) return 'YouTube';
  return '其他網站（' + host.slice(0, 40) + '）';
}
function recordVisit(req, url) {
  root.visits = cleanVisits(root.visits);
  const today = taipeiDateKey();
  const hash = visitIpHash(req);
  const seen = root.visits.ipDays[today] || (root.visits.ipDays[today] = []);
  if (seen.includes(hash)) return; // 同 IP 今天已計過，不重複計（來源也一樣）
  seen.push(hash);
  root.visits.total += 1;
  root.visits.days[today] = (root.visits.days[today] || 0) + 1;
  const source = classifySource(req, url);
  root.visits.sources[source] = (root.visits.sources[source] || 0) + 1;
  const daySources = root.visits.sourceDays[today] || (root.visits.sourceDays[today] = {});
  daySources[source] = (daySources[source] || 0) + 1;
  save();
}
function visitsSummary() {
  const v = cleanVisits(root.visits);
  root.visits = v;
  const today = taipeiDateKey();
  let last7Days = 0;
  for (let i = 0; i < 7; i++) last7Days += v.days[dateKeyOffset(today, -i)] || 0;
  const todaySources = v.sourceDays[today] || {};
  const sources = Object.entries(v.sources)
    .map(([name, total]) => ({ name, total, today: todaySources[name] || 0 }))
    .sort((a, b) => b.total - a.total);
  return {
    total: v.total,
    today: v.days[today] || 0,
    yesterday: v.days[dateKeyOffset(today, -1)] || 0,
    last7Days,
    startedAt: v.startedAt,
    sources
  };
}
function parseRoot(parsed) {
  if (parsed && Array.isArray(parsed.guilds)) {
    return { guilds: parsed.guilds, sessions: parsed.sessions || {}, adminSessions: parsed.adminSessions || {}, visits: parsed.visits };
  }
  if (parsed && typeof parsed === 'object' && Object.keys(parsed).length) {
    // 舊版單一血盟資料：整包搬進「沒有坎可以過」，舊登入狀態一併保留
    const { sessions, visits, ...rest } = parsed;
    const g = { id: 'main', ...rest };
    if (!g.guild) g.guild = { name: '沒有坎可以過', leader: '坎離', game: '天堂經典服' };
    const r = { guilds: [g], sessions: sessions || {}, adminSessions: parsed.adminSessions || {}, visits };
    Object.values(r.sessions).forEach(sess => { if (!sess.guildId) sess.guildId = 'main'; });
    return r;
  }
  return { guilds: [], sessions: {}, adminSessions: {}, visits: undefined }; // 全新安裝不預設血盟，第一個建立血盟的人就是該血盟管理員
}
function normalizeRoot() {
  const seen = new Set();
  root.guilds.forEach((g, i) => {
    if (!g.id || seen.has(g.id)) g.id = id(); seen.add(g.id);
    if (!g.createdAt || isNaN(Date.parse(g.createdAt)))
      g.createdAt = new Date((g.id === 'main' ? 0 : i + 1) * 1000).toISOString();
    normalizeGuild(g);
  });
  if (!root.sessions || typeof root.sessions !== 'object') root.sessions = {};
  if (!root.adminSessions || typeof root.adminSessions !== 'object') root.adminSessions = {};
  root.visits = cleanVisits(root.visits);
  db = mainGuild();
}
function loadFromFile() {
  try { return parseRoot(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); }
  catch { return parseRoot(null); }
}
// Neon SQL over HTTP：不用裝套件，直接 fetch
async function neonQuery(query, params) {
  const host = new URL(DATABASE_URL).hostname;
  const apiHost = 'api.' + host.split('.').slice(1).join('.');
  const r = await fetch(`https://${apiHost}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': DATABASE_URL },
    body: JSON.stringify({ query, params: params || [] })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('資料庫錯誤：' + (d.message || r.status));
  return d.rows || [];
}
let saveTimer = null, saveWriting = false, savePending = false;
async function writeToDb() {
  if (saveWriting) { savePending = true; return; }
  saveWriting = true;
  try {
    await neonQuery(
      `INSERT INTO flame_state (id, data, updated_at) VALUES (1, $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [JSON.stringify(root)]);
  } catch (e) {
    console.error('存入資料庫失敗，稍後重試：', e.message);
    savePending = true;
    setTimeout(() => { if (savePending) { savePending = false; writeToDb(); } }, 5000);
  } finally {
    saveWriting = false;
    if (savePending) { savePending = false; writeToDb(); }
  }
}
function save() {
  // 本機檔案也寫一份當備份（雲端模式下這份不重要）
  try {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(root, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  } catch {}
  if (!DATABASE_URL) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeToDb, 200); // 連續操作合併成一次寫入
}
async function initStorage() {
  if (!DATABASE_URL) {
    root = loadFromFile(); normalizeRoot(); save();
    console.log('儲存模式：本機檔案（未設定 DATABASE_URL）');
    return;
  }
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try {
      await neonQuery('CREATE TABLE IF NOT EXISTS flame_state (id int PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
      const rows = await neonQuery('SELECT data FROM flame_state WHERE id = 1');
      if (rows.length && rows[0].data) {
        root = parseRoot(rows[0].data);
        console.log('儲存模式：雲端資料庫，已載入既有資料');
      } else {
        root = loadFromFile(); // 第一次接資料庫：把現有檔案資料搬進去
        console.log('儲存模式：雲端資料庫，第一次建立');
      }
      normalizeRoot();
      await writeToDb();
      return;
    } catch (e) {
      lastErr = e;
      console.error(`連接資料庫失敗（第 ${i + 1} 次）：`, e.message);
      await new Promise(r => setTimeout(r, 2000 * (i + 1)));
    }
  }
  // 連不上資料庫就不要用空資料啟動，避免把雲端資料覆蓋掉
  console.error('無法連接資料庫，停止啟動以保護資料：', lastErr && lastErr.message);
  process.exit(1);
}

function hashPw(pw, salt) { return crypto.scryptSync(pw, salt, 64).toString('hex'); }
function setPw(user, pw) { user.salt = crypto.randomBytes(16).toString('hex'); user.passHash = hashPw(pw, user.salt); }
function checkPw(user, pw) {
  const h = Buffer.from(hashPw(pw, user.salt), 'hex');
  const s = Buffer.from(user.passHash, 'hex');
  return h.length === s.length && crypto.timingSafeEqual(h, s);
}
function log(text, actor) { db.history.unshift({ id: id(), at: now(), text, actor: actor || '' }); db.history = db.history.slice(0, 1000); }
function discordNotify(content) { try { const url = db && db.settings && db.settings.discordWebhook; if (!url || !/^https:\/\/discord(app)?\.com\/api\/webhooks\//.test(url)) return; const lines=String(content).split('\n'); const title=lines.shift()||'火焰分寶通知'; const desc=lines.join('\n'); fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ embeds:[{title:title.slice(0,250),description:desc.slice(0,4000),color:0x2ea6ff,url:'https://guild-website-onc0.onrender.com/'}] }) }).catch(() => {}); } catch (e) {} }
function userById(uid) { return db.users.find(u => u.id === uid); }
function nameOf(uid) { const u = userById(uid); return u ? u.gameName : (uid === 'vault' ? '血盟金庫' : '未知成員'); }
function addLedger(memberId, currency, amount, type, note) {
  db.ledger.unshift({ id: id(), at: now(), memberId, currency, amount, type, note: note || '' });
}
function adjust(memberId, currency, amount) {
  if (memberId === 'vault') db.vault[currency] += amount;
  else { const u = userById(memberId); if (u) u.balance[currency] += amount; }
}
const posInt = v => { const n = Math.floor(Number(v)); return n > 0 ? n : 0; };

// 結標派錢：單張結標不扣得標者錢包（帳款視為已收到）；
// 先依血盟金庫抽成 %（settings.fundRate）抽成交金額入血盟金庫（同幣別、無條件捨去），
// 剩下均分給分紅參與者、均分餘數入庫。抽成 0%＝不抽、全額分。
// 批次結帳能扣錢包就扣、扣不到直接分配，抽成算法與單張一致。
function settle(a, opts) {
  const batch = !!(opts && opts.batch);
  if (a.status !== 'open' && a.status !== 'pending_settle') return;
  a.status = 'closed'; a.settledAt = now();
  if (!a.highestBidderId) { a.delivery = 'none'; discordNotify(`🔥 結單：「${a.item}」無人出價，流標。`); log(`競標「${a.item}」無人出價，流標。`); return; }
  a.winnerId = a.highestBidderId; a.delivery = 'pending';
  const winBid = a.bids.filter(x => x.userId === a.winnerId).reduce((m, x) => (!m || (x.amountBase || 0) > (m.amountBase || 0)) ? x : m, null);
  const price = a.winnerAmount !== undefined && a.winnerAmount !== null ? a.winnerAmount : (winBid ? winBid.amount : a.currentPrice);
  const cur = CUR.includes(a.winnerCurrency) ? a.winnerCurrency : (winBid && CUR.includes(winBid.currency) ? winBid.currency : a.currency);
  a.winnerCurrency = cur; a.winnerAmount = price; a.currency = cur; a.currentPrice = price;
  setCurrent(a, toBase(price, cur, a.rate || 100), cur, price);
  const winnerUser = userById(a.winnerId);
  const wallet = winnerUser && typeof winnerUser.balance[cur] === 'number' ? winnerUser.balance[cur] : 0;
  const deducted = batch ? Math.min(Math.max(wallet, 0), price) : 0;
  const shortfall = batch ? Math.max(0, price - deducted) : 0;
  a.batchDeducted = batch ? deducted : null;
  a.batchShortfall = batch ? shortfall : null;
  if (deducted > 0) {
    adjust(a.winnerId, cur, -deducted);
    addLedger(a.winnerId, cur, -deducted, '競標得標', `${a.item}（批次結帳：錢包扣 ${deducted} ${cur}，不足 ${shortfall} ${cur} 直接分配）`);
  }
  let targets = (a.dividendIds && a.dividendIds.length ? a.dividendIds : db.users.filter(u => u.status === 'approved').map(u => u.id))
    .filter(uid => userById(uid) && userById(uid).status === 'approved');
  if (!targets.length) targets = [a.winnerId];
  const fundRate = Math.min(100, Math.max(0, Number(db.settings && db.settings.fundRate) || 0));
  const fundCut = Math.floor(price * fundRate / 100);
  const distributable = price - fundCut;
  a.fundRate = fundRate; a.fundCut = fundCut;
  if (fundCut > 0) { adjust('vault', cur, fundCut); addLedger('vault', cur, fundCut, '血盟金庫抽成', `${a.item}（抽成 ${fundRate}%）`); }
  const share = targets.length ? Math.floor(distributable / targets.length) : 0;
  let paid = 0;
  targets.forEach(uid => { paid += share; adjust(uid, cur, share); addLedger(uid, cur, share, '分紅入帳', a.item); });
  const remainder = distributable - paid;
  if (remainder) { adjust('vault', cur, remainder); addLedger('vault', cur, remainder, '分紅餘數', a.item); }
  discordNotify(`🔥 結單：「${a.item}」\n得標者：${nameOf(a.winnerId)}\n成交：${price} ${cur}`); log(`結算成功 - ${nameOf(a.winnerId)} 支付 ${price} ${cur}，已分配給參與者${fundCut > 0 ? `（血盟金庫抽成 ${fundRate}%：${fundCut} ${cur} 入庫）` : ''}${batch && shortfall ? `（批次結帳錢包扣 ${deducted} ${cur}、不足 ${shortfall} ${cur} 直接分配）` : ''}`);
  return { price, currency: cur, deducted, shortfall, fundRate, fundCut, distributable };
}
// 狀態推進：參與結束→競拍（先入庫單→目前庫存）；競拍結束有人出價→待結算，無人出價→重跑競拍時間。
function advanceAuctions(g) {
  const st = g.settings || {};
  const bidMin = Math.max(1, Number(st.periodMinutes) || 5);
  let changed = false;
  for (const a of g.auctions) {
    if (a.status !== 'open') continue;
    if (a.phase === 'join' && a.joinEndsAt && Date.parse(a.joinEndsAt) <= Date.now()) {
      if (a.stockAfterJoin) {
        a.status = 'inventory'; a.phase = null; a.bidEndsAt = null; a.endsAt = null; changed = true;
        log(`「${a.item}」參與時間結束，進入目前庫存（入庫待競標）。`, '系統');
        continue;
      }
      a.phase = 'bid';
      a.bidEndsAt = new Date(Date.parse(a.joinEndsAt) + bidMin * 60000).toISOString();
      a.endsAt = a.bidEndsAt; changed = true;
      discordNotify(`🔥 正在競拍：「${a.item}」\n競拍時間 ${bidMin} 分鐘，👉 點我進火焰分寶：https://guild-website-onc0.onrender.com/`); log(`「${a.item}」參與時間結束，進入競拍（${bidMin} 分鐘）。`, '系統');
    }
    if (a.status === 'open' && a.phase === 'bid' && a.bidEndsAt && Date.parse(a.bidEndsAt) <= Date.now()) {
      const hasBid = (a.bids && a.bids.length) || a.highestBidderId || a.winnerId;
      if (!hasBid) {
        // 無人競拍：重跑一次競拍時間，直到有人出價才進待結算
        a.bidEndsAt = new Date(Date.now() + bidMin * 60000).toISOString();
        a.endsAt = a.bidEndsAt; changed = true;
        log(`「${a.item}」競拍時間結束但無人出價，重新競拍（${bidMin} 分鐘）。`, '系統');
      } else {
        a.phase = 'ended'; a.status = 'pending_settle'; changed = true;
        discordNotify(`🔥 競拍結束：「${a.item}」等待結算`); log(`「${a.item}」競拍時間結束，等待結算。`, '系統');
      }
    }
  }
  return changed;
}
function autoClose() {
  const prev = db;
  let changed = false;
  root.guilds.forEach(g => { db = g; if (advanceAuctions(g)) changed = true; });
  db = prev;
  if (changed) save();
}
setInterval(autoClose, 15000);

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => { const [k, ...v] = p.trim().split('='); if (k) out[k] = decodeURIComponent(v.join('=')); });
  return out;
}
function currentSession(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const key = crypto.createHash('sha256').update(token).digest('hex');
  const s = root.sessions[key];
  if (!s) return null;
  if (s.expires < Date.now()) { delete root.sessions[key]; save(); return null; }
  const g = guildById(s.guildId);
  if (!g) return null;
  const u = g.users.find(x => x.id === s.userId);
  return u && u.status === 'approved' ? { guild: g, user: u } : null;
}
function makeSession(res, guild, user, extra) {
  const token = crypto.randomBytes(32).toString('hex');
  root.sessions[crypto.createHash('sha256').update(token).digest('hex')] = { userId: user.id, guildId: guild.id, expires: Date.now() + 30 * 864e5 };
  save();
  return send(res, 200, { ok: true, guildId: guild.id, ...(extra || {}) }, { 'Set-Cookie': `sid=${token}; HttpOnly; Path=/; Max-Age=${30 * 86400}; SameSite=Lax` });
}
function dropSessions(guildId, userId) {
  Object.keys(root.sessions).forEach(k => { const s = root.sessions[k]; if (s.guildId === guildId && s.userId === userId) delete root.sessions[k]; });
}
const isAdmin = u => u && u.role === 'admin';
const isCadre = u => u && (u.role === 'admin' || u.role === 'cadre');
// 最高管理員全部可以；幹部看功能權限有沒有開放這項
const cadreCan = (u, key) => !!u && (u.role === 'admin' || (u.role === 'cadre' && (!db.cadrePerms || db.cadrePerms[key] !== false)));
// 看得到不等於可以改：更改一律只有最高管理員
const canSee = (u, key) => !!u && (u.role === 'admin' || (db.visibility && db.visibility[key] === 'member') || (db.visibility && db.visibility[key] === 'cadre' && u.role === 'cadre'));
const EXPIRED_MSG = '此血盟已到期停用，到期前請聯絡火焰分寶官方（官方 LINE @036wntvk）延長使用期限。前 7 天免費試用，試用後月付 NT$999、季付 NT$2,699、年付 NT$9,999。';
const guildExpired = g => !!g && (!!g.suspended || (!!g.expiresAt && Date.parse(g.expiresAt) <= Date.now()));
const guildDaysLeft = g => (!g || !g.expiresAt) ? null : Math.ceil((Date.parse(g.expiresAt) - Date.now()) / 864e5);
const guildStatus = g => g.pendingActivation ? '待開通' : guildExpired(g) ? '已停用' : !g.expiresAt ? '永不到期' : (guildDaysLeft(g) !== null && guildDaysLeft(g) <= 3 ? '即將到期' : '正常');
function guildSummary(g) {
  const admin = g.users.find(u => u.role === 'admin');
  return { id: g.id, name: g.guild.name, leader: admin ? admin.gameName : g.guild.leader,
    memberCount: g.users.filter(u => u.status === 'approved').length,
    pendingCount: g.users.filter(u => u.status === 'pending').length,
    expiresAt: g.expiresAt || null, suspended: !!g.suspended, pendingActivation: !!g.pendingActivation, leaderEmail: admin ? (admin.email || '') : '', leaderUsername: admin ? (admin.username || '') : '', leaderCreatedAt: admin ? (admin.createdAt || '') : '',
    daysLeft: guildDaysLeft(g), status: guildStatus(g), createdAt: g.createdAt };
}

// 道具走勢：依已結標競標與已售出掛賣，整理每件物品的成交價格變化
function priceTrend() {
  const map = {};
  const push = (item, currency, price, at, source) => {
    const k = item + '|' + currency;
    (map[k] = map[k] || { item, currency, points: [] }).points.push({ price, at, source });
  };
  db.auctions.filter(a => a.status === 'closed' && a.winnerId).forEach(a => push(a.item, a.currency, a.currentPrice, a.settledAt || a.createdAt, '競標'));
  db.listings.filter(l => l.status === 'sold').forEach(l => push(l.item, l.currency, l.dealPrice || l.price, l.soldAt || l.createdAt, '掛賣'));
  return Object.values(map).map(t => {
    t.points.sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
    const prices = t.points.map(p => p.price);
    t.last = prices[prices.length - 1];
    t.min = Math.min(...prices); t.max = Math.max(...prices);
    t.avg = Math.round(prices.reduce((s, v) => s + v, 0) / prices.length);
    t.change = prices.length > 1 ? prices[prices.length - 1] - prices[prices.length - 2] : 0;
    return t;
  }).sort((a, b) => a.item.localeCompare(b.item, 'zh-Hant'));
}

function publicState(me, guild) {
  autoClose();
  if (me && guild && guildExpired(guild)) { me = null; guild = null; publicState.notice = EXPIRED_MSG; }
  else publicState.notice = null;
  const guilds = root.guilds.map(g => ({ id: g.id, name: g.guild.name, leader: g.guild.leader, game: g.guild.game, hasAdmin: g.users.some(u => u.role === 'admin') }));
  if (!me || !guild) {
    const m = mainGuild();
    return { guild: m ? m.guild : { name: '火焰分寶', leader: '', game: '天堂經典服' }, guildId: m ? m.id : null, guilds, storage: STORAGE_MODE, exchangeRate: m ? (m.exchangeRate || 100) : 100, notice: publicState.notice || null, vault: { '天幣': 0, '元寶': 0 }, currencies: CUR,
      features: Object.fromEntries(FEATURES.map(f => [f, true])),
      hasAdmin: false, me: null, members: [], auctions: [], ledger: [],
      history: [], announcements: [], requests: [], listings: [], itemPrices: [], items: [], bosses: [],
      myOrders: [], drops: [], attendance: [], trend: [] };
  }
  db = guild;
  const logged = true, admin = isAdmin(me), cadre = isCadre(me);
  return {
    guild: db.guild, guildId: db.id, guilds, vault: db.vault, currencies: CUR, features: db.features, cadrePerms: db.cadrePerms || {}, visibility: db.visibility || {}, storage: STORAGE_MODE, exchangeRate: db.exchangeRate || 100, settings: Object.assign({}, db.settings, { discordWebhook: isAdmin(me) ? (db.settings.discordWebhook || '') : '' }),
    expiresAt: db.expiresAt || null, suspended: !!db.suspended,
    daysLeft: guildDaysLeft(db), guildStatus: guildStatus(db),
    hasAdmin: db.users.some(u => u.role === 'admin'),
    me: me ? { id: me.id, gameName: me.gameName, username: me.username, role: me.role, balance: me.balance, mustChangePassword: !!me.mustChangePassword } : null,
    resetRequests: isAdmin(me) ? (root.resetRequests || []).filter(r => r.guildId === db.id && r.status === 'pending' && !r.isLeader) : [],
    // 審核管理／血盟管理資料只有最高管理員看得到：非管理員只拿到自己的餘額、帳目與出席
    members: db.users.filter(u => u.status === 'approved' || canSee(me, 'review') || canSee(me, 'members') || canSee(me, 'permissions'))
      .map(u => ({ id: u.id, gameName: u.gameName, username: (canSee(me, 'members') || canSee(me, 'permissions') || canSee(me, 'review')) ? u.username : undefined, role: u.role, status: u.status, balance: (canSee(me, 'memberAccounts') || u.id === me.id) ? u.balance : undefined, createdAt: u.createdAt })),
    auctions: db.auctions.filter(a => cadre || a.status !== 'inventory').map(a => ({ ...a, createdByName: a.createdBy ? nameOf(a.createdBy) : '', highestBidderName: a.highestBidderId ? nameOf(a.highestBidderId) : null, winnerName: a.winnerId ? nameOf(a.winnerId) : null, bids: a.bids.map(b => ({ ...b, name: nameOf(b.userId) })) })),
    ledger: db.ledger.filter(l => canSee(me, 'memberAccounts') || l.memberId === me.id).map(l => ({ ...l, memberName: nameOf(l.memberId) })),
    history: canSee(me, 'operationLog') ? db.history : [],
    announcements: db.announcements,
    requests: db.requests.filter(r => canSee(me, 'review') || r.userId === me.id || r.reviewerId === me.id).map(r => ({ ...r, userName: nameOf(r.userId), reviewerName: r.reviewerId ? nameOf(r.reviewerId) : '' })),
    listings: db.listings.map(l => ({ ...l, sellerName: nameOf(l.sellerId), buyerName: l.buyerId ? nameOf(l.buyerId) : null })),
    itemPrices: db.itemPrices,
    items: logged ? db.items : [],
    bosses: logged ? db.bosses : [],
    myOrders: logged ? (db.orderTemplates.filter(t => t.userId === me.id).length
      ? db.orderTemplates.filter(t => t.userId === me.id)
      : db.auctions.filter(a => a.createdBy === me.id).map(a => ({ id: 'auction:' + a.id, item: a.item, currency: a.currency, mode: a.mode, location: a.location, locationName: a.locationName, startPrice: a.startPrice, startPriceTian: a.startPriceTian, startPriceYuan: a.startPriceYuan, rate: a.rate, minIncrement: a.minIncrement, dividendIds: a.dividendIds || [], bossId: a.bossId || null, bossName: a.bossName || '', timing: (a.stockAfterJoin || a.status === 'inventory') ? 'stock' : 'now', createdAt: a.createdAt }))) : [],
    drops: logged ? db.drops.filter(d => cadre || d.status !== 'inventory').map(d => ({ ...d, foundByName: d.foundById ? nameOf(d.foundById) : (d.foundByName || '') })) : [],
    attendance: db.attendance.filter(a => canSee(me, 'attendanceRecords') || a.userId === me.id).map(a => ({ ...a, userName: nameOf(a.userId) })),
    trend: logged && db.features.trend ? priceTrend() : []
  };
}

function send(res, code, obj, headers) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...(headers || {}) });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise(resolve => {
    let s = ''; req.on('data', c => { s += c; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
  });
}
const err = (res, msg) => send(res, 400, { error: msg });
const featureOff = (res, key) => db.features[key] === false ? (err(res, '這個功能目前被會長關閉'), true) : false;

// ---- 隱藏管理頁（主網站不連結、不提及；密碼只認環境變數 ADMIN_PASSWORD）----

// 安裝版 App 檔案（manifest／圖示／service worker）
const PWA_FILES = { '/manifest.webmanifest': 'application/manifest+json; charset=utf-8', '/sw.js': 'text/javascript; charset=utf-8', '/favicon.ico': 'image/x-icon', '/favicon-16.png': 'image/png', '/favicon-32.png': 'image/png', '/apple-touch-icon.png': 'image/png', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/yuanbao.png': 'image/png', '/flame-brand.png': 'image/png', '/robots.txt': 'text/plain; charset=utf-8', '/sitemap.xml': 'application/xml; charset=utf-8' };
function servePwa(req, res, pathname) {
  const type = PWA_FILES[pathname];
  if (!type || req.method !== 'GET') return false;
  try {
    const data = fs.readFileSync(path.join(__dirname, 'public', pathname.slice(1)));
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': pathname === '/sw.js' ? 'no-cache' : 'public, max-age=86400' });
    res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
  return true;
}

const ADMIN_PATH = '/kanli-admin-x7f3k9';
const adminLoginFails = new Map(); // ip -> {count, until}
function adminAuthed(req) {
  const token = parseCookies(req).asid;
  if (!token) return false;
  const key = crypto.createHash('sha256').update(token).digest('hex');
  const exp = root.adminSessions[key];
  if (!exp) return false;
  if (exp < Date.now()) { delete root.adminSessions[key]; save(); return false; }
  return true;
}
function adminCookie(req, token, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `asid=${token}; HttpOnly; Path=${ADMIN_PATH}; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}
function checkAdminPassword(pw) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !pw) return false;
  const a = crypto.createHash('sha256').update(String(pw)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}
const ADMIN_PAGE = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>管理</title><style>
body{margin:0;background:#0b0b0f;color:#eee;font-family:"Microsoft JhengHei",system-ui,sans-serif;padding:24px}
.card{max-width:960px;margin:0 auto;background:#15151d;border:1px solid #8a6d2f;border-radius:14px;padding:22px}
h1{font-size:22px;color:#f5c542;margin:0 0 6px}.muted{color:#aaa;font-size:14px}
input{background:#0b0b0f;color:#eee;border:1px solid #555;border-radius:8px;padding:10px 12px;font-size:16px;width:100%;box-sizing:border-box}
button{background:#c9971c;color:#111;border:0;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer;margin:2px}
button.alt{background:#2a2a35;color:#eee}button.danger{background:#8e2323;color:#fff}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{border-bottom:1px solid #333;padding:9px 6px;text-align:left;vertical-align:top}
.err{color:#ff7b7b;min-height:20px}.visits{background:#1d1a10;border:1px solid #c9971c;border-radius:12px;padding:16px 18px;margin:14px 0}.visits h2{margin:0 0 8px;font-size:19px;color:#f5c542}.visits .big{font-size:34px;font-weight:800;color:#fff;line-height:1.2}.visits .nums{display:flex;gap:18px;flex-wrap:wrap;margin-top:8px;font-size:15px}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.guild-card{background:#1a1a24;border:1px solid #444;border-radius:12px;padding:16px;margin:12px 0}
.guild-card h3{margin:0 0 10px;font-size:19px;color:#f5c542;word-break:break-word}
.info{display:grid;grid-template-columns:110px 1fr;gap:6px 10px;font-size:15px;line-height:1.5}
.info .k{color:#aaa}.info .v{word-break:break-all}
.ops{margin-top:12px;display:flex;flex-wrap:wrap;gap:6px}.ops button{flex:1 1 30%;min-width:96px;padding:10px 8px}
@media(max-width:700px){body{padding:12px}.card{padding:14px}.info{grid-template-columns:96px 1fr;font-size:14px}button{padding:9px 8px}}
</style></head><body><div class="card" id="app">載入中…</div><script>
const P=location.pathname.replace(/\\/$/,'');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtTime=v=>{const t=Date.parse(v||'');if(!t||t<Date.parse('2020-01-01'))return '未記錄';return new Date(t).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});};
async function api(path,body){const r=await fetch(P+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'失敗');return d;}
function loginPage(msg){document.getElementById('app').innerHTML='<h1>🔥 總管理</h1><p class="muted">輸入總管理員密碼</p><p class="err">'+esc(msg||'')+'</p><input id="pw" type="password" placeholder="密碼" autocomplete="current-password"><p><button onclick="doLogin()">登入</button></p>';
 document.getElementById('pw').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin();});}
async function doLogin(){try{await api('/login',{password:document.getElementById('pw').value});load();}catch(e){loginPage(e.message);}}
async function doLogout(){await api('/logout',{});loginPage('已登出');}
async function testNotify(){try{const d=await api('/test-notify',{});alert(d.message||'測試信已寄出');}catch(e){alert(e.message);}}
async function act(id,action,name){
 const label={extend7:'延長 7 天',extend30:'延長 30 天',forever:'切換永不到期／會到期',suspend:'立即停用',activate:'啟用',delete:'刪除血盟'}[action];
 if(action==='delete'){if(!confirm('確定刪除血盟「'+name+'」？成員、競標、帳務全部刪除，無法復原！'))return;
   if(prompt('再確認一次：請輸入血盟名稱「'+name+'」')!==name){alert('名稱不符，已取消');return;}}
 else if(action==='suspend'&&!confirm('確定立即停用「'+name+'」？成員將無法登入，資料保留。'))return;
 else if(!confirm('確定對「'+name+'」'+label+'？'))return;
 try{const d=await api('/action',{guildId:id,action});alert(d.message||'完成');load();}catch(e){alert(e.message);}}
async function toggleMaintenance(on){
 if(on&&!confirm('確定開啟維修模式？訪客會看到「目前維修中，請稍後」，15 分鐘後自動關閉。'))return;
 try{const d=await api('/maintenance',{on});alert(d.message||'完成');load();}catch(e){alert(e.message);}
}
async function resetApprove(id,approve){
 if(approve&&!confirm('確定核准重設？系統會產生臨時密碼寄到會長信箱，舊密碼馬上失效。'))return;
 try{const d=await api('/reset-approve',{id,approve});alert(d.message||'完成');load();}catch(e){alert(e.message);}
}
async function load(){
 let d;try{d=await api('/state');}catch(e){loginPage('');return;}
 const list=d.guilds||[];
 let h='<div class="row" style="justify-content:space-between"><h1>🔥 總管理後台</h1><button class="alt" onclick="doLogout()">登出</button></div>';
 h+='<p class="muted">共 '+list.length+' 個血盟。前 7 天免費試用，試用後月付 NT$999、季付 NT$2,699、年付 NT$9,999；到期沒延長會自動停用，資料保留，啟用後馬上恢復。刪除血盟無法復原。</p>';
 const v=d.visits||{};const fmt=n=>Number(n||0).toLocaleString('zh-TW');
 h+='<div class="visits"><h2>👁 瀏覽人次</h2><div class="muted">總造訪人次</div><div class="big">'+fmt(v.total)+'</div>'
  +'<div class="nums"><span>今天 <b>'+fmt(v.today)+'</b></span><span>昨天 <b>'+fmt(v.yesterday)+'</b></span><span>近 7 天 <b>'+fmt(v.last7Days)+'</b></span></div>'
  +'<div class="muted" style="margin-top:8px">開始統計：'+esc((v.startedAt||'').slice(0,10))+'（只有總管理看得到，同 IP 一天記一次）</div></div>';
 const srcs=v.sources||[];
 h+='<div class="visits"><h2>📍 來源統計</h2><div class="muted">訪客從哪個連結進來（同 IP 一天記一次）</div>'
  +(srcs.length?srcs.map(s=>'<div class="row" style="justify-content:space-between;margin-top:8px"><span>'+esc(s.name)+'</span><span><b>'+fmt(s.total)+'</b> 人'+(s.today?'（今天 +'+fmt(s.today)+'）':'')+'</span></div>').join('')
    :'<div class="muted" style="margin-top:8px">還沒有來源資料，之後有人點連結進來就會開始統計。</div>')
  +'</div>';
 h+='<div class="visits"><h2>✉ 註冊通知信</h2><div class="muted">有人建立血盟或申請加入時寄信通知你：<b>'+(d.notifyEnabled?'已開啟':'尚未開啟')+'</b></div>'
  +'<p style="margin:10px 0 0"><button onclick="testNotify()">寄測試通知信到我的信箱</button></p></div>';
 h+='<div class="visits"><h2>🔧 維修模式</h2><div class="muted">改網站前先開啟，訪客會看到「目前維修中，請稍後」，15 分鐘後自動關閉。總管理後台不受影響。目前狀態：<b>'+(d.maintenance?'維修中':'正常')+'</b></div>'
  +'<p style="margin:10px 0 0"><button onclick="toggleMaintenance('+(d.maintenance?'false':'true')+')">'+(d.maintenance?'關閉維修模式':'開啟維修模式')+'</button></p></div>';
 const resets=d.resetRequests||[];
 h+='<div class="visits"><h2>🔑 密碼重設申請（會長）</h2>'+(resets.length?resets.map(r=>'<div style="margin:8px 0">血盟「'+esc(r.guildName)+'」會長 '+esc(r.gameName)+'（帳號 '+esc(r.account)+'｜信箱 '+esc(r.email)+'） <button onclick="resetApprove(\\''+r.id+'\\',true)">核准重設</button> <button class="alt" onclick="resetApprove(\\''+r.id+'\\',false)">拒絕</button></div>').join(''):'<div class="muted">目前沒有會長的密碼重設申請。</div>')+'</div>';
 if(!list.length)h+='<p>目前沒有任何血盟。</p>';
 else{h+=list.map(g=>'<div class="guild-card"><h3>'+esc(g.name)+'</h3><div class="info">'
   +'<span class="k">會長</span><span class="v">'+esc(g.leader||'未記錄')+'</span>'
   +'<span class="k">註冊帳號</span><span class="v">'+esc(g.leaderUsername||'未記錄')+'</span>'
   +'<span class="k">註冊信箱</span><span class="v">'+esc(g.leaderEmail||'未記錄')+'</span>'
   +'<span class="k">註冊日期時間</span><span class="v">'+esc(fmtTime(g.leaderCreatedAt||g.createdAt))+'</span>'
   +'<span class="k">成員</span><span class="v">'+g.memberCount+' 人'+(g.pendingCount?'（待審核 '+g.pendingCount+' 人）':'')+'</span>'
   +'<span class="k">到期日</span><span class="v">'+(g.expiresAt?esc(g.expiresAt.slice(0,10))+(g.daysLeft!==null?'（'+(g.daysLeft>0?'剩 '+g.daysLeft+' 天':'已過期 '+(-g.daysLeft)+' 天')+'）':''):'永不到期')+'</span>'
   +'<span class="k">狀態</span><span class="v">'+esc(g.status)+(g.pendingActivation?'（等你開通）':g.suspended?'（手動停用）':'')+'</span>'
   +'</div><div class="ops">'
   +'<button onclick="act(\\''+g.id+'\\',\\'extend7\\',\\''+esc(g.name)+'\\')">延長7天</button>'
   +'<button onclick="act(\\''+g.id+'\\',\\'extend30\\',\\''+esc(g.name)+'\\')">延長30天</button>'
   +'<button class="alt" onclick="act(\\''+g.id+'\\',\\'forever\\',\\''+esc(g.name)+'\\')">'+(g.expiresAt?'永不到期':'改為會到期')+'</button>'
   +(g.pendingActivation?'<button onclick="act(\\''+g.id+'\\',\\'activate\\',\\''+esc(g.name)+'\\')">開通血盟</button>'
      :g.status==='已停用'?'<button onclick="act(\\''+g.id+'\\',\\'activate\\',\\''+esc(g.name)+'\\')">啟用</button>'
     :'<button class="danger" onclick="act(\\''+g.id+'\\',\\'suspend\\',\\''+esc(g.name)+'\\')">停用</button>')
   +'<button class="danger" onclick="act(\\''+g.id+'\\',\\'delete\\',\\''+esc(g.name)+'\\')">刪除血盟</button>'
   +'</div></div>').join('');}
 document.getElementById('app').innerHTML=h;
}
load();
</script></body></html>`;
async function handleAdmin(req, res, url) {
  const sub = url.pathname.slice(ADMIN_PATH.length);
  if (req.method === 'GET' && (sub === '' || sub === '/')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    return res.end(ADMIN_PAGE), true;
  }
  if (req.method === 'GET' && sub === '/state') {
    if (!adminAuthed(req)) return send(res, 401, { error: '請先登入' }), true;
    return send(res, 200, { ok: true, guilds: root.guilds.map(guildSummary), visits: visitsSummary(), notifyEnabled: notifyEnabled(), maintenance: maintenanceOn(), resetRequests: (root.resetRequests || []).filter(r => r.status === 'pending' && r.isLeader) }), true;
  }
  if (req.method !== 'POST') return false;
  const b = await readBody(req);
  if (sub === '/maintenance') {
    if (!adminAuthed(req) && !maintenanceKeyOk(req)) return send(res, 401, { error: '請先登入' }), true;
    root.maintenanceUntil = b.on ? new Date(Date.now() + 15 * 60e3).toISOString() : null;
    save();
    return send(res, 200, { ok: true, maintenance: maintenanceOn(), message: b.on ? '維修模式已開啟：訪客會看到「目前維修中，請稍後」，15 分鐘後自動關閉。' : '維修模式已關閉，網站恢復正常。' }), true;
  }
  if (sub === '/reset-approve') {
    if (!adminAuthed(req)) return send(res, 401, { error: '請先登入' }), true;
    const r = (root.resetRequests || []).find(x => x.id === b.id && x.status === 'pending' && x.isLeader);
    if (!r) return send(res, 400, { error: '找不到這筆重設申請' }), true;
    if (b.approve === false) { r.status = 'rejected'; save(); return send(res, 200, { ok: true, message: '已拒絕 ' + r.gameName + ' 的密碼重設申請' }), true; }
    const out = await approveResetRequest(r);
    if (!out.ok) return send(res, 400, { error: out.error }), true;
    return send(res, 200, { ok: true, message: out.emailSent ? `已重設會長 ${r.gameName}（${r.guildName}）的密碼，臨時密碼已寄到他的信箱 ${out.email}。` : `已重設會長 ${r.gameName} 的密碼，臨時密碼是 ${out.tempPassword}，通知信寄送失敗，請自己告訴他。` }), true;
  }
  if (sub === '/test-notify') {
    if (!adminAuthed(req)) return send(res, 401, { error: '請先登入' }), true;
    const r = await sendNotifyEmail('【火焰分寶】註冊通知測試信', '這是測試信。收到這封，代表之後有人建立血盟或申請加入時，你的信箱會收到通知（血盟、遊戲名稱、帳號、時間）。');
    return send(res, r.ok ? 200 : 400, r.ok ? { ok: true, message: '測試信已寄出，請看你的信箱（沒看到看垃圾信件）' } : { error: r.error }), true;
  }
  if (sub === '/login') {
    const ip = req.socket.remoteAddress || '?';
    const rec = adminLoginFails.get(ip);
    if (rec && rec.count >= 10 && rec.until > Date.now()) return send(res, 429, { error: '嘗試太多次，請 15 分鐘後再試' }), true;
    if (!process.env.ADMIN_PASSWORD) return send(res, 503, { error: '尚未設定管理密碼，請先在 Render 環境變數設定 ADMIN_PASSWORD' }), true;
    if (!checkAdminPassword(b.password)) {
      const r = rec && rec.until > Date.now() ? rec : { count: 0, until: Date.now() + 15 * 60e3 };
      r.count++; r.until = Date.now() + 15 * 60e3; adminLoginFails.set(ip, r);
      return send(res, 401, { error: '密碼錯誤' }), true;
    }
    adminLoginFails.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    root.adminSessions[crypto.createHash('sha256').update(token).digest('hex')] = Date.now() + 12 * 3600e3;
    save();
    return send(res, 200, { ok: true }, { 'Set-Cookie': adminCookie(req, token, 12 * 3600) }), true;
  }
  if (!adminAuthed(req)) return send(res, 401, { error: '請先登入' }), true;
  if (sub === '/logout') {
    const token = parseCookies(req).asid;
    if (token) delete root.adminSessions[crypto.createHash('sha256').update(token).digest('hex')];
    save();
    return send(res, 200, { ok: true }, { 'Set-Cookie': adminCookie(req, '', 0) }), true;
  }
  if (sub === '/action') {
    const g = guildById(b.guildId);
    if (!g) return err(res, '找不到這個血盟'), true;
    const DAY = 864e5;
    let actionText = '';
    if (b.action === 'delete') {
      const name = g.guild.name;
      root.guilds = root.guilds.filter(x => x.id !== g.id);
      Object.keys(root.sessions).forEach(k => { if (root.sessions[k].guildId === g.id) delete root.sessions[k]; });
      if (db && db.id === g.id) db = firstGuild();
      save();
      return send(res, 200, { ok: true, message: `血盟「${name}」已刪除` }), true;
    }
    if (b.action === 'extend7' || b.action === 'extend30') {
      const days = b.action === 'extend7' ? 7 : 30;
      if (!g.expiresAt) { actionText = '本來就永不到期，不用延長'; }
      else {
        const base = Date.parse(g.expiresAt) > Date.now() ? Date.parse(g.expiresAt) : Date.now();
        g.expiresAt = new Date(base + days * DAY).toISOString();
        g.suspended = false;
        actionText = `延長 ${days} 天，到期日 ${g.expiresAt.slice(0, 10)}`;
      }
    } else if (b.action === 'forever') {
      if (g.expiresAt) { g.expiresAt = null; g.suspended = false; actionText = '設為永不到期'; }
      else { g.expiresAt = new Date(Date.now() + 7 * DAY).toISOString(); g.suspended = false; actionText = `改為會到期，到期日 ${g.expiresAt.slice(0, 10)}（7 天）`; }
    } else if (b.action === 'suspend') {
      g.suspended = true;
      actionText = '立即停用';
    } else if (b.action === 'activate') {
      const wasPending = !!g.pendingActivation;
      g.pendingActivation = false; g.suspended = false;
      if (wasPending) g.expiresAt = new Date(Date.now() + 7 * DAY).toISOString();
      else if (g.expiresAt && Date.parse(g.expiresAt) < Date.now() + 30 * DAY) g.expiresAt = new Date(Date.now() + 30 * DAY).toISOString();
      actionText = g.expiresAt ? `啟用，到期日 ${g.expiresAt.slice(0, 10)}` : '啟用，永不到期';
      if (wasPending) {
        const leader = g.users.find(u => u.role === 'admin');
        if (leader && leader.email) {
          const r = await sendBuyerEmail(leader.email, '【火焰分寶】您的血盟已開通，可以使用了', activatedLetter(g.guild.name, leader.username, true));
          actionText += r.ok ? `，開通信已寄到會長信箱 ${leader.email}` : `，但開通信寄送失敗（${r.error}），請自己通知會長`;
        } else actionText += '，會長沒有填信箱，請自己通知會長';
      }
    } else return err(res, '未知操作'), true;
    const prev = db; db = g;
    log(`使用期限調整：${actionText}。`, '');
    db = prev;
    save();
    return send(res, 200, { ok: true, guild: guildSummary(g), message: `「${g.guild.name}」已${actionText}` }), true;
  }
  return false;
}

const MAINTENANCE_HTML = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="30"><title>目前維修中</title><link rel="icon" href="/favicon.ico?v=20261224-userflame3" sizes="any"></head><body style="margin:0;background:#0b0b10;color:#f2ead8;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center"><div><div style="font-size:64px">🔧</div><h1 style="color:#f5c542">目前維修中，請稍後</h1><p style="color:#a99f83">網站正在更新，幾分鐘後就會恢復。<br>這頁會自動重新整理，不用一直按。</p></div></body></html>';
function maintenanceKeyOk(req) {
  const k = process.env.MAINTENANCE_KEY || '';
  const given = String(req.headers['x-maintenance-key'] || '');
  if (!k || !given) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(k).digest();
  return crypto.timingSafeEqual(a, b);
}
function maintenanceOn() { return !!(root.maintenanceUntil && Date.parse(root.maintenanceUntil) > Date.now()); }
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let sess = currentSession(req);
  let me = sess ? sess.user : null;
  db = sess ? sess.guild : mainGuild();

  if (maintenanceOn() && !(url.pathname === ADMIN_PATH || url.pathname.startsWith(ADMIN_PATH + '/'))) {
    if (url.pathname.startsWith('/api/')) return send(res, 503, { error: '目前維修中，請稍後再試' });
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(MAINTENANCE_HTML);
  }
  if (servePwa(req, res, url.pathname)) return;
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    recordVisit(req, url); // 別人點進主網站首頁算一次造訪（同 IP 一天只計一次，含來源分類）；API 與總管理頁不計
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, publicState(me, sess ? sess.guild : null));
  if (url.pathname === ADMIN_PATH || url.pathname.startsWith(ADMIN_PATH + '/')) { if (await handleAdmin(req, res, url)) return; }
  if (req.method !== 'POST') return err(res, '找不到頁面');
  const b = await readBody(req);
  const p = url.pathname;
  // await 之後重新確認身分並把 db 指回自己血盟，避免同時請求互相干擾
  sess = currentSession(req); me = sess ? sess.user : null; db = sess ? sess.guild : mainGuild();

  try {
    if (p === '/api/register') {
      const g = b.guildId ? guildById(b.guildId) : mainGuild();
      if (!g) return err(res, root.guilds.length ? '找不到這個血盟，請重新選擇' : '目前還沒有任何血盟，請先點「建立血盟」建立你的血盟');
      if (guildExpired(g)) return err(res, EXPIRED_MSG);
      db = g;
      if (!b.gameName || !b.username || !b.password || b.password.length < 6) return err(res, '請填遊戲名稱、帳號，密碼至少 6 個字');
      if (!/^[A-Za-z0-9]+$/.test(String(b.username))) return err(res, '帳號只能用英文或數字，不能用中文');
      const email = normEmail(b.email);
      const emailErr = emailError(email);
      if (emailErr) return err(res, emailErr);
      if (db.users.some(u => u.username === b.username)) return err(res, '這個帳號在這個血盟已被使用');
      const u = { id: id(), gameName: String(b.gameName).slice(0, 30), username: b.username, email, role: 'member', status: 'pending', balance: { '天幣': 0, '元寶': 0 }, createdAt: now() };
      setPw(u, b.password); db.users.push(u); log(`${u.gameName} 申請加入血盟，待審核。`, u.gameName); save();
      notifyRegistration(`【火焰分寶】有人申請加入「${g.guild.name}」`, [`有人申請加入血盟，待會長審核開通。`, `血盟：${g.guild.name}`, `遊戲名稱：${u.gameName}`, `帳號：${u.username}`, `註冊信箱：${email}`]);
      await sendBuyerEmail(email, '【火焰分寶】已收到您的加入申請，等會長開通', `您好，您的「火焰分寶」加入申請已收到。\n\n血盟：${g.guild.name}\n帳號：${b.username}\n\n目前帳號還不能登入，要等該血盟會長審核開通。開通後我們會再寄一封通知信到這個信箱，收到後到 https://guild-website-onc0.onrender.com 選您的血盟、用申請的帳號密碼登入。\n\n有問題請加官方 LINE：@036wntvk（https://line.me/R/ti/p/@036wntvk）`);
      return send(res, 200, { ok: true, guildId: g.id, message: `申請已送出到「${g.guild.name}」。已寄一封申請收到信到你的信箱 ${email}；會長審核開通後還會再寄開通信，收到後再登入。` });
    }
    // 建立血盟：任何人可創立自己的血盟空間，建立者是該血盟最高管理員
    if (p === '/api/guild/create') {
      const name = String(b.guildName || '').trim().slice(0, 30);
      const gameName = String(b.gameName || '').trim().slice(0, 30);
      if (!name) return err(res, '請填血盟名稱');
      if (!gameName || !b.username || !b.password || b.password.length < 6) return err(res, '請填會長遊戲名稱、帳號，密碼至少 6 個字');
      if (!/^[A-Za-z0-9]+$/.test(String(b.username))) return err(res, '帳號只能用英文或數字，不能用中文');
      const email = normEmail(b.email);
      const emailErr = emailError(email);
      if (emailErr) return err(res, emailErr);
      if (root.guilds.some(g => g.guild.name === name)) return err(res, '這個血盟名稱已被使用，請換一個');
      const g = defaultGuild(name, gameName);
      // 建立後先待總管理開通，開通後才開始算 7 天
      g.pendingActivation = true; g.suspended = true;
      g.expiresAt = new Date(Date.now() + 7 * 864e5).toISOString();
      const u = { id: id(), gameName, username: b.username, email, role: 'admin', status: 'approved', balance: { '天幣': 0, '元寶': 0 }, createdAt: now() };
      setPw(u, b.password); g.users.push(u);
      root.guilds.push(g); db = g;
      log(`血盟「${name}」送出建立申請，會長 ${gameName}，待總管理開通。`, gameName);
      save();
      notifyRegistration(`【火焰分寶】有人申請建立血盟「${name}」，等你開通`, [`有人申請建立新的血盟，正在等你開通。`, `血盟：${name}`, `會長遊戲名稱：${gameName}`, `帳號：${b.username}`, `註冊信箱：${email}`, `到總管理後台按該血盟的「開通血盟」，系統會自動寄開通信給會長。`]);
      await sendBuyerEmail(email, '【火焰分寶】已收到您的建立血盟申請，等開通', `您好，您的「火焰分寶」建立血盟申請已收到。\n\n血盟：${name}\n會長帳號：${b.username}\n\n目前帳號還不能登入，要等總管理開通血盟。開通後我們會再寄一封通知信到這個信箱，收到後到 https://guild-website-onc0.onrender.com 選您的血盟、用申請的帳號密碼登入，您就是會長／最高管理員。\n\n前 7 天免費試用，試用後月付 NT$999、季付 NT$2,699、年付 NT$9,999。\n有問題請加官方 LINE：@036wntvk（https://line.me/R/ti/p/@036wntvk）`);
      return send(res, 200, { ok: true, guildId: g.id, message: `血盟「${name}」申請已送出。已寄一封申請收到信到你的信箱 ${email}；總管理開通後還會再寄開通信，收到後選你的血盟、用帳號密碼登入，你就是會長／最高管理員。前 7 天免費試用，試用後月付 NT$999、季付 NT$2,699、年付 NT$9,999。` });
    }
    if (p === '/api/forgot-password') {
      const g = b.guildId ? guildById(b.guildId) : mainGuild();
      if (!g) return err(res, '找不到這個血盟，請重新選擇');
      db = g;
      const u = db.users.find(x => x.username === String(b.username || '').trim());
      if (!u) return err(res, '找不到這個帳號，請確認血盟選對了、帳號沒打錯');
      if (!u.email) return err(res, '這個帳號沒有填註冊信箱，請找會長或網站管理者幫你重設密碼');
      if (normEmail(u.email) !== normEmail(b.email)) return err(res, '信箱跟註冊時填的不一樣，請填註冊時的那個信箱');
      if (!Array.isArray(root.resetRequests)) root.resetRequests = [];
      root.resetRequests = root.resetRequests.filter(r => !(r.guildId === g.id && r.account === u.username && r.status === 'pending'));
      const isLeader = u.role === 'admin';
      root.resetRequests.push({ id: id(), guildId: g.id, guildName: g.guild.name, account: u.username, gameName: u.gameName, email: u.email, isLeader, status: 'pending', createdAt: now() });
      save();
      notifyRegistration(`【火焰分寶】有人忘記密碼申請重設：${u.gameName}`, [`有人忘記密碼申請重設。`, `血盟：${g.guild.name}`, `遊戲名稱：${u.gameName}`, `帳號：${u.username}`, `註冊信箱：${u.email}`, isLeader ? '他是會長，請到總管理後台「密碼重設申請」核准。' : '他是成員，請該血盟會長到人員審核核准。']);
      return send(res, 200, { ok: true, message: `重設申請已送出。${isLeader ? '總管理' : '會長'}核准後，臨時密碼會寄到你的信箱 ${u.email}，沒看到先看垃圾信件。` });
    }
    if (p === '/api/login') {
      const g = b.guildId ? guildById(b.guildId) : mainGuild();
      if (!g) return err(res, root.guilds.length ? '找不到這個血盟，請重新選擇' : '目前還沒有任何血盟，請先點「建立血盟」建立你的血盟');
      db = g;
      const u = db.users.find(x => x.username === b.username);
      if (!u || !checkPw(u, b.password || '')) return err(res, '帳號或密碼錯誤（請確認血盟選對了）');
      if (u.status === 'pending') return err(res, '帳號待會長審核，通過後才能登入');
      if (u.status !== 'approved') return err(res, '帳號已被停用，請找會長');
      if (g.pendingActivation) return err(res, '這個血盟還沒開通。總管理開通後會寄通知信到會長信箱，收到後再登入。');
      if (guildExpired(g)) return err(res, EXPIRED_MSG);
      return makeSession(res, g, u);
    }
    if (p === '/api/logout') {
      const token = parseCookies(req).sid;
      if (token) delete root.sessions[crypto.createHash('sha256').update(token).digest('hex')];
      save();
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; Path=/; Max-Age=0' });
    }

    if (!me) return err(res, '請先登入');
    // 已登入但血盟到期／被停用：除登出外全部擋下
    if (guildExpired(db)) return err(res, EXPIRED_MSG);

    // ---- 個人功能 ----
    // 轉帳：成員之間天幣／元寶
    if (p === '/api/transfer') {
      if (featureOff(res, 'transfer')) return;
      const to = userById(b.toId);
      const amount = posInt(b.amount);
      if (!to || to.status !== 'approved') return err(res, '找不到收款成員');
      if (to.id === me.id) return err(res, '不能轉給自己');
      if (!CUR.includes(b.currency) || !amount) return err(res, '請選擇幣別並填正確金額');
      if (me.balance[b.currency] < amount) return err(res, `餘額不足，你只有 ${me.balance[b.currency]} ${b.currency}`);
      adjust(me.id, b.currency, -amount); adjust(to.id, b.currency, amount);
      addLedger(me.id, b.currency, -amount, '轉帳支出', `轉給 ${to.gameName}${b.note ? '：' + b.note : ''}`);
      addLedger(to.id, b.currency, amount, '轉帳收入', `${me.gameName} 轉入${b.note ? '：' + b.note : ''}`);
      log(`${me.gameName} 轉帳 ${amount} ${b.currency} 給 ${to.gameName}。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    // 申請領取分紅／申請入帳
    if (p === '/api/request/create') {
      const kind = b.kind === 'deposit' ? 'deposit' : 'withdraw';
      if (featureOff(res, kind)) return;
      const amount = posInt(b.amount);
      if (!CUR.includes(b.currency) || !amount) return err(res, '請選擇幣別並填正確金額');
      if (kind === 'withdraw' && me.balance[b.currency] < amount) return err(res, `餘額不足，你只有 ${me.balance[b.currency]} ${b.currency}`);
      let reviewer = null;
      if (b.reviewerId) { reviewer = userById(b.reviewerId); if (!reviewer || reviewer.status !== 'approved' || !['admin', 'cadre'].includes(reviewer.role)) return err(res, '審核者必須是幹部或會長'); }
      const frozen = kind === 'withdraw';
      if (frozen) adjust(me.id, b.currency, -amount);
      db.requests.unshift({ id: id(), userId: me.id, kind, currency: b.currency, amount, note: b.note || '', status: 'pending', createdAt: now(), reviewerId: reviewer ? reviewer.id : '', frozen });
      log(`${me.gameName} 申請${kind === 'withdraw' ? '領取分紅' : '入帳'} ${amount} ${b.currency}${reviewer ? '，審核者 ' + reviewer.gameName : ''}，待審核${frozen ? '（金額已凍結）' : ''}。`, me.gameName); save();
      return send(res, 200, { ok: true, message: reviewer ? `申請已送出，等 ${reviewer.gameName} 審核。` : '申請已送出，等會長審核。' });
    }
    // 退出血盟：餘額退回血盟金庫，帳號回到待審核（重新申請加入需會長審核）；會長無法退出
    if (p === '/api/profile/leave') {
      if (isAdmin(me)) return err(res, '會長無法退出血盟');
      CUR.forEach(c => { if (me.balance[c] > 0) { adjust('vault', c, me.balance[c]); addLedger(me.id, c, -me.balance[c], '退出血盟', '餘額退回血盟金庫'); } me.balance[c] = 0; });
      me.status = 'pending'; me.role = 'member';
      const token = parseCookies(req).sid;
      if (token) delete root.sessions[crypto.createHash('sha256').update(token).digest('hex')];
      log(`${me.gameName} 退出血盟，餘額已退回血盟金庫。`, me.gameName); save();
      return send(res, 200, { ok: true, message: '已退出血盟，餘額退回血盟金庫。想重新加入請再登入申請、等會長審核。' }, { 'Set-Cookie': 'sid=; HttpOnly; Path=/; Max-Age=0' });
    }
    // 個人設置：改遊戲名稱、改密碼
    if (p === '/api/profile/save') {
      if (b.gameName) { me.gameName = String(b.gameName).slice(0, 30); }
      if (b.newPassword) {
        if (!checkPw(me, b.oldPassword || '')) return err(res, '舊密碼錯誤');
        if (b.newPassword.length < 6) return err(res, '新密碼至少 6 個字');
        setPw(me, b.newPassword); me.mustChangePassword = false;
      }
      log(`${me.gameName} 更新個人設置。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    // 個人掛賣區：上架（固定價／競標）／下架／購買／出價／賣家確認
    if (p === '/api/listing/save') {
      if (featureOff(res, 'market')) return;
      if (b.id) {
        const l = db.listings.find(x => x.id === b.id);
        if (!l) return err(res, '找不到掛賣物品');
        if (l.sellerId !== me.id && !isAdmin(me)) return err(res, '只能下架自己的掛賣');
        if (l.status !== 'open') return err(res, '這件正在交易確認中或已賣出，不能下架');
        l.status = 'cancelled'; log(`${me.gameName} 下架掛賣「${l.item}」。`, me.gameName);
      } else {
        const price = posInt(b.price);
        const mode = b.mode === 'bid' ? 'bid' : 'fixed';
        if (!b.item || !CUR.includes(b.currency) || !price) return err(res, mode === 'bid' ? '請填物品名稱、幣別和起標價' : '請填物品名稱、幣別和價格');
        db.listings.unshift({ id: id(), sellerId: me.id, item: String(b.item).slice(0, 60), currency: b.currency, price, mode, bids: [], note: b.note || '', status: 'open', buyerId: null, createdAt: now() });
        log(`${me.gameName} 掛賣「${b.item}」（${mode === 'bid' ? '競標，起標價' : '固定價'} ${price} ${b.currency}）。`, me.gameName);
      }
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/listing/buy') {
      if (featureOff(res, 'market')) return;
      const l = db.listings.find(x => x.id === b.id);
      if (!l || l.status !== 'open') return err(res, '這件已經賣出或下架');
      if ((l.mode || 'fixed') !== 'fixed') return err(res, '這件是競標掛單，請出價');
      if (l.sellerId === me.id) return err(res, '不能買自己的掛賣');
      if (me.balance[l.currency] < l.price) return err(res, `餘額不足，你只有 ${me.balance[l.currency]} ${l.currency}`);
      adjust(me.id, l.currency, -l.price);
      l.status = 'pending'; l.buyerId = me.id; l.dealPrice = l.price; l.pendingAt = now();
      log(`${me.gameName} 買下 ${nameOf(l.sellerId)} 的「${l.item}」${l.price} ${l.currency}，金額凍結，待賣家確認。`, me.gameName); save();
      return send(res, 200, { ok: true, message: '已買下，金額凍結中，等賣家確認後完成交易。' });
    }
    if (p === '/api/listing/bid') {
      if (featureOff(res, 'market')) return;
      const l = db.listings.find(x => x.id === b.id);
      const amount = posInt(b.amount);
      if (!l || l.status !== 'open' || (l.mode || 'fixed') !== 'bid') return err(res, '這件不是競標中的掛單');
      if (l.sellerId === me.id) return err(res, '不能標自己的掛賣');
      const highest = (l.bids || []).reduce((m, x) => Math.max(m, x.amount), 0);
      if (!amount || amount <= Math.max(highest, l.price - 1)) return err(res, highest ? `出價要高於目前最高價 ${highest} ${l.currency}` : `出價至少要 ${l.price} ${l.currency}（起標價）`);
      if (me.balance[l.currency] < amount) return err(res, `餘額不足，你只有 ${me.balance[l.currency]} ${l.currency}`);
      l.bids = (l.bids || []).filter(x => x.userId !== me.id);
      l.bids.push({ userId: me.id, name: me.gameName, amount, at: now() });
      log(`${me.gameName} 對「${l.item}」出價 ${amount} ${l.currency}。`, me.gameName); save();
      return send(res, 200, { ok: true, message: '出價完成，等賣家接受。' });
    }
    if (p === '/api/listing/accept') {
      if (featureOff(res, 'market')) return;
      const l = db.listings.find(x => x.id === b.id);
      if (!l || l.status !== 'open' || (l.mode || 'fixed') !== 'bid') return err(res, '這件不是競標中的掛單');
      if (l.sellerId !== me.id && !isAdmin(me)) return err(res, '只有賣家可以接受出價');
      const bid = (l.bids || []).find(x => x.userId === b.userId);
      if (!bid) return err(res, '找不到這筆出價');
      const buyer = userById(bid.userId);
      if (!buyer || buyer.balance[l.currency] < bid.amount) return err(res, '出價者餘額不足，無法成交');
      adjust(buyer.id, l.currency, -bid.amount);
      l.status = 'pending'; l.buyerId = buyer.id; l.dealPrice = bid.amount; l.pendingAt = now();
      log(`${me.gameName} 接受 ${buyer.gameName} 對「${l.item}」的出價 ${bid.amount} ${l.currency}，金額凍結，待賣家確認交付。`, me.gameName); save();
      return send(res, 200, { ok: true, message: '已接受出價，金額凍結中，交付後請按確認完成。' });
    }
    if (p === '/api/listing/confirm') {
      if (featureOff(res, 'market')) return;
      const l = db.listings.find(x => x.id === b.id);
      if (!l || l.status !== 'pending') return err(res, '這件不在待確認狀態');
      if (l.sellerId !== me.id && !isAdmin(me)) return err(res, '只有賣家可以確認這筆交易');
      const price = l.dealPrice || l.price;
      if (b.approve) {
        adjust(l.sellerId, l.currency, price);
        addLedger(l.buyerId, l.currency, -price, '掛賣購買', l.item);
        addLedger(l.sellerId, l.currency, price, '掛賣售出', l.item);
        l.status = 'sold'; l.soldAt = now();
        log(`${me.gameName} 確認交付「${l.item}」給 ${nameOf(l.buyerId)}，${price} ${l.currency} 已撥給賣家，交易完成。`, me.gameName);
      } else {
        adjust(l.buyerId, l.currency, price);
        log(`${me.gameName} 取消「${l.item}」的交易，${price} ${l.currency} 已退回 ${nameOf(l.buyerId)}。`, me.gameName);
        l.status = 'open'; l.buyerId = null; l.dealPrice = null;
      }
      save(); return send(res, 200, { ok: true });
    }

    // ---- 競標 ----
    if (p === '/api/auction/join') {
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || a.status !== 'open' || a.phase !== 'join') return err(res, '現在不是參與時間');
      ensureCreatorParticipant(a);
      a.dividendIds = a.dividendIds || [];
      if (a.dividendIds.includes(me.id)) { a.dividendIds = a.dividendIds.filter(x => x !== me.id); a.dividendLog = (a.dividendLog || []).filter(x => x.id !== me.id); if (a.createdBy === me.id) a.creatorOptOut = true; log(`${me.gameName} 撤銷「${a.item}」的 +1 參與。`, me.gameName); }
      else { a.dividendIds.push(me.id); a.dividendLog = a.dividendLog || []; a.dividendLog.push({ id: me.id, at: now() }); if (a.createdBy === me.id) a.creatorOptOut = false; log(`${me.gameName} +1 參與「${a.item}」分紅。`, me.gameName); }
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/join/remove') {
      if (!cadreCan(me, 'createAuction')) return err(res, '只有會長／幹部可以管理參與資格');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到競標');
      if (a.createdBy && b.userId === a.createdBy) return err(res, '開單者已自動參與分紅，不能移除開單者的參與資格');
      a.dividendIds = (a.dividendIds || []).filter(x => x !== b.userId);
      a.dividendLog = (a.dividendLog || []).filter(x => x.id !== b.userId);
      log(`${me.gameName} 移除「${a.item}」的參與成員。`, me.gameName);
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/fix-bid') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '只有會長／幹部可以修正最高出價');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || !a.bids || !a.bids.length) return err(res, '這張單還沒有出價');
      const amt = Math.floor(Number(b.amount));
      if (!(amt > 0)) return err(res, '請填正確金額');
      normalizeAuctionPrices(a, db.exchangeRate);
      const top = a.bids.reduce((m, x) => (!m || (x.amountBase || 0) > (m.amountBase || 0)) ? x : m, null);
      top.amount = amt; top.amountBase = round2(toBase(amt, top.currency, a.rate));
      setCurrent(a, top.amountBase, top.currency, amt);
      log(`${me.gameName} 修正「${a.item}」最高出價為 ${amt} ${top.currency}。`, me.gameName);
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/bid') {
      autoClose();
      const a = db.auctions.find(x => x.id === b.auctionId);
      if (!a || a.status !== 'open') return err(res, '競標已結束或不存在');
      if (a.phase === 'join') return err(res, '還在參與（+1）時間，競拍還沒開始');
      if ((db.settings||{}).joinOnlyBid && !(a.dividendIds||[]).includes(me.id)) return err(res, '只有 +1 參與的人才能出價');
      normalizeAuctionPrices(a, db.exchangeRate);
      const cur = CUR.includes(b.currency) ? b.currency : a.currency;
      if (a.mode === 'fixed') {
        const price = cur === '元寶' ? a.startPriceYuan : a.startPriceTian;
        if (!price) return err(res, '固定金額尚未設定價格');
        const base = toBase(price, cur, a.rate);
        a.highestBidderId = me.id; a.winnerId = me.id;
        a.winnerAmount = price; a.winnerCurrency = cur;
        a.bids.push({ userId: me.id, amount: price, currency: cur, amountBase: round2(base), at: now() });
        setCurrent(a, base, cur, price);
        a.status = 'pending_settle'; a.phase = 'ended';
        log(`${me.gameName} 以固定金額 ${price} ${cur} 參與競標「${a.item}」，進入待結算。`, me.gameName);
        save();
        return send(res, 200, { ok: true, fixed: true, currency: cur, amount: price });
      }
      const amount = Math.floor(Number(b.amount));
      const startBase = a.startPriceTian;
      const minBase = a.bids.length ? a.currentPriceBase + a.minIncrement : startBase;
      const amountBase = toBase(amount, cur, a.rate);
      if (!amount || amountBase < minBase - 1e-9) {
        const minCur = cur === '元寶' ? Math.ceil(minBase / a.rate) : Math.ceil(minBase);
        return err(res, `出價至少要 ${minCur} ${cur}（約 ${round2(minBase)} 天幣／${round2(minBase / a.rate)} 元寶）`);
      }
      a.highestBidderId = me.id;
      a.bids.push({ userId: me.id, amount, currency: cur, amountBase: round2(amountBase), at: now() });
      setCurrent(a, amountBase, cur, amount);
      log(`${me.gameName} 對「${a.item}」出價 ${amount} ${cur}（約 ${round2(amountBase)} 天幣／${round2(amountBase / a.rate)} 元寶）。`, me.gameName); save();
      return send(res, 200, { ok: true, currency: cur, amount, amountBase: round2(amountBase) });
    }
    // 開單／編輯（幹部與管理員）
    if (p === '/api/auction/save') {
      if (!cadreCan(me, 'createAuction')) return err(res, '最高管理員沒有開放幹部開單');
      if (!b.item) return err(res, '請選擇寶物，沒有的話先去「道具」新增物品名稱');
      const itemName = String(b.item).trim();
      const itemKnown = (db.items || []).some(x => x.name === itemName) || (db.itemPrices || []).some(x => x.item === itemName) || (b.id && db.auctions.some(x => x.id === b.id && x.item === itemName));
      if (!itemKnown) return err(res, '這個寶物還沒建檔，請先在「道具」新增物品名稱再開單');
      const mode = b.mode === 'fixed' ? 'fixed' : 'bid';
      const location = ['warehouse', 'holder', 'given'].includes(b.location) ? b.location : 'holder';
      const locationName = location === 'given' ? String(b.locationName || '').slice(0, 30) : '';
      if (location === 'given' && !locationName) return err(res, '請填道具給了誰');
      // 雙幣價格：兩個都填用兩者算換算率；只填一個用血盟預設匯率換算
      let priceTian = Math.max(0, Number(b.priceTian ?? b.startPriceTian) || 0);
      let priceYuan = Math.max(0, Number(b.priceYuan ?? b.startPriceYuan) || 0);
      if (!priceTian && !priceYuan && Number(b.startPrice) > 0) {
        if (b.currency === '元寶') priceYuan = Number(b.startPrice); else priceTian = Number(b.startPrice);
      }
      const guildRate = Number(db.exchangeRate) > 0 ? Number(db.exchangeRate) : 100;
      let rate;
      if (priceTian > 0 && priceYuan > 0) rate = priceTian / priceYuan;
      else if (priceTian > 0) { rate = guildRate; priceYuan = round2(priceTian / rate); }
      else if (priceYuan > 0) { rate = guildRate; priceTian = round2(priceYuan * rate); }
      else rate = guildRate;
      const startPrice = priceTian;
      if (mode === 'fixed' && !priceTian && !priceYuan) return err(res, '固定金額請填價格（天幣或元寶至少填一個）');
      const boss = b.bossId ? db.bosses.find(x => x.id === b.bossId) : (b.bossName ? db.bosses.find(x => x.name === String(b.bossName).trim()) : null);
      if ((b.bossId || b.bossName) && !boss) return err(res, '找不到這個首領，請先在「首領」管理新增');
      const fields = { item: String(b.item).slice(0, 60), currency: CUR.includes(b.currency) ? b.currency : '天幣', mode, location, locationName, bossId: boss ? boss.id : null, bossName: boss ? boss.name : '', startPrice, startPriceTian: priceTian, startPriceYuan: priceYuan, rate, minIncrement: Math.max(1, Math.floor(Number(b.minIncrement) || Number((db.settings||{}).bidStep) || 100)), stockAfterJoin: b.timing === 'stock', dividendIds: [], note: b.note || '' };
      const stock = b.timing === 'stock';
      if (b.id) {
        const a = db.auctions.find(x => x.id === b.id);
        if (!a) return err(res, '找不到競標');
        const hadBids = a.bids && a.bids.length;
        const oldRate = a.rate;
        const oldDividendIds = a.dividendIds || [], oldDividendLog = a.dividendLog || [];
        Object.assign(a, fields);
        a.dividendIds = oldDividendIds; a.dividendLog = oldDividendLog;
        ensureCreatorParticipant(a);
        if (hadBids && oldRate > 0) a.rate = oldRate; // 已有出價就不換換算率，避免比價基準跑掉
        if (!hadBids) setCurrent(a, a.startPriceTian, '天幣', a.startPriceTian);
        log(`${me.gameName} 編輯競標「${a.item}」。`, me.gameName);
      } else {
        const na = { id: id(), ...fields, dividendIds: [me.id], dividendLog: [{ id: me.id, at: now() }], currentPrice: fields.startPriceTian, highestBidderId: null, winnerId: null, status: 'open', phase: 'join', joinEndsAt: new Date(Date.now() + Math.max(1, Number((db.settings||{}).bidMinutes) || 5) * 60000).toISOString(), bidEndsAt: null, endsAt: null, delivery: null, bids: [], createdAt: now(), createdBy: me.id };
        ensureCreatorParticipant(na);
        setCurrent(na, na.startPriceTian, '天幣', na.startPriceTian);
        db.auctions.unshift(na);
        db.orderTemplates.unshift({ id: id(), userId: me.id, ...fields, dividendIds: [me.id], timing: stock ? 'stock' : 'now', createdAt: now() });
        db.orderTemplates = db.orderTemplates.slice(0, 200);
        discordNotify(`🔥 新開單：「${fields.item}」\n開單者：${me.gameName}\n${mode === 'fixed' ? '固定金額' : '起標'}：${fields.startPriceTian} 天幣／${fields.startPriceYuan} 元寶\n👉 點我進火焰分寶：https://guild-website-onc0.onrender.com/`); log(`${me.gameName} 開單「${fields.item}」${stock ? '（先入庫，參與結束後入庫待競標）' : ''}，${mode === 'fixed' ? '固定金額' : '起標'} ${fields.startPriceTian} 天幣／${fields.startPriceYuan} 元寶（1 元寶 = ${round2(fields.rate)} 天幣）。`, me.gameName);
      }
      save(); return send(res, 200, { ok: true });
    }
    // 道具管理：新增／改名／刪除（幹部與管理員）
    if (p === '/api/item/save') {
      if (!cadreCan(me, 'manageItems')) return err(res, '最高管理員沒有開放幹部管理道具');
      if (b.id && b.delete) {
        const it = db.items.find(x => x.id === b.id);
        if (!it) return err(res, '找不到道具');
        const inUse = db.auctions.filter(a => a.item === it.name && a.status !== 'closed').length;
        if (inUse) return err(res, `道具「${it.name}」還有 ${inUse} 張進行中的單在使用，不能刪除；等那些單結標或刪單後再刪`);
        db.items = db.items.filter(x => x.id !== b.id);
        log(`${me.gameName} 刪除道具「${it.name}」。`, me.gameName); save();
        return send(res, 200, { ok: true });
      }
      const name = String(b.name || '').trim().slice(0, 60);
      if (!name) return err(res, '請輸入道具名稱');
      if (db.items.some(x => x.name === name && x.id !== b.id)) return err(res, '這個道具已經建立過了');
      if (b.id) {
        const it = db.items.find(x => x.id === b.id);
        if (!it) return err(res, '找不到道具');
        if (it.name !== name) {
          const old = it.name;
          log(`${me.gameName} 把道具「${old}」改名為「${name}」。`, me.gameName);
          db.auctions.forEach(a => { if (a.item === old && a.status !== 'closed') a.item = name; });
          (db.orderTemplates || []).forEach(t => { if (t.item === old) t.item = name; });
          (db.itemPrices || []).forEach(x => { if (x.item === old) x.item = name; });
          (db.drops || []).forEach(d => { if (d.item === old) d.item = name; });
        }
        it.name = name;
      } else {
        db.items.unshift({ id: id(), name, createdBy: me.id, createdAt: now() });
        log(`${me.gameName} 新增道具「${name}」。`, me.gameName);
      }
      save(); return send(res, 200, { ok: true });
    }
    // 首領管理：新增／改名／刪除（幹部與管理員），成員只能看
    if (p === '/api/boss/save') {
      if (!cadreCan(me, 'manageBosses')) return err(res, '最高管理員沒有開放幹部管理首領');
      if (b.id && b.delete) {
        const bo = db.bosses.find(x => x.id === b.id);
        if (!bo) return err(res, '找不到首領');
        const inUse = db.auctions.filter(a => (a.bossId === bo.id || a.bossName === bo.name) && a.status !== 'closed').length;
        if (inUse) return err(res, `首領「${bo.name}」還有 ${inUse} 張進行中的單在使用，不能刪除；等那些單結標或刪單後再刪`);
        db.bosses = db.bosses.filter(x => x.id !== b.id);
        log(`${me.gameName} 刪除首領「${bo.name}」。`, me.gameName); save();
        return send(res, 200, { ok: true });
      }
      const name = String(b.name || '').trim().slice(0, 60);
      if (!name) return err(res, '請輸入首領名稱');
      if (db.bosses.some(x => x.name === name && x.id !== b.id)) return err(res, '這個首領已經建立過了');
      const respawnHours = b.respawnHours !== undefined && b.respawnHours !== '' ? Math.max(0, Number(b.respawnHours) || 0) : undefined;
      if (b.id) {
        const bo = db.bosses.find(x => x.id === b.id);
        if (!bo) return err(res, '找不到首領');
        if (bo.name !== name) { log(`${me.gameName} 把首領「${bo.name}」改名為「${name}」。`, me.gameName); db.auctions.forEach(a => { if (a.bossId === bo.id || a.bossName === bo.name) { a.bossId = bo.id; a.bossName = name; } }); }
        bo.name = name;
        if (respawnHours !== undefined) bo.respawnHours = respawnHours;
      } else {
        db.bosses.unshift({ id: id(), name, respawnHours: respawnHours || 0, lastKilledAt: null, kills: [], createdBy: me.id, createdAt: now() });
        log(`${me.gameName} 新增首領「${name}」。`, me.gameName);
      }
      save(); return send(res, 200, { ok: true });
    }
    // 首領追蹤：記錄擊殺時間、設定重生間隔（幹部與管理員）
    if (p === '/api/boss/kill') {
      if (!cadreCan(me, 'manageBosses')) return err(res, '最高管理員沒有開放幹部記錄擊殺');
      const bo = db.bosses.find(x => x.id === b.id);
      if (!bo) return err(res, '找不到首領');
      if (b.respawnHours !== undefined && b.respawnHours !== '') bo.respawnHours = Math.max(0, Number(b.respawnHours) || 0);
      const at = b.at && !isNaN(Date.parse(b.at)) ? new Date(b.at).toISOString() : now();
      bo.lastKilledAt = at;
      bo.kills = bo.kills || [];
      bo.kills.unshift({ at, by: me.id, byName: me.gameName });
      bo.kills = bo.kills.slice(0, 100);
      log(`${me.gameName} 記錄擊殺首領「${bo.name}」${bo.respawnHours ? `，重生間隔 ${bo.respawnHours} 小時` : ''}。`, me.gameName);
      save(); return send(res, 200, { ok: true, lastKilledAt: at, respawnHours: bo.respawnHours });
    }
    // 撤銷自己的出價（競拍中）
    if (p === '/api/bid/withdraw') {
      autoClose();
      const a = db.auctions.find(x => x.id === b.auctionId);
      if (!a || a.status !== 'open') return err(res, '競標已結束，無法撤銷出價');
      if (!a.bids.some(x => x.userId === me.id)) return err(res, '你還沒有對這件出價');
      a.bids = a.bids.filter(x => x.userId !== me.id);
      normalizeAuctionPrices(a, db.exchangeRate);
      if (a.bids.length) {
        const top = a.bids.reduce((m, x) => (x.amountBase || 0) > (m.amountBase || 0) ? x : m, a.bids[0]);
        a.highestBidderId = top.userId; setCurrent(a, top.amountBase, top.currency, top.amount);
      } else { a.highestBidderId = null; setCurrent(a, a.startPriceTian, '天幣', a.startPriceTian); }
      log(`${me.gameName} 撤銷對「${a.item}」的出價。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    // 快速開單：用自己之前的開單設定一鍵重送
    if (p === '/api/auction/quick') {
      if (!cadreCan(me, 'createAuction')) return err(res, '最高管理員沒有開放幹部開單');
      let t = db.orderTemplates.find(x => x.id === b.id && x.userId === me.id);
      if (!t && String(b.id || '').startsWith('auction:')) {
        const a = db.auctions.find(x => x.id === String(b.id).slice(8) && x.createdBy === me.id);
        if (a) t = { item: a.item, currency: a.currency, mode: a.mode, location: a.location, locationName: a.locationName, startPrice: a.startPrice, startPriceTian: a.startPriceTian, startPriceYuan: a.startPriceYuan, rate: a.rate, minIncrement: a.minIncrement, dividendIds: a.dividendIds || [], bossId: a.bossId || null, bossName: a.bossName || '', timing: a.status === 'inventory' ? 'stock' : 'now' };
      }
      if (!t) return err(res, '找不到這筆開單紀錄');
      const stock = t.timing === 'stock';
      const fields = { item: t.item, currency: CUR.includes(t.currency) ? t.currency : '天幣', mode: t.mode === 'fixed' ? 'fixed' : 'bid', location: t.location || 'holder', locationName: t.locationName || '', startPrice: t.startPriceTian ?? t.startPrice ?? 0, startPriceTian: t.startPriceTian, startPriceYuan: t.startPriceYuan, rate: t.rate, minIncrement: t.minIncrement || 100, stockAfterJoin: stock, dividendIds: [me.id], bossId: t.bossId || null, bossName: t.bossName || '', note: t.note || '' };
      const na = { id: id(), ...fields, dividendIds: [me.id], dividendLog: [{ id: me.id, at: now() }], currentPrice: fields.startPrice, highestBidderId: null, winnerId: null, status: 'open', phase: 'join', joinEndsAt: new Date(Date.now() + Math.max(1, Number((db.settings||{}).bidMinutes) || 5) * 60000).toISOString(), bidEndsAt: null, endsAt: null, delivery: null, bids: [], createdAt: now(), createdBy: me.id };
      ensureCreatorParticipant(na);
      normalizeAuctionPrices(na, db.exchangeRate);
      setCurrent(na, na.startPriceTian, '天幣', na.startPriceTian);
      db.auctions.unshift(na);
      discordNotify(`🔥 新開單：「${fields.item}」\n開單者：${me.gameName}\n${fields.mode === 'fixed' ? '固定金額' : '起標'}：${na.startPriceTian} 天幣／${na.startPriceYuan} 元寶\n👉 點我進火焰分寶：https://guild-website-onc0.onrender.com/`); log(`${me.gameName} 快速開單「${fields.item}」，${fields.mode === 'fixed' ? '固定金額' : '起標'} ${na.startPriceTian} 天幣／${na.startPriceYuan} 元寶。`, me.gameName);
      save(); return send(res, 200, { ok: true, stock });
    }
    // 從庫存開標
    if (p === '/api/auction/open') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部開標');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || a.status !== 'inventory') return err(res, '這件不在庫存');
      a.status = 'open'; a.phase = 'bid'; a.stockAfterJoin = false;
      a.bidEndsAt = new Date(Date.now() + Math.max(1, Number((db.settings||{}).periodMinutes) || 5) * 60000).toISOString(); a.endsAt = a.bidEndsAt;
      if (!a.createdBy) a.createdBy = me.id;
      ensureCreatorParticipant(a);
      normalizeAuctionPrices(a, db.exchangeRate); if (!a.bids.length) setCurrent(a, a.startPriceTian, '天幣', a.startPriceTian);
      discordNotify(`🔥 開始競標：「${a.item}」\n起標：${a.startPriceTian} 天幣／${a.startPriceYuan} 元寶\n👉 點我進火焰分寶：https://guild-website-onc0.onrender.com/`); log(`${me.gameName} 開始競標庫存「${a.item}」。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    // 停止出價，進入待結算
    if (p === '/api/auction/end') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || a.status !== 'open') return err(res, '競標不在進行中');
      a.status = 'pending_settle';
      log(`${me.gameName} 停止「${a.item}」出價，進入待結算。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    // 結算（待結算或進行中都可直接結）
    if (p === '/api/auction/edit-price') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到競標');
      const amt = Math.max(0, Number(b.amount) || 0); if (!amt) return err(res, '請填成交金額');
      const cur = CUR.includes(b.currency) ? b.currency : '元寶';
      a.winnerCurrency = cur; a.winnerAmount = amt;
      setCurrent(a, toBase(amt, cur, a.rate || 100), cur, amt);
      if (a.bids.length) { const wb = a.bids.reduce((m, x) => (!m || (x.amountBase || 0) > (m.amountBase || 0)) ? x : m, null); if (wb) { wb.amount = amt; wb.currency = cur; wb.amountBase = round2(toBase(amt, cur, a.rate || 100)); } }
      log(`${me.gameName} 修改「${a.item}」成交金額為 ${amt} ${cur}。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/revoke-winner') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || a.status !== 'pending_settle') return err(res, '這件不在待結算');
      a.highestBidderId = null; a.winnerId = null; a.bids = []; a.status = 'open'; a.phase = 'bid';
      a.bidEndsAt = new Date(Date.now() + Math.max(1, Number((db.settings||{}).periodMinutes) || 5) * 60000).toISOString(); a.endsAt = a.bidEndsAt;
      setCurrent(a, a.startPriceTian, '天幣', a.startPriceTian);
      log(`${me.gameName} 撤銷「${a.item}」得標者，退回競拍。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/add-participant') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      const u = db.users.find(x => x.id === b.userId && x.status === 'approved');
      if (!a || !u) return err(res, '找不到競標或成員');
      a.dividendIds = a.dividendIds || []; a.dividendLog = a.dividendLog || [];
      if (a.createdBy === u.id) a.creatorOptOut = false;
      if (!a.dividendIds.includes(u.id)) { a.dividendIds.push(u.id); a.dividendLog.push({ id: u.id, at: now() }); }
      log(`${me.gameName} 補登記 ${u.gameName} 參與「${a.item}」分紅。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/note') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到競標');
      a.note = String(b.note || '').slice(0, 200);
      log(`${me.gameName} 更新「${a.item}」備註。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/batch-close') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部結標');
      const hasWinnerFilter = Object.prototype.hasOwnProperty.call(b, 'winnerId');
      let n = 0, deductedTotal = {}, shortfallTotal = {};
      for (const a of db.auctions) {
        const winnerId = a.winnerId || a.highestBidderId || '';
        if (a.status !== 'pending_settle' || a.location !== 'warehouse') continue;
        if (hasWinnerFilter && winnerId !== String(b.winnerId || '')) continue;
        const r = settle(a, { batch: true }); n++;
        if (r) {
          deductedTotal[r.currency] = (deductedTotal[r.currency] || 0) + r.deducted;
          shortfallTotal[r.currency] = (shortfallTotal[r.currency] || 0) + r.shortfall;
        }
      }
      const shortText = CUR.filter(c => shortfallTotal[c]).map(c => `${shortfallTotal[c]} ${c}`).join('、');
      log(`${me.gameName} 批次結帳 ${n} 件（只結已繳倉庫單，能扣錢包就扣${shortText ? `，不足 ${shortText} 直接分配` : ''}）。`, me.gameName); save();
      return send(res, 200, { ok: true, count: n, deductedTotal, shortfallTotal });
    }
    if (p === '/api/auction/location') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到競標');
      if (!['warehouse', 'holder', 'given'].includes(b.location)) return err(res, '道具狀態不正確');
      const locationName = b.location === 'given' ? String(b.locationName || '').trim().slice(0, 60) : '';
      if (b.location === 'given' && !locationName) return err(res, '請填道具給了誰');
      a.location = b.location; a.locationName = locationName;
      const locText = a.location === 'warehouse' ? '已繳倉庫' : a.location === 'given' ? `道具給 ${locationName} 了` : '在我身上';
      log(`${me.gameName} 更新「${a.item}」備註狀態為「${locText}」。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/warehouse') {
      const ids = Array.isArray(b.ids) && b.ids.length ? b.ids : [b.id];
      const list = ids.map(x => db.auctions.find(a => a.id === x));
      if (list.some(a => !a)) return err(res, '找不到競標');
      for (const a of list) {
        const holderMe = a.location === 'given' ? String(a.locationName || '').trim() === String(me.gameName || '').trim() : a.createdBy === me.id;
        if (!holderMe && !cadreCan(me, 'settleAuction')) return err(res, '只能勾自己的單，幹部以上可代勾所有人的單');
      }
      list.forEach(a => { a.location = 'warehouse'; a.locationName = ''; log(`「${a.item}」已補繳倉庫。`, me.gameName); });
      save(); return send(res, 200, { ok: true, count: list.length });
    }
    if (p === '/api/auction/reopen') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || a.status !== 'pending_settle') return err(res, '這件不在待結算');
      a.status = 'open'; a.phase = 'bid';
      a.bidEndsAt = new Date(Date.now() + Math.max(1, Number((db.settings||{}).periodMinutes) || 5) * 60000).toISOString(); a.endsAt = a.bidEndsAt;
      log(`${me.gameName} 把「${a.item}」退回競拍。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/close') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部結標');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到競標');
      if (a.location !== 'warehouse') return err(res, a.location === 'given' ? `道具給 ${a.locationName || 'XXX'} 了，尚未繳交倉庫，無法結標` : '道具尚未繳交倉庫（備註仍為「在我身上」），無法結標');
      settle(a); save(); return send(res, 200, { ok: true });
    }
    // 待繳交：標記已繳交物品給得標者
    if (p === '/api/auction/deliver') {
      if (!cadreCan(me, 'settleAuction')) return err(res, '最高管理員沒有開放幹部做這個操作');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a || a.delivery !== 'pending') return err(res, '這件不在待繳交');
      a.delivery = 'delivered'; a.deliveredAt = now();
      log(`「${a.item}」已繳交給 ${nameOf(a.winnerId)}。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/delete') {
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到這件競標，可能已被刪除');
      const settled = a.status === 'closed';
      if (settled && !isAdmin(me)) return err(res, '已結標分紅完成的競標只有會長可以刪除');
      if (!settled && !cadreCan(me, 'deleteAuction')) return err(res, '最高管理員沒有開放幹部刪除競標');
      db.auctions = db.auctions.filter(x => x.id !== b.id);
      log(`${me.gameName} 刪除競標「${a.item}」（狀態：${a.status}${a.delivery==='pending'?'／待繳交':''}，出價 ${a.bids.length} 筆一併刪除${settled?'，已結標分紅紀錄受影響':''}）。`, me.gameName);
      save(); return send(res, 200, { ok: true });
    }

    // ---- 出席紀錄（只有最高管理員可以記錄／更改） ----
    if (p === '/api/attendance/record') {
      if (featureOff(res, 'attendance')) return;
      if (!isAdmin(me)) return err(res, '只有最高管理員可以記錄出席');
      const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : new Date().toISOString().slice(0, 10);
      const records = Array.isArray(b.records) ? b.records : [{ userId: b.userId, present: b.present }];
      let count = 0;
      records.forEach(r => {
        const u = userById(r.userId);
        if (!u || u.status !== 'approved') return;
        const exist = db.attendance.find(a => a.date === date && a.userId === r.userId);
        if (exist) { exist.present = !!r.present; exist.note = r.note || exist.note || ''; }
        else db.attendance.unshift({ id: id(), date, userId: r.userId, present: !!r.present, note: r.note || '', recordedBy: me.id, at: now() });
        count++;
      });
      log(`${me.gameName} 記錄 ${date} 出席 ${count} 人。`, me.gameName); save();
      return send(res, 200, { ok: true, count });
    }
    // ---- 掉寶追蹤（幹部／管理員記錄） ----
    if (p === '/api/drop/save') {
      if (featureOff(res, 'drops')) return;
      if (!cadreCan(me, 'manageDrops')) return err(res, '最高管理員沒有開放幹部記錄掉寶');
      if (b.id) {
        const d = db.drops.find(x => x.id === b.id);
        if (!d) return err(res, '找不到掉寶紀錄');
        if (['inventory', 'auctioned', 'distributed'].includes(b.status)) d.status = b.status;
        if (b.note !== undefined) d.note = b.note;
        log(`${me.gameName} 更新掉寶「${d.item}」狀態。`, me.gameName);
      } else {
        if (!b.item) return err(res, '請填掉寶物品名稱');
        db.drops.unshift({ id: id(), item: String(b.item).slice(0, 60), location: b.location || '', foundById: b.foundById || me.id, at: b.at || now(), note: b.note || '', status: 'inventory', createdBy: me.id });
        log(`${me.gameName} 記錄掉寶「${b.item}」${b.location ? '（' + b.location + '）' : ''}，放入血盟庫存。`, me.gameName);
      }
      save(); return send(res, 200, { ok: true });
    }

    if (p === '/api/drop/delete') {
      if (!cadreCan(me, 'manageDrops')) return err(res, '最高管理員沒有開放幹部刪除庫存');
      const d = db.drops.find(x => x.id === b.id);
      if (!d) return err(res, '找不到這件庫存');
      db.drops = db.drops.filter(x => x.id !== b.id);
      log(`${me.gameName} 刪除庫存「${d.item}」。`, me.gameName); save(); return send(res, 200, { ok: true });
    }
    // 領取／入帳審核
    if (p === '/api/request/review') {
      const r = db.requests.find(x => x.id === b.id);
      if (!r || r.status !== 'pending') return err(res, '申請不存在或已審核');
      const u = userById(r.userId);
      if (!u) return err(res, '找不到申請成員');
      if (!isAdmin(me) && !(me.role === 'cadre' && r.reviewerId === me.id && cadreCan(me, r.kind === 'withdraw' ? 'reviewWithdraw' : 'reviewDeposit'))) return err(res, '只有會長或被指定的幹部可以審核這筆申請');
      if (b.approve) {
        if (r.kind === 'withdraw') {
          if (!r.frozen) {
            if (u.balance[r.currency] < r.amount) return err(res, `${u.gameName} 餘額不足，無法核准領取`);
            adjust(u.id, r.currency, -r.amount);
          }
          addLedger(u.id, r.currency, -r.amount, '領取分紅', r.note);
        } else {
          adjust(u.id, r.currency, r.amount);
          addLedger(u.id, r.currency, r.amount, '申請入帳', r.note);
        }
        r.status = 'approved';
      } else { r.status = 'rejected'; if (r.frozen) adjust(u.id, r.currency, r.amount); }
      r.reviewedBy = me.id; r.reviewedAt = now();
      log(`${me.gameName} ${b.approve ? '通過' : '拒絕'} ${u.gameName} 的${r.kind === 'withdraw' ? '領取分紅' : '入帳'}申請 ${r.amount} ${r.currency}。`, me.gameName);
      save(); return send(res, 200, { ok: true });
    }
    // ---- 以下只有最高管理員 ----
    if (!isAdmin(me)) return err(res, '只有最高管理員（會長）可以做這個操作');

    // 人員審核
    if (p === '/api/member/review') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      u.status = b.approve ? 'approved' : 'rejected';
      log(`會長${b.approve ? '通過' : '拒絕'} ${u.gameName} 的申請。`, me.gameName); save();
      if (b.approve && u.email) sendBuyerEmail(u.email, '【火焰分寶】您的帳號已開通，可以使用了', activatedLetter(db.guild.name, u.username, false)).catch(() => {});
      return send(res, 200, { ok: true });
    }
    // 成員管理／權限管理／成員帳戶
    if (p === '/api/member/save') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      if (b.gameName) u.gameName = b.gameName;
      if (['admin', 'cadre', 'member'].includes(b.role) && b.role !== u.role) {
        if (b.role === 'admin' && u.id !== me.id) {
          // 移交會長：對方成為會長，自己降為一般成員
          u.role = 'admin'; u.status = 'approved'; me.role = 'member'; db.guild.leader = u.gameName;
          log(`${me.gameName} 將會長移交給 ${u.gameName}，自己降為一般成員。`, me.gameName);
        } else if (u.id === me.id && b.role !== 'admin' && !db.users.some(x => x.id !== me.id && x.role === 'admin')) {
          return err(res, '你是唯一的會長，請先把會長移交給其他成員');
        } else {
          log(`會長將 ${u.gameName} 的職位改為 ${{ admin: '會長', cadre: '幹部', member: '會員' }[b.role]}。`, me.gameName);
          u.role = b.role;
        }
      }
      if (['approved', 'pending', 'disabled', 'rejected'].includes(b.status)) u.status = b.status;
      CUR.forEach(c => { if (b.balance && b.balance[c] !== undefined) u.balance[c] = Math.floor(Number(b.balance[c]) || 0); });
      log(`會長編輯成員 ${u.gameName}。`, me.gameName); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/member/reset-approve') {
      const r = (root.resetRequests || []).find(x => x.id === b.id && x.guildId === db.id && x.status === 'pending' && !x.isLeader);
      if (!r) return err(res, '找不到這筆重設申請');
      if (b.approve === false) { r.status = 'rejected'; save(); return send(res, 200, { ok: true, message: '已拒絕 ' + r.gameName + ' 的密碼重設申請' }); }
      const out = await approveResetRequest(r);
      if (!out.ok) return err(res, out.error);
      log(`會長核准 ${r.gameName} 的密碼重設申請。`, me.gameName); save();
      return send(res, 200, { ok: true, message: out.emailSent ? `已重設 ${r.gameName} 的密碼，臨時密碼已寄到他的信箱 ${out.email}。` : `已重設 ${r.gameName} 的密碼，臨時密碼是 ${out.tempPassword}，通知信寄送失敗，請自己告訴他。` });
    }
    if (p === '/api/member/reset-password') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      if (!b.password || b.password.length < 6) return err(res, '新密碼至少 6 個字');
      setPw(u, b.password); u.mustChangePassword = true; dropSessions(db.id, u.id);
      log(`會長重設 ${u.gameName} 的密碼。`, me.gameName); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/member/delete') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      if (u.role === 'admin') return err(res, '會長無法被剔除');
      CUR.forEach(c => { if (u.balance[c]) { adjust('vault', c, u.balance[c]); addLedger('vault', c, u.balance[c], '成員除名', u.gameName + ' 餘額退回金庫'); } });
      db.users = db.users.filter(x => x.id !== b.id); dropSessions(db.id, u.id);
      log(`會長刪除成員 ${u.gameName}。`, me.gameName); save(); return send(res, 200, { ok: true });
    }
    // 血盟設置
    if (p === '/api/guild/save') {
      if (b.name && root.guilds.some(g => g.id !== db.id && g.guild.name === String(b.name).trim())) return err(res, '這個血盟名稱已被其他血盟使用');
      ['name', 'leader', 'game'].forEach(k => { if (b[k]) db.guild[k] = String(b[k]).trim().slice(0, 30); });
      if (b.exchangeRate !== undefined && b.exchangeRate !== '') {
        const r = Number(b.exchangeRate);
        if (!(r > 0)) return err(res, '匯率要填大於 0 的數字（1 元寶換多少天幣）');
        db.exchangeRate = r;
      }
      if (b.settings && typeof b.settings === 'object') {
        const st = db.settings, bs = b.settings;
        if (bs.announcement !== undefined) st.announcement = String(bs.announcement).slice(0, 500);
        ['bidMinutes', 'periodMinutes'].forEach(k => { if (bs[k] !== undefined) st[k] = Math.min(1440, Math.max(1, Math.floor(Number(bs[k]) || 5))); });
        if (bs.bidStep !== undefined) st.bidStep = Math.max(1, Math.floor(Number(bs.bidStep) || 100));
        if (bs.joinOnlyBid !== undefined) st.joinOnlyBid = !!bs.joinOnlyBid;
        if (bs.fundRate !== undefined) st.fundRate = Math.min(100, Math.max(0, Number(bs.fundRate) || 0));
        if (bs.fixedManual !== undefined) st.fixedManual = !!bs.fixedManual;
        if (CUR.includes(bs.baseCurrency)) st.baseCurrency = bs.baseCurrency;
        if (Array.isArray(bs.customCurrencies)) st.customCurrencies = bs.customCurrencies.map(x => String(x).slice(0, 10)).filter(Boolean).slice(0, 10);
        if (bs.currencyOn && typeof bs.currencyOn === 'object') CUR.forEach(c => { if (bs.currencyOn[c] !== undefined) st.currencyOn[c] = !!bs.currencyOn[c]; });
        if (bs.discordWebhook !== undefined) st.discordWebhook = String(bs.discordWebhook).trim().slice(0, 300);
        [['orgLabel','血盟'],['currency1Label','天幣'],['currency2Label','元寶']].forEach(([k,def])=>{ if (bs[k] !== undefined) st[k] = String(bs[k]).trim().slice(0,10) || def; });
      }
      log('會長更新血盟資料。', me.gameName); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/guild/discord-test') {
      const url = db.settings.discordWebhook;
      if (!url || !/^https:\/\/discord(app)?\.com\/api\/webhooks\//.test(url)) return err(res, '請先儲存正確的 Discord Webhook URL');
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: `🔥 火焰分寶測試通知：${db.guild.name} 的 Discord 通知已連通。` }) });
        if (!r.ok) return err(res, 'Discord 回覆失敗（' + r.status + '），請檢查 Webhook URL');
      } catch (e) { return err(res, '連不上 Discord，請檢查 Webhook URL'); }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/guild/reset') {
      if (String(b.confirmName || '') !== db.guild.name) return err(res, '請輸入正確的血盟名稱確認歸零');
      db.vault = { '天幣': 0, '元寶': 0 };
      db.users.forEach(u => { u.balance = { '天幣': 0, '元寶': 0 }; });
      db.auctions = []; db.ledger = []; db.requests = []; db.listings = []; db.drops = []; db.attendance = []; db.history = [];
      log(`會長執行血盟歸零：金庫、成員餘額、競標與交易紀錄已清空，保留血盟、成員名單與設定。`, me.gameName);
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/announcement/save') {
      if (!b.title) return err(res, '請填公告標題');
      if (b.id) { const a = db.announcements.find(x => x.id === b.id); if (a) Object.assign(a, { title: b.title, body: b.body || '' }); }
      else db.announcements.unshift({ id: id(), title: b.title, body: b.body || '', at: now() });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/announcement/delete') { db.announcements = db.announcements.filter(x => x.id !== b.id); save(); return send(res, 200, { ok: true }); }
    // 手動記帳
    if (p === '/api/ledger/add') {
      if (!CUR.includes(b.currency)) return err(res, '幣別錯誤');
      const amount = Math.floor(Number(b.amount));
      if (!amount) return err(res, '請填金額（可填負數扣款）');
      adjust(b.memberId, b.currency, amount);
      addLedger(b.memberId, b.currency, amount, b.type || '手動記帳', b.note || '');
      log(`會長記帳：${nameOf(b.memberId)} ${amount > 0 ? '+' : ''}${amount} ${b.currency}（${b.note || ''}）`, me.gameName);
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/ledger/delete') {
      const l = db.ledger.find(x => x.id === b.id);
      if (l) { adjust(l.memberId, l.currency, -l.amount); db.ledger = db.ledger.filter(x => x.id !== b.id); }
      save(); return send(res, 200, { ok: true });
    }
    // 物品定價（參考價）
    if (p === '/api/price/save') {
      if (featureOff(res, 'pricing')) return;
      if (b.id && b.delete) { db.itemPrices = db.itemPrices.filter(x => x.id !== b.id); save(); return send(res, 200, { ok: true }); }
      const price = posInt(b.price);
      if (!b.item || !CUR.includes(b.currency) || !price) return err(res, '請填物品名稱、幣別和參考價');
      const exist = db.itemPrices.find(x => x.item === b.item && x.currency === b.currency);
      if (exist) Object.assign(exist, { price, note: b.note || '', updatedAt: now() });
      else db.itemPrices.unshift({ id: id(), item: String(b.item).slice(0, 60), currency: b.currency, price, note: b.note || '', updatedAt: now() });
      log(`會長設定「${b.item}」參考價 ${price} ${b.currency}。`, me.gameName); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/attendance/delete') {
      db.attendance = db.attendance.filter(x => x.id !== b.id); save(); return send(res, 200, { ok: true });
    }
    // 基金分配：血盟金庫平均分配給指定成員
    if (p === '/api/fund/manual') {
      if (featureOff(res, 'fund')) return;
      if (!CUR.includes(b.currency)) return err(res, '幣別錯誤');
      const entries = Object.entries(b.amounts || {}).map(([uid, amt]) => [uid, Math.floor(Number(amt) || 0)])
        .filter(([uid, amt]) => amt > 0 && userById(uid) && userById(uid).status === 'approved');
      if (!entries.length) return err(res, '請至少填一位成員的撥款金額');
      const sum = entries.reduce((a, [, amt]) => a + amt, 0);
      if (db.vault[b.currency] < sum) return err(res, `血盟金庫不足，只有 ${db.vault[b.currency]} ${b.currency}，這次要撥 ${sum}`);
      adjust('vault', b.currency, -sum);
      addLedger('vault', b.currency, -sum, '基金分配', b.note || '手動撥款');
      entries.forEach(([uid, amt]) => { adjust(uid, b.currency, amt); addLedger(uid, b.currency, amt, '基金分配', b.note || '手動撥款'); });
      log(`會長手動撥款基金 ${sum} ${b.currency} 給 ${entries.length} 位成員。`, me.gameName);
      save(); return send(res, 200, { ok: true, total: sum, count: entries.length });
    }
    if (p === '/api/fund/distribute') {
      if (featureOff(res, 'fund')) return;
      const total = posInt(b.total);
      if (!CUR.includes(b.currency) || !total) return err(res, '請選擇幣別並填分配總額');
      let targets = (Array.isArray(b.memberIds) && b.memberIds.length ? b.memberIds : db.users.filter(u => u.status === 'approved').map(u => u.id))
        .filter(uid => userById(uid) && userById(uid).status === 'approved');
      if (!targets.length) return err(res, '沒有可分配的成員');
      if (db.vault[b.currency] < total) return err(res, `血盟金庫不足，只有 ${db.vault[b.currency]} ${b.currency}`);
      const share = Math.floor(total / targets.length);
      if (!share) return err(res, '分配總額太少，每人分不到 1');
      const used = share * targets.length;
      adjust('vault', b.currency, -used);
      addLedger('vault', b.currency, -used, '基金分配', b.note || '');
      targets.forEach(uid => { adjust(uid, b.currency, share); addLedger(uid, b.currency, share, '基金分配', b.note || ''); });
      log(`會長基金分配：金庫 ${used} ${b.currency} 平均分給 ${targets.length} 人，每人 ${share} ${b.currency}。`, me.gameName);
      save(); return send(res, 200, { ok: true, share, count: targets.length });
    }
    // 功能權限：幹部可以做的事情 + 全血盟功能開關（只有最高管理員）
    if (p === '/api/features/save') {
      FEATURES.forEach(f => { if (typeof b[f] === 'boolean') db.features[f] = b[f]; });
      if (b.cadrePerms && typeof b.cadrePerms === 'object') {
        db.cadrePerms = db.cadrePerms || {};
        CADRE_PERMS.forEach(f => { if (typeof b.cadrePerms[f] === 'boolean') db.cadrePerms[f] = b.cadrePerms[f]; });
      }
      if (b.visibility && typeof b.visibility === 'object') {
        db.visibility = db.visibility || {};
        VISIBILITY_KEYS.forEach(f => { if (['admin', 'cadre', 'member'].includes(b.visibility[f])) db.visibility[f] = b.visibility[f]; });
      }
      log('最高管理員更新功能權限。', me.gameName); save(); return send(res, 200, { ok: true });
    }
    // 新增幹部：把已通過的成員設為幹部
    if (p === '/api/cadre/add') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      if (u.role === 'admin') return err(res, '他已經是最高管理員');
      if (u.status !== 'approved') return err(res, '要先審核通過，才能設為幹部');
      u.role = 'cadre';
      log(`最高管理員新增幹部 ${u.gameName}。`, me.gameName); save(); return send(res, 200, { ok: true });
    }
    // 取消幹部：降回一般成員
    if (p === '/api/cadre/remove') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      if (u.role !== 'cadre') return err(res, '他不是幹部');
      u.role = 'member';
      log(`最高管理員取消 ${u.gameName} 的幹部身分。`, me.gameName); save(); return send(res, 200, { ok: true });
    }
    return err(res, '未知操作');
  } catch (e) { console.error(e); return err(res, '伺服器錯誤，請稍後再試'); }
});
process.on('SIGTERM', async () => { clearTimeout(saveTimer); if (DATABASE_URL) await writeToDb(); process.exit(0); });
initStorage().then(() => server.listen(PORT, () => console.log(`血盟網站已啟動，連接埠 ${PORT}`)));
