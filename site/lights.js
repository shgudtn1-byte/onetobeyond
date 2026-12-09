'use strict';
// 기도의 등불 (2026-12-09): 기도제목 위 아비장 밤하늘.
// 방문자가 기도제목마다 ‘함께 기도했어요’를 누르면(app.js pray) 등불이 하나 켜지고, 모두가 함께 봐요 (Supabase prayer_lights 표, light_prayer() RPC).
// 한 사람이 하루에 한 번: 켠 날짜는 각자 브라우저(localStorage)가 기억. 나의 7일 여정 점도 여기서 계산 (2026-12-09: 2주→일주일).
// 표가 아직 없으면(SQL 실행 전) 이 부분은 조용히 숨김.
(function () {
  const sb = window.OTBSupabase('otb-lights-unused');
  const KEY = 'onetobeyond-lights', PKEY = 'onetobeyond-prayed', DAYS = 7, MAX_DRAW = 420;
  const cache = {}; // letterId -> { rows: {day: count}, state }
  let current = null, justLit = false;
  const busy = new Set();

  const today = () => new Date().toISOString().slice(0, 10); // 아비장 시간 = UTC
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const mine = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const myDays = id => (mine()[id] || []).slice().sort();
  const remember = (id, d) => { const m = mine(); m[id] = [...new Set([...(m[id] || []), d])]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} };
  // 기도제목마다 오늘 눌렀는지: { letterId: { 'YYYY-MM-DD': [0,2] } }
  const prayedMap = () => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch { return {}; } };
  const prayedToday = (id, i) => ((prayedMap()[id] || {})[today()] || []).includes(i);
  const rememberPrayed = (id, i) => { const m = prayedMap(), t = today(); m[id] = { [t]: [...new Set([...((m[id] || {})[t] || []), i])] }; try { localStorage.setItem(PKEY, JSON.stringify(m)); } catch {} };

  // 자리: 번호마다 늘 같은 곳 (새로 그려도 등불이 움직이지 않게)
  // 자리: 번호마다 늘 같은 곳 (새로 그려도 등불이 움직이지 않게). 하늘 전체(1000×520)에 고르게, 달 자리만 피함.
  const VW = 1000, VH = 520;
  function spot(i) {
    let t = (i + 1) * 2654435761 >>> 0;
    const r = () => { t ^= t << 13; t >>>= 0; t ^= t >> 17; t ^= t << 5; t >>>= 0; return t / 4294967296; };
    let x, y, tries = 0;
    do { x = 14 + r() * (VW - 28); y = 14 + Math.pow(r(), 0.9) * 360; }
    while (tries++ < 8 && Math.hypot(x - 850, y - 78) < 50);
    return { x, y, s: 2.2 + r() * 2.6, d: (r() * 4).toFixed(2) };
  }
  // 아주 작은 별들 (배경)
  const STARS = (() => {
    let t = 99, out = '';
    const r = () => { t = (t * 16807) % 2147483647; return t / 2147483647; };
    for (let i = 0; i < 140; i++) out += `<circle cx="${(r() * VW).toFixed(0)}" cy="${(r() * 330).toFixed(0)}" r="${(0.5 + r() * 1.1).toFixed(1)}" opacity="${(0.25 + r() * 0.55).toFixed(2)}"/>`;
    return out;
  })();

  function skySVG(total, todayN) {
    const n = Math.min(total, MAX_DRAW), firstToday = Math.max(0, n - todayN);
    let dots = '';
    for (let i = 0; i < n; i++) {
      const p = spot(i), isNew = justLit && i === n - 1, isToday = i >= firstToday;
      dots += `<g class="lt${isToday ? ' today' : ''}${isNew ? ' new' : ''}" style="--d:${p.d}s;--y:${(VH - p.y).toFixed(0)}px"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(p.s * 4).toFixed(1)}" fill="url(#lglow)"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(p.s * (isToday ? 1 : 0.8)).toFixed(1)}" fill="#fff4d6"/></g>`;
    }
    return `<svg class="lights-sky" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><radialGradient id="lglow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".85"/><stop offset=".35" stop-color="#ffb84d" stop-opacity=".35"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient>
<radialGradient id="lmoon"><stop offset="0" stop-color="#fff6dc" stop-opacity=".35"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient></defs>
<g fill="#ffffff">${STARS}</g>
<circle cx="850" cy="78" r="80" fill="url(#lmoon)"/><circle cx="850" cy="78" r="26" fill="#f6ecd0" opacity=".92"/><circle cx="862" cy="70" r="24" fill="#0b1c2e" opacity=".9"/>
${dots}
</svg>`;
  }

  function journeyHTML(id) {
    const days = myDays(id);
    if (!days.length) return '';
    const start = days[0], set = new Set(days), t = today();
    let streak = 0; for (let d = set.has(t) ? t : addDays(t, -1); set.has(d); d = addDays(d, -1)) streak++;
    const dots = Array.from({ length: DAYS }, (_, i) => { const d = addDays(start, i); return `<i class="${set.has(d) ? 'on' : ''}${d === t ? ' now' : ''}" title="Day ${i + 1}"></i>`; }).join('');
    const done = days.filter(d => d < addDays(start, DAYS)).length;
    const msg = done >= DAYS ? '일주일 기도 여정을 함께 걸어 주셨어요. 고맙습니다 🎉'
      : t >= addDays(start, DAYS) ? `일주일 동안 ${done}번 등불을 켜 주셨어요. 고맙습니다.`
      : `나의 일주일 기도 여정 · ${done} / 7일${streak > 1 ? ` · 🔥 ${streak}일 연속` : ''}`;
    return `<div class="lights-journey"><span>${msg}</span><div class="lights-dots">${dots}</div></div>`;
  }

  function paint() {
    const root = document.getElementById('lights-root');
    if (!root || !current) return;
    const c = cache[current];
    if (!sb.enabled || !c || c.state !== 'ready') { root.innerHTML = ''; return; }
    const t = today(), todayN = c.rows[t] || 0, total = Object.values(c.rows).reduce((a, b) => a + b, 0);
    root.innerHTML = `<div class="lights">
<div class="lights-head"><div class="eyebrow">PRAYER LIGHTS</div><h3>기도의 등불</h3>
<p class="lights-today">${todayN ? `오늘 <b>${todayN}개</b>의 등불이 켜졌어요` : '오늘 첫 등불을 켜 주세요'}</p>
${total > todayN ? `<p class="lights-total">지금까지 <b>${total}개</b>의 등불이 아비장 하늘에 켜졌어요</p>` : ''}</div>
<div class="lights-frame"><img class="lights-city" src="/assets/photos/abidjan-night.jpg" alt="" loading="lazy">${skySVG(total, todayN)}</div>
<div class="lights-act"><p class="lights-invite">코트디부아르에 <b>기도의 등불</b>을 같이 밝혀 주세요.</p><small class="lights-how">아래 기도제목마다 <b>‘🕯 함께 기도했어요’</b>를 누르면 기도의 등불이 하나씩 밝혀져요.</small></div></div>`;
  }

  async function load(id, quiet) {
    if (!cache[id]) cache[id] = { rows: {}, state: 'loading' };
    try {
      const rows = await sb.api(`/rest/v1/prayer_lights?select=day,count&letter_id=eq.${encodeURIComponent(id)}`);
      cache[id] = { rows: Object.fromEntries((rows || []).map(r => [r.day, r.count])), state: 'ready' };
    } catch { if (!quiet || cache[id].state !== 'ready') cache[id] = { rows: {}, state: 'off' }; }
    if (current === id && !busy.size) paint();
  }

  // 기도제목 i번에서 ‘함께 기도했어요’ → 오늘 등불 하나. 성공하면 true.
  async function light(id, i) {
    const t = today(), k = id + ':' + i;
    if (busy.has(k) || prayedToday(id, i)) return false;
    busy.add(k);
    let ok = false;
    try {
      const n = await sb.api('/rest/v1/rpc/light_prayer', { method: 'POST', body: JSON.stringify({ p_letter: id }) });
      rememberPrayed(id, i); remember(id, t); ok = true;
      const c = cache[id];
      if (c && c.state === 'ready') { c.rows[t] = typeof n === 'number' ? n : (c.rows[t] || 0) + 1; }
      justLit = true;
    } catch {}
    busy.delete(k);
    if (current === id) paint();
    justLit = false;
    return ok;
  }

  setInterval(() => { if (!document.hidden && current) load(current, true); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && current) load(current, true); });

  window.OTBLights = {
    light, prayedToday,
    mount(letterId) {
      current = letterId;
      if (!cache[letterId]) load(letterId); else paint();
    },
  };
})();
