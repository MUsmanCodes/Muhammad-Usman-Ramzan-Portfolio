// The owner's page. It reads content.json from GitHub, lets the owner change it, and saves everything as one commit.
const OWNER = 'MUsmanCodes', REPO = 'Muhammad-Usman-Ramzan-Portfolio', BRANCH = 'main', API = `https://api.github.com/repos/${OWNER}/${REPO}`, SAFE = 'mu-owner-key';
const $ = (q, e = document) => e.querySelector(q), el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
let key = '', data = null, was = '', base = '', files = new Map(), tab = 'projects', busy = false;

// ---------- talking to GitHub ----------
async function api(path, o = {}) {
  let r; try { r = await fetch(path.startsWith('http') ? path : API + path, { cache: 'no-store', ...o, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + key, 'X-GitHub-Api-Version': '2022-11-28', ...(o.body ? { 'Content-Type': 'application/json' } : {}) } }); } catch { throw new Error('No connection to GitHub. Check your internet and try again.'); }
  if (r.ok) return r.json(); const m = (await r.json().catch(() => ({}))).message || '';
  if (r.status === 401) throw new Error('GitHub does not accept this key. It may be old or copied only in part. Make a new one.');
  if (r.status === 403 || r.status === 404) throw new Error(/rate limit/i.test(m) ? 'GitHub asks you to wait a few minutes.' : `This key cannot change ${REPO}. Make a new key: pick that repository, and set Contents to Read and write.`);
  if (r.status === 409 || r.status === 422) throw new Error('The website was changed from another place at the same time. Reload this page and do it again.');
  throw new Error('GitHub had a problem (' + r.status + '). Try again in a minute.');
}
const post = (path, body, method = 'POST') => api(path, { method, body: JSON.stringify(body) });
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, un64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));
async function read() { const f = await api('/contents/content.json?ref=' + BRANCH); return { sha: f.sha, json: JSON.parse(new TextDecoder().decode(un64(f.content))) }; }

// ---------- the key, locked with the owner's password ----------
async function lock(pass, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 400000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function keep(pass) { const s = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lock(pass, s), new TextEncoder().encode(key))); localStorage.setItem(SAFE, JSON.stringify([s, iv, d].map(b64))); }
async function open(pass) { const [s, iv, d] = JSON.parse(localStorage.getItem(SAFE)).map(un64); try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await lock(pass, s), d)); } catch { throw new Error('That password is not right.'); } }

const bad = (m) => { $('#bad').textContent = m; $('#bad').hidden = !m; };
const show = (id) => { for (const s of ['login', 'setup', 'desk']) $('#' + s).hidden = s !== id; $('#out').hidden = $('#publish').hidden = id !== 'desk'; bad(''); if (id !== 'desk') $('#' + id + ' input').focus(); };
async function enter() { const r = await read(); data = r.json; base = r.sha; was = JSON.stringify(data); files.clear(); show('desk'); draw(); if (location.hash === '#new') { history.replaceState(null, '', location.pathname); editProject(-1); } }
const work = (form, f) => form.addEventListener('submit', async (e) => { e.preventDefault(); if (busy) return; busy = true; bad(''); const b = $('button:not([type=button])', form), t = b.textContent; b.disabled = true; b.textContent = 'One moment...'; try { await f(new FormData(form)); form.reset(); } catch (x) { bad(x.message); } b.disabled = false; b.textContent = t; busy = false; });
work($('#f-login'), async (d) => { key = await open(d.get('pass')); await enter(); });
work($('#f-setup'), async (d) => { key = d.get('key').trim(); const r = await api(''); if (r.permissions && !r.permissions.push) throw new Error('This key can only read. Set Contents to Read and write, and make it again.'); await read(); await keep(d.get('pass')); await enter(); });
$('#again').onclick = () => show('setup');
$('#out').onclick = () => { if (dirty() && !confirm('You have changes that are not published. Sign out and lose them?')) return; key = ''; data = null; was = ''; files.clear(); show('login'); };
$('#rn').textContent = REPO; $('#mk').href = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'My portfolio', description: 'Lets admin.html save changes to my portfolio', target_name: OWNER, expires_in: '365', contents: 'write' });

