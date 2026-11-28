// Veri katmanı. Aynı arayüzün iki uygulaması var:
//  - LocalAdapter: demo modu (veriler sadece bu cihazda)
//  - FirebaseAdapter: canlı mod (herkes eş zamanlı)

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';

// ---------- ortak işaretçiler
const OP = '__op';
const localOps = {
  inc: (n) => ({ [OP]: 'inc', n }),
  union: (...v) => ({ [OP]: 'union', v }),
  remove: (...v) => ({ [OP]: 'remove', v }),
  del: () => ({ [OP]: 'del' }),
};

function isPlain(o) { return o && typeof o === 'object' && !Array.isArray(o) && !o[OP]; }

function applyMerge(target, src) {
  const out = { ...(target || {}) };
  for (const k in src) {
    const v = src[k];
    if (v && v[OP]) {
      const cur = out[k];
      if (v[OP] === 'inc') out[k] = (typeof cur === 'number' ? cur : 0) + v.n;
      else if (v[OP] === 'union') out[k] = [...new Set([...(Array.isArray(cur) ? cur : []), ...v.v])];
      else if (v[OP] === 'remove') out[k] = (Array.isArray(cur) ? cur : []).filter((x) => !v.v.includes(x));
      else if (v[OP] === 'del') delete out[k];
    } else if (isPlain(v)) out[k] = applyMerge(isPlain(out[k]) ? out[k] : {}, v);
    else out[k] = v;
  }
  return out;
}

function stripOps(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  return applyMerge({}, o);
}

