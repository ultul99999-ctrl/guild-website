// 沒有坎可以過 公會帳務網站（原創設計，無外部套件，Node.js 內建功能）
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const CUR = ['天幣', '元寶'];
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();

let db;
function defaultDb() {
  return {
    guild: { name: '沒有坎可以過', leader: '坎離', game: '天堂經典服' },
    vault: { '天幣': 0, '元寶': 0 },
    users: [], auctions: [], ledger: [], history: [], announcements: [], sessions: {}
  };
}
function load() {
  try { db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { db = defaultDb(); save(); }
}
function save() {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
load();

function hashPw(pw, salt) { return crypto.scryptSync(pw, salt, 64).toString('hex'); }
function setPw(user, pw) { user.salt = crypto.randomBytes(16).toString('hex'); user.passHash = hashPw(pw, user.salt); }
function checkPw(user, pw) {
  const h = Buffer.from(hashPw(pw, user.salt), 'hex');
  const s = Buffer.from(user.passHash, 'hex');
  return h.length === s.length && crypto.timingSafeEqual(h, s);
}
function log(text) { db.history.unshift({ id: id(), at: now(), text }); db.history = db.history.slice(0, 500); }
function userById(uid) { return db.users.find(u => u.id === uid); }
function nameOf(uid) { const u = userById(uid); return u ? u.gameName : (uid === 'vault' ? '公會金庫' : '未知成員'); }
function addLedger(memberId, currency, amount, type, note) {
  db.ledger.unshift({ id: id(), at: now(), memberId, currency, amount, type, note: note || '' });
}
function adjust(memberId, currency, amount) {
  if (memberId === 'vault') db.vault[currency] += amount;
  else { const u = userById(memberId); if (u) u.balance[currency] += amount; }
}

// 結標：得標者扣款，平均分紅，餘數進公會金庫
function settle(a) {
  if (a.status !== 'open') return;
  a.status = 'closed'; a.settledAt = now();
  if (!a.highestBidderId) { log(`競標「${a.item}」無人出價，流標。`); return; }
  a.winnerId = a.highestBidderId;
  const price = a.currentPrice, cur = a.currency;
  adjust(a.winnerId, cur, -price);
  addLedger(a.winnerId, cur, -price, '競標得標', a.item);
  let targets = (a.dividendIds && a.dividendIds.length ? a.dividendIds : db.users.filter(u => u.status === 'approved').map(u => u.id))
    .filter(uid => userById(uid) && userById(uid).status === 'approved');
  if (!targets.length) targets = [a.winnerId];
  const share = Math.floor(price / targets.length);
  const remainder = price - share * targets.length;
  targets.forEach(uid => { adjust(uid, cur, share); addLedger(uid, cur, share, '競標分紅', a.item); });
  if (remainder) { adjust('vault', cur, remainder); addLedger('vault', cur, remainder, '分紅餘數', a.item); }
  log(`競標「${a.item}」結標：${nameOf(a.winnerId)} 以 ${price} ${cur} 得標，${targets.length} 人各分 ${share} ${cur}，餘數 ${remainder} ${cur} 入公會金庫。`);
}
function autoClose() {
  let changed = false;
  db.auctions.forEach(a => { if (a.status === 'open' && a.endsAt && Date.now() >= Date.parse(a.endsAt)) { settle(a); changed = true; } });
  if (changed) save();
}
setInterval(autoClose, 15000);

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => { const [k, ...v] = p.trim().split('='); if (k) out[k] = decodeURIComponent(v.join('=')); });
  return out;
}
function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const key = crypto.createHash('sha256').update(token).digest('hex');
  const s = db.sessions[key];
  if (!s || s.expires < Date.now()) return null;
  const u = userById(s.userId);
  return u && u.status === 'approved' ? u : null;
}
function publicState(me) {
  autoClose();
  const logged = !!me;
  return {
    guild: db.guild, vault: db.vault, currencies: CUR,
    hasAdmin: db.users.some(u => u.role === 'admin'),
    me: me ? { id: me.id, gameName: me.gameName, username: me.username, role: me.role, balance: me.balance } : null,
    members: db.users.filter(u => u.status === 'approved' || (me && me.role === 'admin'))
      .map(u => ({ id: u.id, gameName: u.gameName, username: me && me.role === 'admin' ? u.username : undefined, role: u.role, status: u.status, balance: logged ? u.balance : undefined })),
    auctions: db.auctions.map(a => ({ ...a, highestBidderName: a.highestBidderId ? nameOf(a.highestBidderId) : null, winnerName: a.winnerId ? nameOf(a.winnerId) : null, bids: a.bids.map(b => ({ ...b, name: nameOf(b.userId) })) })),
    ledger: logged ? db.ledger.map(l => ({ ...l, memberName: nameOf(l.memberId) })) : [],
    history: logged ? db.history : [],
    announcements: db.announcements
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
const isAdmin = u => u && u.role === 'admin';
const isCadre = u => u && (u.role === 'admin' || u.role === 'cadre');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const me = currentUser(req);

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, publicState(me));
  if (req.method !== 'POST') return err(res, '找不到頁面');
  const b = await readBody(req);
  const p = url.pathname;

  try {
    if (p === '/api/setup-admin') {
      if (db.users.some(u => u.role === 'admin')) return err(res, '管理員帳號已建立');
      if (!b.username || !b.password || b.password.length < 6) return err(res, '請填帳號，密碼至少 6 個字');
      const u = { id: id(), gameName: b.gameName || '坎離', username: b.username, role: 'admin', status: 'approved', balance: { '天幣': 0, '元寶': 0 }, createdAt: now() };
      setPw(u, b.password); db.users.push(u); log(`最高管理員 ${u.gameName} 建立帳號。`); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/register') {
      if (!b.gameName || !b.username || !b.password || b.password.length < 6) return err(res, '請填遊戲名稱、帳號，密碼至少 6 個字');
      if (db.users.some(u => u.username === b.username)) return err(res, '這個帳號已被使用');
      const u = { id: id(), gameName: b.gameName, username: b.username, role: 'member', status: 'pending', balance: { '天幣': 0, '元寶': 0 }, createdAt: now() };
      setPw(u, b.password); db.users.push(u); log(`${u.gameName} 申請加入公會，待審核。`); save();
      return send(res, 200, { ok: true, message: '申請已送出，請等會長審核通過後再登入。' });
    }
    if (p === '/api/login') {
      const u = db.users.find(x => x.username === b.username);
      if (!u || !checkPw(u, b.password || '')) return err(res, '帳號或密碼錯誤');
      if (u.status === 'pending') return err(res, '帳號待會長審核，通過後才能登入');
      if (u.status !== 'approved') return err(res, '帳號已被停用，請找會長');
      const token = crypto.randomBytes(32).toString('hex');
      db.sessions[crypto.createHash('sha256').update(token).digest('hex')] = { userId: u.id, expires: Date.now() + 30 * 864e5 };
      save();
      return send(res, 200, { ok: true }, { 'Set-Cookie': `sid=${token}; HttpOnly; Path=/; Max-Age=${30 * 86400}; SameSite=Lax` });
    }
    if (p === '/api/logout') {
      const token = parseCookies(req).sid;
      if (token) delete db.sessions[crypto.createHash('sha256').update(token).digest('hex')];
      save();
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; Path=/; Max-Age=0' });
    }

    if (!me) return err(res, '請先登入');

    // 競標出價（成員、幹部、管理員都可以）
    if (p === '/api/bid') {
      autoClose();
      const a = db.auctions.find(x => x.id === b.auctionId);
      if (!a || a.status !== 'open') return err(res, '競標已結束或不存在');
      const amount = Math.floor(Number(b.amount));
      const min = a.bids.length ? a.currentPrice + a.minIncrement : a.startPrice;
      if (!amount || amount < min) return err(res, `出價至少要 ${min} ${a.currency}`);
      a.currentPrice = amount; a.highestBidderId = me.id;
      a.bids.push({ userId: me.id, amount, at: now() });
      log(`${me.gameName} 對「${a.item}」出價 ${amount} ${a.currency}。`); save();
      return send(res, 200, { ok: true });
    }
    // 開標／編輯／結標／刪除（幹部與管理員）
    if (p === '/api/auction/save') {
      if (!isCadre(me)) return err(res, '只有幹部和會長可以開標');
      if (!b.item || !CUR.includes(b.currency)) return err(res, '請填物品名稱並選擇幣別');
      const fields = { item: b.item, currency: b.currency, startPrice: Math.max(0, Math.floor(Number(b.startPrice) || 0)), minIncrement: Math.max(1, Math.floor(Number(b.minIncrement) || 1)), endsAt: b.endsAt || null, dividendIds: Array.isArray(b.dividendIds) ? b.dividendIds : [], note: b.note || '' };
      if (b.id) {
        const a = db.auctions.find(x => x.id === b.id);
        if (!a) return err(res, '找不到競標');
        Object.assign(a, fields); log(`${me.gameName} 編輯競標「${a.item}」。`);
      } else {
        db.auctions.unshift({ id: id(), ...fields, currentPrice: fields.startPrice, highestBidderId: null, winnerId: null, status: 'open', bids: [], createdAt: now(), createdBy: me.id });
        log(`${me.gameName} 開標「${fields.item}」，起標 ${fields.startPrice} ${fields.currency}。`);
      }
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/close') {
      if (!isCadre(me)) return err(res, '只有幹部和會長可以結標');
      const a = db.auctions.find(x => x.id === b.id);
      if (!a) return err(res, '找不到競標');
      settle(a); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/auction/delete') {
      if (!isAdmin(me)) return err(res, '只有會長可以刪除競標');
      db.auctions = db.auctions.filter(x => x.id !== b.id); save(); return send(res, 200, { ok: true });
    }

    // 以下只有最高管理員
    if (!isAdmin(me)) return err(res, '只有最高管理員（會長）可以做這個操作');

    if (p === '/api/member/review') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      u.status = b.approve ? 'approved' : 'rejected';
      log(`會長${b.approve ? '通過' : '拒絕'} ${u.gameName} 的申請。`); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/member/save') {
      const u = userById(b.id); if (!u) return err(res, '找不到成員');
      if (b.gameName) u.gameName = b.gameName;
      if (['admin', 'cadre', 'member'].includes(b.role)) u.role = b.role;
      if (['approved', 'pending', 'disabled'].includes(b.status)) u.status = b.status;
      CUR.forEach(c => { if (b.balance && b.balance[c] !== undefined) u.balance[c] = Math.floor(Number(b.balance[c]) || 0); });
      log(`會長編輯成員 ${u.gameName}。`); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/guild/save') {
      ['name', 'leader', 'game'].forEach(k => { if (b[k]) db.guild[k] = b[k]; });
      log('會長更新公會資料。'); save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/announcement/save') {
      if (!b.title) return err(res, '請填公告標題');
      if (b.id) { const a = db.announcements.find(x => x.id === b.id); if (a) Object.assign(a, { title: b.title, body: b.body || '' }); }
      else db.announcements.unshift({ id: id(), title: b.title, body: b.body || '', at: now() });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/announcement/delete') { db.announcements = db.announcements.filter(x => x.id !== b.id); save(); return send(res, 200, { ok: true }); }
    if (p === '/api/ledger/add') {
      if (!CUR.includes(b.currency)) return err(res, '幣別錯誤');
      const amount = Math.floor(Number(b.amount));
      if (!amount) return err(res, '請填金額（可填負數扣款）');
      adjust(b.memberId, b.currency, amount);
      addLedger(b.memberId, b.currency, amount, b.type || '手動記帳', b.note || '');
      log(`會長記帳：${nameOf(b.memberId)} ${amount > 0 ? '+' : ''}${amount} ${b.currency}（${b.note || ''}）`);
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/ledger/delete') {
      const l = db.ledger.find(x => x.id === b.id);
      if (l) { adjust(l.memberId, l.currency, -l.amount); db.ledger = db.ledger.filter(x => x.id !== b.id); }
      save(); return send(res, 200, { ok: true });
    }
    return err(res, '未知操作');
  } catch (e) { console.error(e); return err(res, '伺服器錯誤，請稍後再試'); }
});
server.listen(PORT, () => console.log(`公會網站已啟動，連接埠 ${PORT}`));
