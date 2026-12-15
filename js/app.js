import { RULES, CN, wmo } from './rules.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WK = '日一二三四五六';
const md = d => +d.slice(5, 7) + '.' + +d.slice(8, 10);
const wk = d => '周' + WK[new Date(d + 'T00:00Z').getUTCDay()];
const diff = (a, b) => Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
};

let T, S, W, wxState = 'loading';

/* ---------- 载入行程 ---------- */
async function boot() {
  const list = await fetch('trips/index.json').then(r => r.json()).catch(() => []);
  const want = new URLSearchParams(location.search).get('trip') || (list[0] && list[0].id);
  T = await fetch(`trips/${encodeURIComponent(want)}.json`).then(r => r.json());
  document.title = T.title + ' · 天气联动行程';
  $('title').textContent = T.title + ' · 天气联动行程';
  $('sub').textContent = T.subtitle;
  if (list.length > 1) {
    $('pick').hidden = false;
    $('pick').innerHTML = list.map(t => `<option value="${esc(t.id)}"${t.id === T.id ? ' selected' : ''}>${esc(t.title)}</option>`).join('');
    $('pick').onchange = e => { location.search = '?trip=' + encodeURIComponent(e.target.value); };
  }
  S = Object.assign({ bk: {}, ck: {}, deadline: '' }, T.defaults, store.get('state:' + T.id) || {});
  W = store.get('wx2:' + T.id);
  $('changes').innerHTML = (T.changes || []).map(c => `<li>${esc(c)}</li>`).join('');
  $('budgetNote').textContent = T.budget.note;
  if (T.cover) { document.querySelector('header').style.backgroundImage = `linear-gradient(rgba(6,40,54,.72),rgba(6,40,54,.82)),url("${encodeURI(T.cover.src)}")`; }
  if (T.credits) $('credits').innerHTML = `<details><summary>图片与地图署名</summary><p>${esc(T.credits.source || '')}；${esc(T.credits.maps || '')}。</p><ul>${(T.credits.photos || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
  cacheMedia();
  $('sources').innerHTML = Object.values(T.places).filter(p => p.forecast).map(p => `<a href="${esc(p.forecast)}">${esc(p.name)}</a>`).join('、');
  render();
  jumpToToday();
  loadWeather();
}

/* ---------- 天气：浏览器直接请求 Open-Meteo，失败用缓存 ---------- */
async function loadWeather(force) {
  const fresh = W && Date.now() - W.ts < 3 * 3600e3;
  if (fresh && !force) { wxState = 'ok'; render(); return; }
  wxState = 'loading'; render();
  const keys = Object.keys(T.places);
  const q = new URLSearchParams({
    latitude: keys.map(k => T.places[k].lat).join(','),
    longitude: keys.map(k => T.places[k].lon).join(','),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max',
    timezone: T.timezone, forecast_days: '16', wind_speed_unit: 'kmh'
  });
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    if (!r.ok) throw new Error(r.status);
    let j = await r.json();
    if (!Array.isArray(j)) j = [j];
    const places = {};
    keys.forEach((k, i) => {
      const d = j[i].daily;
      // 预报最后一两天常常数据不全（为 null），这种日子当作“预报未出”
      places[k] = d.time.map((date, n) => d.temperature_2m_max[n] == null || d.temperature_2m_min[n] == null ? null : ({
        date, hi: d.temperature_2m_max[n], lo: d.temperature_2m_min[n],
        p: d.precipitation_probability_max[n] ?? 0, mm: d.precipitation_sum[n] ?? 0,
        g: Math.round(d.wind_gusts_10m_max[n] ?? 0), c: wmo(d.weather_code[n] ?? 3)
      })).filter(Boolean);
    });
    W = { ts: Date.now(), places };
    store.set('wx2:' + T.id, W);
    wxState = 'ok';
  } catch (e) {
    wxState = W ? 'stale' : 'fail';
  }
  render();
}
const wx = (pl, d) => W && W.places[pl] ? W.places[pl].find(x => x.date === d) || null : null;
const wtxt = w => `${CN[w.c] || w.c} ${Math.round(w.lo)}–${Math.round(w.hi)}°C · 降雨 ${w.p}%${w.mm >= 0.1 ? ` ${Math.round(w.mm * 10) / 10}mm` : ''} · 阵风 ${w.g}km/h`;

/* ---------- 条件 ---------- */
function deadlineOK() {
  if (!S.deadline) return 'unknown';
  const day = T.days.find(d => d.deadline);
  return day && S.deadline >= day.deadline.after ? 'yes' : 'no';
}
const ctx = () => Object.assign({}, S, { deadlineOK: deadlineOK() });
const on = (when, c) => !when || Object.entries(when).every(([k, v]) => v.includes(c[k]));

/* ---------- 分析 ---------- */
function analyse() {
  const c = ctx(), flex = T.flexDay;
  for (const D of T.days) {
    D.res = []; D.lv = -1; D.q = wx('qt' in T.places ? 'qt' : Object.keys(T.places)[0], D.date);
    for (const a of D.acts) {
      if (!on(a.when, c)) continue;
      const w = wx(a.place, D.date);
      if (!w) { D.res.push({ a, lv: -1 }); continue; }
      const [lv, msg] = (RULES[a.type] || RULES.indoor)(w);
      D.res.push({ a, lv, msg, w, d: D.date });
      D.lv = Math.max(D.lv, lv);
    }
    if (D.q && D.lv < 0) D.lv = 0;
  }
  const risks = T.days.flatMap(D => D.res.filter(r => r.lv >= 1));
  // 机动日分配：高风险、可改期的项目按 priority 抢占
  let flexFor = null;
  const movers = risks.filter(r => r.lv === 2 && r.a.movable && r.d !== flex).sort((x, y) => (x.a.priority || 9) - (y.a.priority || 9));
  for (const r of movers) {
    const fw = wx(r.a.place, flex), fl = fw ? (RULES[r.a.type] || RULES.indoor)(fw)[0] : -1;
    if (!flexFor && fl < 2) {
      flexFor = r;
      r.sug = `改到 <b>${md(flex)} 机动日</b>${fw ? `，那天${esc(T.places[r.a.place].name)}预报：${esc(wtxt(fw))}` : '（那天预报还没出，先预留）'}。${esc(r.a.plan || '')}`;
    } else if (flexFor) r.sug = `${md(flex)} 已经留给${esc(flexFor.a.name)}；这项建议${esc(r.a.alt || '退款')}`;
    else r.sug = `${md(flex)} 的天气也不好，建议${esc(r.a.alt || '退款')}`;
  }
  for (const r of risks) if (!r.sug) r.sug = r.lv === 2 || r.a.plan ? esc(r.a.plan || '这项建议改期或退款') : '按原计划走，带好防风防水外套';
  const out = risks.slice();
  if (flexFor) {
    const fd = T.days.find(d => d.date === flex);
    const blocked = fd && fd.acts.filter(a => on(a.when, c) && !a.movable);
    if (blocked && blocked.length) out.push({ a: { name: blocked.map(a => a.name).join('、') }, lv: 1, d: flex, msg: `${md(flex)} 需要用来补${flexFor.a.name}`, sug: '这项建议取消或先不订' });
  }
  const qs = T.days.map(D => D.q).filter(Boolean);
  if (qs.length) {
    const lo = Math.min(...qs.map(w => w.lo));
    if (lo <= 7) out.push({ a: { name: '气温' }, lv: 1, d: null, msg: `行程中已出预报的日子，清晨最低 ${Math.round(lo)}°C`, sug: esc(T.coldTip || '早出门带保暖层') });
  }
  out.sort((x, y) => y.lv - x.lv || String(x.d).localeCompare(String(y.d)));
  return out;
}

/* ---------- 渲染 ---------- */
function render() {
  const al = analyse(), c = ctx();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: T.timezone }).format(new Date());
  const inTrip = today >= T.start && today <= T.end, dd = diff(today, T.start);
  $('cd').textContent = inTrip ? `第 ${diff(T.start, today) + 1} 天` : dd > 0 ? dd + ' 天' : '已结束';
  $('cdl').textContent = inTrip ? '行程中' : dd > 0 ? '距出发' : '';
  $('nAlert').textContent = al.filter(a => a.d && a.lv >= 1).length;
  const vis = Object.keys(T.bookings).filter(k => on(T.bookings[k].when, c));
  $('nBook').textContent = vis.filter(k => S.bk[k] && S.bk[k].st === 'done').length + ' / ' + vis.length;
  const t = W && new Date(W.ts);
  $('upd').textContent = wxState === 'loading' ? '更新中…' : t ? `${t.getMonth() + 1}.${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` : '—';
  $('wxNote').textContent = wxState === 'stale' ? '现在连不上网，显示的是上次缓存的预报。' : wxState === 'fail' ? '天气加载失败，联网后点「刷新天气」。' : '';

  const miss = T.days.find(D => !D.q);
  let h = al.map(a => `<div class="ac l${a.lv}"><span class="pill l${a.lv}">${a.lv === 2 ? '高风险' : '注意'}</span> ${a.d ? `<span class="pill lx">${md(a.d)} ${wk(a.d)}</span>` : ''}
    <h3>${esc(a.a.name)}：${esc(a.msg)}</h3>${a.w ? `<p>${esc(T.places[a.a.place].name)}：${esc(wtxt(a.w))}</p>` : ''}<div class="sug"><b>建议：</b>${a.sug}</div></div>`).join('');
  if (!W) h = `<p class="empty">${wxState === 'loading' ? '正在读取天气……' : '还没有天气数据。'}</p>`;
  else if (!al.filter(a => a.d).length) h = `<div class="ac l0"><span class="pill l0">一切正常</span><h3>已出预报的 ${T.days.filter(D => D.q).length} 天里，没有项目受天气影响</h3></div>` + h;
  if (W && miss) h += `<div class="ac"><span class="pill lx">待更新</span><h3>${md(miss.date)} 以后的预报还没出</h3><p class="empty">预报最远约 16 天，大约 ${Math.max(diff(today, miss.date) - 15, 1)} 天后开始出现。</p></div>`;
  $('alertList').innerHTML = h;

  $('strip').style.gridTemplateColumns = `repeat(${T.days.length},minmax(74px,1fr))`;
  $('strip').innerHTML = T.days.map((D, i) => `<a class="sd${D.date === today ? ' today' : ''}" href="#day${i + 1}"><b>${md(D.date)}</b>${wk(D.date)}<div class="t">${D.q ? Math.round(D.q.hi) + '°' : '—'}</div>${D.q ? esc(CN[D.q.c] || D.q.c) : '未出'}<div class="bar l${D.lv < 0 ? 'x' : D.lv}"></div></a>`).join('');

  $('days').innerHTML = T.days.map((D, i) => {
    const rows = D.rows.map(r => `<div class="row${r[2] ? ' new' : ''}"><span>${esc(r[0])}</span><p>${esc(r[1])}</p></div>`).join('');
    const ch = D.choice ? `<div class="choice" role="group">${D.choice.options.map(o => `<button data-ch="${esc(D.choice.key)}" data-v="${esc(o[0])}" aria-pressed="${S[D.choice.key] === o[0]}">${esc(o[1])}</button>`).join('')}</div>` : '';
    const dl = D.deadline ? `<div class="flight"><label for="dl">${esc(D.deadline.label)}</label><input id="dl" type="time" value="${esc(S.deadline)}"></div><p class="hint">${esc(c.deadlineOK === 'unknown' ? D.deadline.hint : c.deadlineOK === 'yes' ? D.deadline.ok : D.deadline.bad)}</p>` : '';
    const pls = [...new Set(D.res.map(r => r.a.place).concat(Object.keys(T.places)[0]))];
    const wl = pls.map(p => { const w = wx(p, D.date); return `<div><b>${esc(T.places[p].name)}</b>　${w ? esc(wtxt(w)) : '预报未出'}</div>`; }).join('');
    const rk = D.res.filter(r => r.lv >= 1).map(r => `<div class="risk l${r.lv}"><b>${esc(r.a.name)}</b>：${esc(r.msg)}</div>`).join('')
      + D.res.filter(r => r.lv === 0 && r.msg).map(r => `<div class="okl">✓ ${esc(r.a.name)}：${esc(r.msg)}</div>`).join('');
    const bk = D.bookings.filter(k => on(T.bookings[k].when, c)).map(k => {
      const B = T.bookings[k], b = S.bk[k] || {};
      return `<div class="bk"><div class="nm"><span>${B.url ? `<a href="${esc(B.url)}">${esc(B.name)}</a>` : esc(B.name)}</span><span>${esc(B.price)}</span></div><div class="ctl"><select data-bk="${esc(k)}" aria-label="${esc(B.name)} 预订状态"><option value="">待订</option><option value="done"${b.st === 'done' ? ' selected' : ''}>已订</option><option value="hold"${b.st === 'hold' ? ' selected' : ''}>暂不订</option><option value="cancel"${b.st === 'cancel' ? ' selected' : ''}>已取消</option></select><input data-cf="${esc(k)}" placeholder="确认号 / 集合时间" value="${esc(b.cf)}" aria-label="${esc(B.name)} 确认号"></div></div>`;
    }).join('');
    const ph = (D.photos || []).map(p => `<figure class="ph"><button class="zoom" data-src="${esc(p.src)}" data-cap="${esc(p.caption)}" aria-label="放大：${esc(p.caption)}"><img src="${esc(p.src)}" alt="${esc(p.caption)}" loading="lazy" decoding="async"></button><figcaption>${esc(p.caption)}</figcaption></figure>`).join('');
    const mp = D.map ? `<figure class="mp"><button class="zoom" data-src="${esc(D.map.src)}" data-cap="${esc(D.map.caption + (D.map.note ? '；' + D.map.note : ''))}" aria-label="放大地图"><img src="${esc(D.map.src)}" alt="${esc(md(D.date))} 路线地图" loading="lazy" decoding="async"></button><figcaption>${esc(D.map.caption)}${D.map.note ? `<span class="mnote">${esc(D.map.note)}</span>` : ''}</figcaption></figure>` : '';
    const media = ph || mp ? `<div class="media${(D.photos || []).length === 1 ? ' one' : ''}">${ph}${mp}</div>` : '';
    return `<article class="day" id="day${i + 1}"><div class="dh"><span class="dn">DAY ${i + 1} · ${md(D.date)} ${wk(D.date)}</span><h3>${esc(D.title)}</h3><span class="out">${esc(D.out)}</span>${D.lv >= 0 ? `<span class="pill l${D.lv}">${['天气适合', '注意天气', '高风险'][D.lv]}</span>` : '<span class="pill lx">预报未出</span>'}</div>
    ${media}<div class="db"><div class="sched">${rows}</div><div class="side">${ch}${dl}<div class="wx">${wl}</div>${rk}${bk}</div></div></article>`;
  }).join('');

  const items = T.budget.items.filter(x => on(x[2], c)), tot = items.reduce((a, x) => a + x[1], 0);
  $('total').textContent = (T.currency || '$') + tot.toLocaleString();
  $('budget').innerHTML = items.map(x => `<div class="br"><span>${esc(x[0])}</span><span>$${x[1]}</span></div>`).join('');
  $('check').innerHTML = T.checklist.map(x => `<label><input type="checkbox" data-ck="${esc(x[0])}"${S.ck[x[0]] ? ' checked' : ''}><span class="${S.ck[x[0]] ? 'done' : ''}">${esc(x[1])}</span></label>`).join('');
}

// 把行程图片存进缓存，没信号时也能看地图
function cacheMedia() {
  if (!('caches' in window)) return;
  const urls = [T.cover && T.cover.src, ...T.days.flatMap(D => [...(D.photos || []).map(p => p.src), D.map && D.map.src])].filter(Boolean);
  caches.open('trip-media').then(c => Promise.all(urls.map(u => c.match(u).then(m => m || c.add(u).catch(() => { }))))).catch(() => { });
}

function jumpToToday() {
  if (location.hash) { document.getElementById(location.hash.slice(1))?.scrollIntoView(); return; }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: T.timezone }).format(new Date());
  const i = T.days.findIndex(D => D.date === today);
  if (i >= 0) $('day' + (i + 1)).scrollIntoView();
}

/* ---------- 交互 ---------- */
const save = () => store.set('state:' + T.id, S);
const refocus = sel => document.querySelector(sel)?.focus();
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ch]');
  if (b) { S[b.dataset.ch] = b.dataset.v; save(); render(); refocus(`[data-ch="${b.dataset.ch}"][data-v="${b.dataset.v}"]`); }
  if (e.target.id === 'refresh') loadWeather(true);
  const z = e.target.closest('.zoom');
  if (z) { $('lbImg').src = z.dataset.src; $('lbImg').alt = z.dataset.cap; $('lbCap').textContent = z.dataset.cap; $('lb').showModal(); }
  if (e.target.id === 'lb' || e.target.id === 'lbClose') $('lb').close();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.bk) { (S.bk[t.dataset.bk] ??= {}).st = t.value; save(); render(); refocus(`[data-bk="${t.dataset.bk}"]`); }
  else if (t.dataset.ck) { S.ck[t.dataset.ck] = t.checked; save(); render(); refocus(`[data-ck="${t.dataset.ck}"]`); }
  else if (t.id === 'dl') { S.deadline = t.value; save(); render(); }
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset.cf) { (S.bk[t.dataset.cf] ??= {}).cf = t.value; save(); } });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { });
boot().catch(err => { $('alertList').innerHTML = `<p class="empty">行程加载失败：${esc(err.message)}</p>`; });