function matchQuery(list, q = {}) {
  let r = list;
  for (const [f, op, val] of q.where || []) {
    r = r.filter((d) => {
      const x = d[f];
      switch (op) {
        case '==': return x === val;
        case '>=': return x >= val;
        case '<=': return x <= val;
        case '>': return x > val;
        case '<': return x < val;
        case 'array-contains': return Array.isArray(x) && x.includes(val);
        default: return true;
      }
    });
  }
  if (q.orderBy) {
    const [f, dir = 'asc'] = q.orderBy;
    r = [...r].sort((a, b) => (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * (dir === 'desc' ? -1 : 1));
  }
  if (q.limit) r = r.slice(0, q.limit);
  return r;
}

// ---------- DEMO
const LS_KEY = 'vakit-demo-db-v1';
export class LocalAdapter {
  constructor() {
    this.mode = 'demo';
    this.ops = localOps;
    this.watchers = new Set();
    try { this.db = JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { this.db = {}; }
    this.uid = 'demo-me';
  }
  persist() { try { localStorage.setItem(LS_KEY, JSON.stringify(this.db)); } catch { /* dolu */ } }
  notify() { this.persist(); for (const w of this.watchers) w(); }
  reset() { this.db = {}; this.persist(); }
  async onAuth(cb) { cb({ uid: this.uid, email: 'demo@vakit.app' }); }
  async pushToken() { return null; } // demo modunda bildirim yok
  async signOut() { this.reset(); location.reload(); }
  async getDoc(p) { return this.db[p] ? structuredClone(this.db[p]) : null; }
  async setDoc(p, data, merge = true) {
    this.db[p] = merge ? applyMerge(this.db[p], data) : stripOps(data);
    this.notify();
  }
  async deleteDoc(p) { delete this.db[p]; this.notify(); }
  async addDoc(col, data) {
    const id = Math.random().toString(36).slice(2, 12);
    this.db[`${col}/${id}`] = stripOps(data);
    this.notify();
    return id;
  }
  colList(col) {
    const pre = col + '/';
    return Object.keys(this.db)
      .filter((k) => k.startsWith(pre) && !k.slice(pre.length).includes('/'))
      .map((k) => ({ id: k.slice(pre.length), ...structuredClone(this.db[k]) }));
  }
  async queryCol(col, q) { return matchQuery(this.colList(col), q); }
  watchDoc(p, cb) {
    let last;
    const run = () => { const v = JSON.stringify(this.db[p] ?? null); if (v !== last) { last = v; cb(this.db[p] ? structuredClone(this.db[p]) : null); } };
    this.watchers.add(run); run();
    return () => this.watchers.delete(run);
  }
  watchCol(col, q, cb) {
    let last;
    const run = () => { const r = matchQuery(this.colList(col), q); const v = JSON.stringify(r); if (v !== last) { last = v; cb(r); } };
    this.watchers.add(run); run();
    return () => this.watchers.delete(run);
  }
}

// ---------- CANLI (Firebase)
export class FirebaseAdapter {
  constructor(cfg) { this.cfg = cfg; this.mode = 'live'; }
  async init() {
    const [{ initializeApp }, A, F] = await Promise.all([
      import(FB + 'firebase-app.js'),
      import(FB + 'firebase-auth.js'),
      import(FB + 'firebase-firestore.js'),
    ]);
    this.A = A; this.F = F;
    this.app = initializeApp(this.cfg);
    this.auth = A.getAuth(this.app);
    try {
      this.fs = F.initializeFirestore(this.app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    } catch { this.fs = F.getFirestore(this.app); }
    this.ops = {
      inc: (n) => F.increment(n),
      union: (...v) => F.arrayUnion(...v),
      remove: (...v) => F.arrayRemove(...v),
      del: () => F.deleteField(),
    };
    try { await A.getRedirectResult(this.auth); } catch { /* yok */ }
  }
  onAuth(cb) { this.A.onAuthStateChanged(this.auth, (u) => { this.uid = u?.uid || null; cb(u); }); }
  signUp(email, pw) { return this.A.createUserWithEmailAndPassword(this.auth, email, pw); }
  signIn(email, pw) { return this.A.signInWithEmailAndPassword(this.auth, email, pw); }
  resetPw(email) { return this.A.sendPasswordResetEmail(this.auth, email); }
  async signInGoogle() {
    const prov = new this.A.GoogleAuthProvider();
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (standalone) return this.A.signInWithRedirect(this.auth, prov);
    try { return await this.A.signInWithPopup(this.auth, prov); }
    catch (e) {
      if (String(e.code).includes('popup')) return this.A.signInWithRedirect(this.auth, prov);
      throw e;
    }
  }
  signOut() { return this.A.signOut(this.auth); }
  // Bildirimler (Firebase Cloud Messaging): bu cihazın bildirim adresini (jeton) alır.
  async pushToken(vapidKey, swReg) {
    const M = this.M || (this.M = await import(FB + 'firebase-messaging.js'));
    if (!(await M.isSupported())) return null;
    this.msg ||= M.getMessaging(this.app);
    return M.getToken(this.msg, { vapidKey, serviceWorkerRegistration: swReg });
  }
  async pushDelete() { if (this.msg) await this.M.deleteToken(this.msg).catch(() => {}); }
  ref(p) { return this.F.doc(this.fs, p); }
  q(col, q = {}) {
    const F = this.F;
    const parts = [];
    for (const [f, op, v] of q.where || []) parts.push(F.where(f, op, v));
    if (q.orderBy) parts.push(F.orderBy(q.orderBy[0], q.orderBy[1] || 'asc'));
    if (q.limit) parts.push(F.limit(q.limit));
    return F.query(F.collection(this.fs, col), ...parts);
  }
  async getDoc(p) { const s = await this.F.getDoc(this.ref(p)); return s.exists() ? s.data() : null; }
  setDoc(p, data, merge = true) { return this.F.setDoc(this.ref(p), data, { merge }); }
  deleteDoc(p) { return this.F.deleteDoc(this.ref(p)); }
  async addDoc(col, data) { const r = await this.F.addDoc(this.F.collection(this.fs, col), data); return r.id; }
  async queryCol(col, q) { const s = await this.F.getDocs(this.q(col, q)); return s.docs.map((d) => ({ id: d.id, ...d.data() })); }
  watchDoc(p, cb) {
    return this.F.onSnapshot(this.ref(p), (s) => cb(s.exists() ? s.data() : null), (e) => { console.warn(p, e); cb(null); });
  }
  watchCol(col, q, cb) {
    return this.F.onSnapshot(this.q(col, q), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { console.warn(col, e); cb([]); });
  }
}

export async function createStore() {
  let cfg = null;
  try { cfg = (await import('./firebase-config.js')).firebaseConfig; } catch { cfg = null; }
  if (cfg && cfg.apiKey) {
    const a = new FirebaseAdapter(cfg);
    await a.init(); // hata olursa yukarı fırlatılır: canlı sürümde sessizce demoya düşmeyelim
    return a;
  }
  return new LocalAdapter();
}