// ---------- lists ----------
const dirty = () => !!data && (JSON.stringify(data) !== was || files.size > 0);
function touch() { $('#publish').disabled = !dirty() || busy; }
addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
const btn = (t, c, f, title) => { const b = el('button', { type: 'button', className: 'key s ' + c, textContent: t, onclick: f }); if (title) { b.title = title; b.setAttribute('aria-label', title); } return b; };
const seen = new Map(), src = (p) => { if (files.has(p) && !seen.has(p)) seen.set(p, URL.createObjectURL(files.get(p))); return seen.get(p) || p; };
const T = {
  projects: { name: 'Projects', one: 'project', add: () => editProject(-1), edit: (i) => editProject(i), row: (p) => [p.title, [p.client, p.live && !p.live.startsWith('#') ? p.live : ''].filter(Boolean).join(' | ')] },
  profile: { name: 'My details' },
  skills: { name: 'Skills', one: 'skill', row: (s) => [s.name, `${s.cat}, ${s.level}%`], fields: [['name', 'Skill', 1], ['cat', 'Group', 1, 'pick'], ['level', 'How good, 1 to 100', 1, 'num'], ['note', 'Short note']], make: () => ({ name: '', cat: 'Tools', level: 80, note: '', icon: 'spark', color: '#06B6D4' }) },
  education: { name: 'Education', one: 'degree', row: (s) => [s.degree, `${s.school}, ${s.year}`], fields: [['degree', 'Degree', 1], ['school', 'School or university', 1], ['year', 'Years, like 2020 – 2024', 1], ['grade', 'Grade'], ['courses', 'Subjects, one on each line', 1, 'lines']], make: () => ({ degree: '', school: '', year: '', grade: '', courses: [] }) },
  experience: { name: 'Experience', one: 'job', row: (s) => [s.role, `${s.org}, ${s.when}`], fields: [['role', 'Job', 1], ['org', 'Company or client', 1], ['when', 'When, like 2024 or Current', 1], ['points', 'What you did, one on each line', 1, 'lines'], ['tags', 'Tools, with commas between', 0, 'tags']], make: () => ({ role: '', org: '', when: '', points: [], tags: [] }) },
};
$('#tabs').append(...Object.entries(T).map(([k, t]) => el('button', { type: 'button', textContent: t.name, id: 'tab-' + k, onclick: () => { tab = k; draw(); } }))); for (const b of $('#tabs').children) b.setAttribute('role', 'tab');
function draw() {
  for (const b of $('#tabs').children) b.setAttribute('aria-selected', b.id === 'tab-' + tab); const t = T[tab], P = $('#pane'); P.replaceChildren(); touch(); if (tab === 'profile') return details(P);
  const L = (data[tab] ||= []), add = btn('+ Add ' + t.one, 'p', () => (t.add ? t.add() : editRow(-1))); add.classList.remove('s'); P.append(el('div', { className: 'top' }, el('h2', { textContent: t.name }), add));
  P.append(el('ul', { className: 'list' }, ...L.map((x, i) => { const [a, b] = t.row(x), li = el('li', { className: tab === 'projects' ? '' : 'plain' }); if (tab === 'projects') li.append(el('img', { src: src(x.img), alt: '', loading: 'lazy' })); const move = (d) => () => { L.splice(i + d, 0, L.splice(i, 1)[0]); draw(); };
    const up = btn('↑', '', move(-1), 'Move ' + a + ' up'), dn = btn('↓', '', move(1), 'Move ' + a + ' down'), del = btn('Delete', '', () => { if (del.dataset.sure) { L.splice(i, 1); draw(); } else { del.dataset.sure = 1; del.textContent = 'Really delete?'; del.classList.add('p'); setTimeout(() => { if (del.isConnected) { delete del.dataset.sure; del.textContent = 'Delete'; del.classList.remove('p'); } }, 4000); } }); up.disabled = !i; dn.disabled = i === L.length - 1; del.disabled = L.length < 2;
    li.append(el('div', {}, el('b', { textContent: a }), el('span', { textContent: b })), el('div', { className: 'btns' }, up, dn, btn('Edit', 'y', () => (t.edit ? t.edit(i) : editRow(i))), del)); return li; })));
}

// ---------- forms ----------
const field = (name, label, val, o = {}) => { const i = el(o.area ? 'textarea' : 'input', { name, value: val ?? '', ...(o.type ? { type: o.type } : {}), ...(o.need ? { required: true } : {}), ...(o.hint ? { placeholder: o.hint } : {}) }); if (o.rows) i.rows = o.rows; const l = el('label', {}, el('b', { textContent: label }), i); if (o.small) l.append(el('small', { textContent: o.small })); return l; };
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean), tags = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
function dialog(title, parts, save) {
  const D = $('#dlg'), F = $('#ef'), err = el('p', { className: 'err', hidden: true, style: 'margin:0' }); err.setAttribute('role', 'alert'); $('#dt').textContent = title; const ok = el('button', { className: 'key g', textContent: 'Done' }); F.replaceChildren(...parts, err, el('div', { className: 'foot' }, ok, btn('Cancel', '', () => D.close()))); F.lastChild.lastChild.classList.remove('s');
  F.onsubmit = async (e) => { e.preventDefault(); err.hidden = true; const miss = [...F.elements].find((x) => x.required && !x.value.trim()); if (miss) { err.textContent = 'Please fill in: ' + miss.closest('label').firstChild.textContent; err.hidden = false; miss.focus(); return; } ok.disabled = true; try { await save(new FormData(F)); D.close(); draw(); } catch (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); } ok.disabled = false; };
  D.showModal(); D.scrollTop = 0;
}
function editRow(i) {
  const t = T[tab], x = i < 0 ? t.make() : data[tab][i]; dialog(i < 0 ? 'Add ' + t.one : 'Edit ' + t.one, t.fields.map(([n, l, need, k]) => { if (k === 'pick') { const s = el('select', { name: n }, ...[...new Set(data.skills.map((q) => q.cat))].map((c) => el('option', { textContent: c, selected: c === x[n] }))); return el('label', {}, el('b', { textContent: l }), s); } return field(n, l, k === 'lines' ? x[n].join('\n') : k === 'tags' ? x[n].join(', ') : x[n], { need, area: k === 'lines', rows: 4, type: k === 'num' ? 'number' : undefined }); }), (d) => {
    const o = { ...x }; for (const [n, , , k] of t.fields) { const v = d.get(n).trim(); o[n] = k === 'lines' ? lines(v) : k === 'tags' ? tags(v) : k === 'num' ? Math.max(1, Math.min(100, Math.round(+v) || 1)) : v; } if (i < 0) data[tab].push(o); else data[tab][i] = o; });
}
function details(P) {
  const p = data.profile, one = [['fullName', 'Full name'], ['title', 'Title'], ['location', 'Address, like city, province, country'], ['city', 'City'], ['email', 'Email', 'email'], ['phoneIntl', 'Phone, starting with +92', 'tel'], ['linkedin', 'LinkedIn link', 'url'], ['github', 'GitHub link', 'url'], ['university', 'University'], ['degree', 'Degree']], F = el('form', { noValidate: true });
  F.append(el('div', { className: 'two' }, ...one.map(([n, l, t]) => field(n, l, p[n], { type: t, need: 1 }))), field('availability', 'What work you are open to', p.availability, { area: 1, rows: 2, need: 1 }), el('div', { className: 'two' }, field('roles', 'Your roles, one on each line', p.roles.join('\n'), { area: 1, rows: 5, need: 1 }), field('about', 'About you, one point on each line', (data.about || []).join('\n'), { area: 1, rows: 5, need: 1 })));
  const im = el('img', { id: 'pic', alt: 'Your photo', style: 'aspect-ratio:4/5;width:11rem', hidden: !p.avatar }); if (p.avatar) im.src = src(p.avatar); const f = el('input', { type: 'file', accept: 'image/*', onchange: async () => { try { const b = await shrink(f.files[0], 1400, 1400, 0); p.avatar = `projects/photo-${Date.now().toString(36)}.webp`; files.set(p.avatar, b); im.src = src(p.avatar); im.hidden = false; touch(); } catch (x) { bad(x.message); } } }); F.append(el('label', {}, el('b', { textContent: 'New photo of you' }), f, el('small', { textContent: 'Leave empty to keep the photo you have now.' })), im);
  F.oninput = (e) => { const n = e.target.name; if (!n) return; const v = e.target.value.trim(); if (!v) return; if (n === 'roles') p.roles = lines(v); else if (n === 'about') data.about = lines(v); else p[n] = v; if (n === 'phoneIntl') { p.whatsapp = v.replace(/\D/g, ''); p.phone = v; } touch(); }; F.onsubmit = (e) => e.preventDefault(); P.append(el('div', { className: 'top' }, el('h2', { textContent: 'My details' })), F);
}
const KIND = [['Web', 'Website'], ['Enterprise', 'Oracle APEX'], ['AI', 'AI'], ['QA', 'QA and testing']];
function editProject(i) {
  const p = i < 0 ? { title: '', client: '', summary: '', points: [], problem: '', result: '', stack: [], live: '', code: '', cat: ['Web'], status: 'Live' } : data.projects[i], cats = [].concat(p.cat); let pic = null, site = null;
  const img = el('img', { id: 'pic', alt: 'Project picture', hidden: !p.img }); if (p.img) img.src = src(p.img); const f = el('input', { type: 'file', accept: 'image/*', onchange: async () => { try { pic = await shrink(f.files[0], 960, 600, 1); img.src = URL.createObjectURL(pic); img.hidden = false; note.textContent = ''; } catch (x) { note.textContent = x.message; } } }), note = el('small', { textContent: 'A screenshot of the project is best. Without one, a picture with the name is made for you.' });
  const up = el('input', { type: 'file', multiple: true, onchange: () => { site = null; try { site = folder([...up.files]); un.textContent = `${site.size} files ready. The link is made for you.`; } catch (x) { un.textContent = x.message; } } }), un = el('small', { textContent: 'Only if it is not online yet. Pick the folder that has index.html in it (for React, the build or dist folder).' }); up.webkitdirectory = true;
  dialog(i < 0 ? 'Add project' : 'Edit project', [field('title', 'Project name', p.title, { need: 1 }), field('live', 'Live link', p.live, { hint: 'https://musmancodes.github.io/my-project/', small: 'People who press "View live" go here.' }), el('label', {}, el('b', { textContent: 'Or upload the website folder' }), up, un), el('label', {}, el('b', { textContent: 'Picture' }), f, note), img,
    el('fieldset', {}, el('legend', { textContent: 'Show it under' }), el('div', { className: 'checks' }, ...KIND.map(([k, l]) => el('label', {}, el('input', { type: 'checkbox', name: 'cat', value: k, checked: cats.includes(k) }), l)))),
    field('client', 'Small line above the name', p.client, { hint: 'Live Website · Restaurant' }), field('summary', 'What is it? One or two sentences', p.summary, { need: 1, area: 1, rows: 2 }), field('points', 'What can it do? One thing on each line', p.points.join('\n'), { area: 1, rows: 4 }), el('div', { className: 'two' }, field('problem', 'Problem it solves', p.problem, { area: 1, rows: 3 }), field('result', 'Result', p.result, { area: 1, rows: 3 })), field('stack', 'Tools used, with commas between', p.stack.join(', '), { hint: 'React, Python, SQL' }), field('code', 'Source code link', p.code, { hint: 'https://github.com/MUsmanCodes/...' })], async (d) => {
    const g = (n) => d.get(n).trim(), o = { ...p, title: g('title'), client: g('client'), summary: g('summary'), problem: g('problem'), result: g('result'), points: lines(g('points')), stack: tags(g('stack')), live: tidy(g('live')), code: tidy(g('code')), cat: d.getAll('cat') };
    if (!o.cat.length) throw new Error('Tick at least one box under "Show it under".'); if (!o.id) { const r = o.title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project'; let id = r, n = 2; while (data.projects.some((q) => q.id === id)) id = r + '-' + n++; o.id = id; }
    if (up.files.length && !site) throw new Error(un.textContent); if (site) { for (const [k, v] of site) files.set(`apps/${o.id}/${k}`, v); o.live = `apps/${o.id}/`; }
    o.status = o.live.startsWith('#') ? 'Demo' : o.live ? 'Live' : p.status && p.status !== 'Live' ? p.status : 'Private'; if (pic || !o.img) { if (!pic) pic = await cover(o.title); o.img = `projects/${o.id}-${Date.now().toString(36)}.webp`; files.set(o.img, pic); } if (o.live !== p.live) delete o.liveLabel; if (!o.client) o.client = KIND.find(([k]) => k === o.cat[0])[1]; if (i < 0) data.projects.unshift(o); else data.projects[i] = o; });
}
function tidy(v) { if (!v || v.startsWith('#') || /^apps\/[\w./-]+$/.test(v)) return v; if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v; let u; try { u = new URL(v); } catch { throw new Error('This link is not right: ' + v); } if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error('This link is not right: ' + v); return u.href; }
function folder(list) {
  const m = new Map(); let sum = 0; for (const f of list) { const k = f.webkitRelativePath.split('/').slice(1).join('/'); if (!k || /(^|\/)(node_modules|\.git|\.env[^/]*|\.DS_Store)(\/|$)/.test(k)) continue; if (f.size > 25e6) throw new Error(`${k} is too big. The limit is 25 MB for one file.`); sum += f.size; m.set(k, f); }
  if (!m.has('index.html')) throw new Error('There is no index.html in this folder. Pick the folder that has index.html directly inside it.'); if (m.size > 400 || sum > 80e6) throw new Error('This folder is too big for here (400 files or 80 MB). Put it on GitHub on its own and paste the link.'); return m;
}

// ---------- pictures ----------
const blob = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be saved.'))), 'image/webp', .84));
async function shrink(f, w, h, crop) { let b; try { b = await createImageBitmap(f); } catch { throw new Error('This picture cannot be opened. Use a PNG or JPG.'); } const k = crop ? Math.max(w / b.width, h / b.height) : Math.min(1, w / b.width, h / b.height), c = document.createElement('canvas'); c.width = crop ? w : Math.round(b.width * k); c.height = crop ? h : Math.round(b.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, crop ? (w - b.width * k) / 2 : 0, 0, b.width * k, b.height * k); return blob(c); }
async function cover(t) { await document.fonts.load('700 90px Oswald').catch(() => {}); const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 960; c.height = 600; const col = ['#ffd527', '#34eadd', '#ff4f81', '#36d07e'][[...t].reduce((a, x) => a + x.charCodeAt(0), 0) % 4]; g.fillStyle = col; g.fillRect(0, 0, 960, 600); g.fillStyle = '#000'; g.textBaseline = 'middle'; g.textAlign = 'center'; let s = 124, L; do { s -= 8; g.font = `700 ${s}px Oswald, "Arial Narrow", Arial, sans-serif`; L = ['']; for (const w of t.toUpperCase().split(/\s+/)) { const q = (L.at(-1) + ' ' + w).trim(); if (g.measureText(q).width > 820 && L.at(-1)) L.push(w); else L[L.length - 1] = q; } } while (s > 36 && (L.length * s * 1.12 > 480 || L.some((q) => g.measureText(q).width > 860))); L.forEach((q, i) => g.fillText(q, 480, 300 + (i - (L.length - 1) / 2) * s * 1.12)); return blob(c); }

// ---------- publish: one commit with everything in it ----------
const say = (t, c = 'good') => { const S = $('#say'); S.replaceChildren(); if (t) S.append(el('p', { className: c, textContent: t, style: 'margin:0' })); };
$('#publish').onclick = async () => {
  if (busy || !dirty()) return; busy = true; touch(); try {
    say('Saving...'); const head = (await api('/git/ref/heads/' + BRANCH)).object.sha, now = await read(); if (now.sha !== base) throw new Error('The website was changed from another place. Reload this page and do it again.'); const root = (await api('/git/commits/' + head)).tree.sha;
    const used = JSON.stringify(data), todo = [...files].filter(([k]) => (k.startsWith('projects/') ? used.includes(k) : data.projects.some((p) => k.startsWith(`apps/${p.id}/`)))), tree = []; let n = 0; const next = async () => { for (let q; (q = todo.shift());) { let [path, f] = q, u = new Uint8Array(await f.arrayBuffer()); if (/^apps\/[^/]+\/index\.html$/.test(path)) u = new TextEncoder().encode(new TextDecoder().decode(u).replace(/((?:src|href)=["'])\/(?!\/)/g, '$1./')); const b = await post('/git/blobs', { content: b64(u), encoding: 'base64' }); tree.push({ path, mode: '100644', type: 'blob', sha: b.sha }); say(`Saving... ${++n} files done`); } }; await Promise.all([next(), next(), next(), next()]);
    data.updated = new Date().toISOString(); const text = JSON.stringify(data, null, 1) + '\n'; tree.push({ path: 'content.json', mode: '100644', type: 'blob', content: text }); if (tree.some((q) => q.path.startsWith('apps/'))) tree.push({ path: '.nojekyll', mode: '100644', type: 'blob', content: '\n' });
    const t = await post('/git/trees', { base_tree: root, tree }), c = await post('/git/commits', { message: 'Update portfolio content', tree: t.sha, parents: [head] }); await post('/git/refs/heads/' + BRANCH, { sha: c.sha, force: false }, 'PATCH');
    base = (await api(`/contents/content.json?ref=${c.sha}`)).sha; was = JSON.stringify(data); files.clear(); say('Saved. Your website is updating, this takes about a minute...'); busy = false; draw(); follow(data.updated);
  } catch (x) { busy = false; touch(); say(x.message, 'err'); }
};
async function follow(stamp) { for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 6000)); try { const j = await (await fetch('content.json?' + Date.now(), { cache: 'no-store' })).json(); if (j.updated >= stamp) { say('Done. Your changes are live.'); setTimeout(() => say(''), 9000); return; } } catch { /* try again */ } } say('Saved. GitHub is slow today, look at your portfolio in a few minutes.'); }

show(localStorage.getItem(SAFE) ? 'login' : 'setup');
