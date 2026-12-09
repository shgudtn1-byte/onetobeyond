'use strict';
// ONE TO BEYOND — public letter page.
// Letters come from Supabase (published versions only) when site/config.js is
// filled in; otherwise from content.json. Hearts/Amen are remembered per
// visitor in this browser. One-line notes live in notes.js.
// (The Google-login 마음 나눔 in community.js was turned off on 2026-12-06; its script is no longer loaded.)

const KEY = 'onetobeyond-public-v1';
const SITE_URL = 'https://onetobeyond.org/';
const R = window.OTBRender;
const sb = window.OTBSupabase('otb-public-unused');

let DATA = null; // { letters:[...], order:[ids], featured:id }
let state = { current: null, likes: {}, amens: {}, size: 18 };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
state.current = null;
let toastTimer, lastFocus, subscribeState = { sent: false, sending: false, error: '' };

const $ = s => document.querySelector(s);
const esc = R.esc;
const letters = () => DATA.letters;
const letter = () => letters().find(l => l.id === state.current) || letters().find(l => l.id === DATA.featured) || letters()[0];

function save() { try { localStorage.setItem(KEY, JSON.stringify({ likes: state.likes, amens: state.amens, size: state.size })); } catch {} }
function toast(t) { clearTimeout(toastTimer); $('#toast-root').innerHTML = '<div class="toast" role="status">' + esc(t) + '</div>'; toastTimer = setTimeout(() => $('#toast-root').innerHTML = '', 4000); }

// 하트·아멘 갯수: 모든 방문자가 함께 보는 숫자 (Supabase reactions 표, 2026-12-09).
// 누가 눌렀는지는 각자 브라우저(state.likes/amens)가 기억 → 한 사람이 한 번만 +1.
// 표가 아직 없거나 연결이 안 되면 예전처럼 내 것만(0/1) 보여 줌.
const counts = {};
let countsFor = null; // 갯수를 불러온 편지 id
const countOf = (type, id) => countsFor ? (counts[type + ':' + id] || 0) : (state[type][id] ? 1 : 0);
function reactBtn(type, id, label) {
  const active = !!state[type][id];
  const icon = type === 'likes' ? (active ? '♥' : '♡') : (active ? '✓' : '✧');
  const text = active && type === 'amens' ? '함께 기도했어요' : label;
  const n = countOf(type, id);
  if (!label) return `<button class="reaction heart-only ${active ? 'active' : ''}" data-action="react" data-type="${type}" data-id="${esc(id)}" aria-pressed="${active}" aria-label="하트 ${n}개"><b class="ic">${icon}</b><span class="n">${n || ''}</span></button>`;
  return `<button class="reaction ${active ? 'active' : ''}" data-action="react" data-type="${type}" data-id="${esc(id)}" data-label="${esc(label)}" aria-pressed="${active}"><b class="ic">${icon}</b> <i class="t">${esc(text)}</i> <span class="n">${n}</span></button>`;
}
// 화면 전체를 다시 그리지 않고 버튼만 바꿈 (스크롤·입력 중인 글 그대로)
function paintReactions() {
  document.querySelectorAll('[data-action="react"]').forEach(b => {
    const type = b.dataset.type, id = b.dataset.id, label = b.dataset.label || '';
    const tmp = document.createElement('div'); tmp.innerHTML = reactBtn(type, id, label);
    const nb = tmp.firstChild;
    b.className = nb.className; b.innerHTML = nb.innerHTML; b.setAttribute('aria-pressed', nb.getAttribute('aria-pressed'));
    if (nb.hasAttribute('aria-label')) b.setAttribute('aria-label', nb.getAttribute('aria-label'));
  });
}
async function loadCounts() {
  if (!sb.enabled || !DATA) return;
  const lid = letter().id;
  try {
    const rows = await sb.api('/rest/v1/reactions?select=key,count&letter_id=eq.' + encodeURIComponent(lid));
    if (letter().id !== lid) return;
    Object.keys(counts).forEach(k => delete counts[k]);
    (rows || []).forEach(r => { counts[r.key] = r.count; });
    countsFor = lid;
    paintReactions(); paintPray();
  } catch {}
}
async function toggleReaction(type, id) {
  const on = !state[type][id];
  state[type][id] = on; save();
  const key = type + ':' + id, lid = letter().id;
  if (countsFor === lid) counts[key] = Math.max(0, (counts[key] || 0) + (on ? 1 : -1));
  paintReactions();
  if (countsFor !== lid) return;
  try {
    const n = await sb.api('/rest/v1/rpc/react', { method: 'POST', body: JSON.stringify({ p_letter: lid, p_key: key, p_delta: on ? 1 : -1 }) });
    if (typeof n === 'number' && countsFor === lid) { counts[key] = n; paintReactions(); }
  } catch {}
}
// 다른 사람이 누른 것도 30초마다 반영 (화면을 보고 있을 때만)
setInterval(() => { if (!document.hidden) loadCounts(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadCounts(); });
// 기도제목마다 ‘함께 기도했어요’ (2026-12-09): 하루에 한 번씩, 누르면 기도의 등불(lights.js)이 하나 켜지고
// 그 기도제목의 숫자(예전 아멘 숫자에 이어서, reactions 'amens:…' 키)가 +1.
function prayBtn(l, i) {
  const id = l.id + ':prayer:' + i, done = !!window.OTBLights?.prayedToday(l.id, i), n = countOf('amens', id);
  return `<button class="reaction pray-btn${done ? ' active done' : ''}" data-action="pray" data-i="${i}" data-id="${esc(id)}" aria-pressed="${done}"><b class="ic">🕯</b> <i class="t">${done ? '오늘 함께 기도했어요' : '함께 기도했어요'}</i> <span class="n">${n || ''}</span></button>`;
}
function paintPray() {
  const l = letter();
  document.querySelectorAll('[data-action="pray"]').forEach(b => {
    const tmp = document.createElement('div'); tmp.innerHTML = prayBtn(l, Number(b.dataset.i));
    const nb = tmp.firstChild; b.className = nb.className; b.innerHTML = nb.innerHTML; b.setAttribute('aria-pressed', nb.getAttribute('aria-pressed'));
  });
}
function riseFrom(btn) {
  const r = btn.getBoundingClientRect(), o = document.createElement('span');
  o.className = 'rise-light'; o.style.left = (r.left + 22) + 'px'; o.style.top = (r.top + r.height / 2) + 'px';
  document.body.appendChild(o); setTimeout(() => o.remove(), 2200);
}
// 오늘 이미 누른 버튼을 또 누르면: 버튼 바로 아래에 잠깐 안내 (2026-12-09 요청)
const AGAIN_MSG = '오늘의 등불은 이미 켜 주셨어요 🕯 내일 또 와서 기도의 등불을 켜 주세요!';
function againNote(btn) {
  const card = btn.closest('.prayer-card') || btn.parentElement;
  let n = card.querySelector('.pray-again');
  if (!n) { n = document.createElement('p'); n.className = 'pray-again'; n.setAttribute('role', 'status'); btn.insertAdjacentElement('afterend', n); }
  n.textContent = AGAIN_MSG; n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
  clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('show'), 4500);
}
async function pray(btn) {
  const l = letter(), i = Number(btn.dataset.i), id = btn.dataset.id, key = 'amens:' + id;
  if (!window.OTBLights || window.OTBLights.prayedToday(l.id, i)) { againNote(btn); return; }
  riseFrom(btn);
  const ok = await window.OTBLights.light(l.id, i);
  if (!ok) { toast('등불을 켜지 못했어요. 잠시 후 다시 눌러 주세요.'); return; }
  if (countsFor === l.id) counts[key] = (counts[key] || 0) + 1;
  paintPray();
  try {
    const n = await sb.api('/rest/v1/rpc/react', { method: 'POST', body: JSON.stringify({ p_letter: l.id, p_key: key, p_delta: 1 }) });
    if (typeof n === 'number' && countsFor === l.id) { counts[key] = n; paintPray(); }
  } catch {}
}
const shareBtn = () => `<button class="reaction" data-action="share">↗ 공유</button>`;
const ctx = { react: reactBtn, share: shareBtn, prayersTop: '<div id="lights-root"></div>', pray: prayBtn };

// '새 소식 받아보기' was removed from the page on 2026-12-07 (user request); kept here in case it comes back.
function subscribeHTML() {
  if (!sb.enabled) return '';
  const s = subscribeState;
  return `<section class="section subscribe" id="subscribe"><div class="section-head"><div><div class="eyebrow">STAY CONNECTED</div><h2>새 소식 받아보기</h2><p class="community-intro">새 기도편지가 나오면 이메일로 알려 드릴게요.</p></div></div>${s.sent ? '<div class="empty">신청해 주셔서 감사해요.<br><small>새 소식이 나오면 이메일로 보내 드릴게요.</small></div>' : `<form class="c-form subscribe-form" data-form="subscribe" novalidate><label class="form-label" for="sub-name">이름</label><input id="sub-name" name="name" maxlength="40" autocomplete="name" required><label class="form-label" for="sub-email">이메일</label><input id="sub-email" name="email" type="email" maxlength="200" autocomplete="email" required><div class="form-error" role="alert">${esc(s.error)}</div><button class="btn" type="submit" ${s.sending ? 'disabled' : ''}>${s.sending ? '신청하는 중…' : '소식 받기'}</button></form>`}</section>`;
}

// 지난 기도편지: 지금 보고 있는 편지를 뺀 나머지 (최신순)
function archiveHTML(ordered, current) {
  const a = esc, others = ordered.filter(e => e.id !== current.id);
  if (!others.length) return '';
  return `<section class="section archive" id="archive"><div class="section-head"><div><div class="eyebrow">LETTERS</div><h2>지난 기도편지</h2></div><p>지금까지 보낸 편지를 모두 다시 읽을 수 있어요.</p></div><div class="archive-list">${others.map(e => {
    const img = R.safeUrl(e.cover);
    return `<a class="archive-card" href="?letter=${encodeURIComponent(e.id)}" data-action="open-letter" data-id="${a(e.id)}"><span class="thumb">${img ? `<img loading="lazy" src="${a(img)}" alt="">` : ''}</span><span class="meta">No. ${a(e.issue)} · ${a(String(e.date || '').replaceAll('-', '. '))}</span><b>${a(String(e.title).replace(/\n/g, ' '))}</b></a>`;
  }).join('')}</div></section>`;
}

function openLetter(id) {
  state.current = id;
  history.pushState(null, '', '?letter=' + encodeURIComponent(id));
  render();
  scrollTo({ top: 0 });
}

function render() {
  const l = letter(), a = esc;
  document.documentElement.style.setProperty('--size', state.size + 'px');
  document.title = `${String(l.title).replace(/\n/g, ' ')} · One to Beyond`;
  document.body.dataset.theme = R.themeOf(l);
  const ordered = DATA.order.map(id => letters().find(x => x.id === id)).filter(Boolean).concat(letters().filter(x => !DATA.order.includes(x.id)));
  $('#app').innerHTML = `
<header class="site-header"><div class="header-inner"><a class="brand" href="#top" data-action="top"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><span>ONE TO BEYOND<small>코트디부아르에서 온 편지</small></span><span class="brand-bonjour">Bonjour <b>Côte d’Ivoire</b></span></a><nav><a href="#letter">기도편지</a><a href="#prayers">함께 기도</a>${DATA.letters.length > 1 ? '<a href="#archive">지난 편지</a>' : ''}<a href="#notes">마음 남기기</a></nav></div></header>
<div class="wrap" id="top"><div class="edition-tools"><label for="edition">기도편지 모아보기<select id="edition">${ordered.map(e => `<option value="${a(e.id)}" ${e.id === l.id ? 'selected' : ''}>No. ${a(e.issue)} · ${a(e.date)} · ${a(String(e.title).replace(/\n/g, ' '))}</option>`).join('')}</select></label><button class="docx-btn" data-action="docx" title="글과 사진을 Word 파일로 받아 인쇄할 수 있어요">⤓ Word로 받기 <small>(인쇄용)</small></button><div class="size-controls"><span>글자 크기</span><button data-action="size" data-step="-1" aria-label="글자 작게" ${state.size <= 16 ? 'disabled' : ''}>A−</button><button data-action="size" data-step="1" aria-label="글자 크게" ${state.size >= 24 ? 'disabled' : ''}>A+</button></div></div>
${R.letterHTML(l, ctx)}</div>
${R.prayersHTML(l, ctx)}
<div class="wrap"><div id="notes-root"></div>${archiveHTML(ordered, l)}<footer><span>CÔTE D’IVOIRE · 함께 쓰는 기도편지<br>Since 2026, One to Beyond</span><a href="#top" data-action="top">맨 위로 ↑</a></footer></div>`;
  window.OTBCommunity?.mount(l.id);
  window.OTBNotes?.mount(l.id);
  window.OTBLights?.mount(l.id);
  window.OTBBgm?.set(l);
  if (countsFor !== l.id) { countsFor = null; loadCounts(); }
}

let docxBusy = false;
async function downloadDocx(btn) {
  if (docxBusy || !window.OTBDocx) return;
  docxBusy = true;
  const orig = btn.innerHTML;
  btn.disabled = true; btn.textContent = '만드는 중…';
  try {
    await window.OTBDocx.download(letter(), (d, t) => { btn.textContent = `사진 담는 중… ${d}/${t}`; });
    toast('Word 파일을 받았어요. 열어서 인쇄하시면 돼요.');
  } catch { toast('Word 파일을 만들지 못했어요. 잠시 후 다시 시도해 주세요.'); }
  finally { docxBusy = false; btn.disabled = false; btn.innerHTML = orig; }
}

// 기도제목 배경화면 (wallpaper.js): 미리보기 → 사진 바꾸기 → 저장
const WP = { i: 0, list: [], blob: null, url: '', busy: false };
async function paintWallpaper() {
  const W = window.OTBWallpaper, box = $('.wp-modal');
  if (!box) return;
  const n = WP.list.length;
  box.querySelector('.wp-prev').innerHTML = '<div class="wp-loading">만드는 중…</div>';
  box.querySelector('.wp-count').textContent = n > 1 ? `사진 ${WP.i + 1} / ${n}` : '';
  const want = WP.i;
  try {
    const blob = await W.build(letter(), WP.list[WP.i]);
    if (want !== WP.i || !$('.wp-modal')) return;
    if (WP.url) URL.revokeObjectURL(WP.url);
    WP.blob = blob; WP.url = URL.createObjectURL(blob);
    box.querySelector('.wp-prev').innerHTML = `<img src="${WP.url}" alt="기도제목 배경화면 미리보기">`;
  } catch { box.querySelector('.wp-prev').innerHTML = '<div class="wp-loading">이 사진으로는 만들지 못했어요. 다른 사진을 골라 주세요.</div>'; }
}
function openWallpaper() {
  if (!window.OTBWallpaper) return;
  WP.list = window.OTBWallpaper.photosOf(letter()); WP.i = 0; WP.blob = null;
  const phone = window.OTBWallpaper.isPhone();
  modal(`<div class="wp-modal"><h2>기도제목 배경화면</h2><div class="wp-prev"></div>
${WP.list.length > 1 ? '<div class="wp-nav"><button data-action="wp-step" data-step="-1" aria-label="앞 사진">◀</button><span class="wp-count"></span><button data-action="wp-step" data-step="1" aria-label="다음 사진">▶</button></div>' : '<span class="wp-count"></span>'}
<button class="btn wp-save" data-action="wp-save">${phone ? '배경화면 이미지 저장' : '이미지 내려받기'}</button>
<p class="help">${phone ? '‘이미지 저장’을 누르면 사진 앱에 들어가요. 사진 앱에서 이 사진을 열고 <b>공유 → 배경화면으로 사용</b>(아이폰) 또는 <b>⋮ → 배경화면으로 설정</b>(안드로이드)을 누르세요. 저장 창이 안 뜨면 위 그림을 길게 눌러 저장해도 돼요.' : '휴대폰으로 이 페이지를 열면 바로 사진 앱에 저장할 수 있어요.'}</p></div>`, '기도제목 배경화면');
  paintWallpaper();
}
async function saveWallpaper(btn) {
  if (!WP.blob || WP.busy) return;
  WP.busy = true; btn.disabled = true;
  try {
    const r = await window.OTBWallpaper.save(WP.blob, `기도제목 배경화면 No.${letter().issue}.jpg`);
    if (r === 'downloaded') toast('배경화면 이미지를 받았어요.');
  } catch { toast('저장하지 못했어요. 그림을 길게 눌러 저장해 주세요.'); }
  finally { WP.busy = false; btn.disabled = false; }
}

function modal(html, label) {
  lastFocus = document.activeElement;
  $('#modal-root').innerHTML = `<div class="modal-shell" data-action="backdrop"><section class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(label)}"><button class="close" data-action="close" aria-label="닫기">×</button>${html}</section></div>`;
  document.body.style.overflow = 'hidden';
  setTimeout(() => $('.modal .close')?.focus(), 0);
}
function close() { $('#modal-root').innerHTML = ''; document.body.style.overflow = ''; lastFocus?.focus(); }

const letterUrl = () => SITE_URL + '?letter=' + encodeURIComponent(letter().id);
function shareText() { const l = letter(); return `코트디부아르 기도편지 No. ${l.issue}\n${String(l.title).replace(/\n/g, ' ')}\n\n${String(l.subtitle || '').replace(/\n/g, ' ')}`; }
async function copyText(text) {
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(text);
    else { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw Error(); }
    toast('링크와 내용을 복사했어요.');
  } catch { toast('복사가 지원되지 않아요. 주소창의 링크를 직접 복사해 주세요.'); }
}
async function share() {
  const text = shareText();
  if (navigator.share) {
    try { await navigator.share({ title: String(letter().title).replace(/\n/g, ' '), text, url: letterUrl() }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  await copyText(text + '\n\n' + letterUrl());
}

async function subscribe(form) {
  const d = new FormData(form), name = String(d.get('name') || '').trim(), email = String(d.get('email') || '').trim();
  if (!name) { subscribeState.error = '이름을 적어 주세요.'; return render(); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { subscribeState.error = '이메일 주소를 확인해 주세요.'; return render(); }
  subscribeState = { sending: true, sent: false, error: '' }; render();
  try { await sb.api('/rest/v1/rpc/subscribe', { method: 'POST', body: JSON.stringify({ p_name: name, p_email: email }) }); subscribeState = { sent: true, sending: false, error: '' }; }
  catch { subscribeState = { sent: false, sending: false, error: '신청하지 못했어요. 잠시 후 다시 시도해 주세요.' }; }
  render();
  $('#subscribe')?.scrollIntoView({ block: 'center' });
}

// 메뉴(#prayers 등)로 이동: 아래쪽 사진이 늦게 뜨면서 페이지 길이가 바뀌어도
// 목표 섹션에 끝까지 맞춰 줌 (예전엔 중간에서 멈췄다가 끊겨서 내려감)
function goTo(el) {
  if (!el) return;
  // 목표보다 위에 있는 사진을 미리 불러와 높이를 확정
  document.querySelectorAll('img[loading="lazy"]').forEach(img => { if (img.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) img.loading = 'eager'; });
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const want = () => Math.max(0, el.getBoundingClientRect().top + scrollY - pad);
  // 페이지가 길고 사진이 많아 부드러운 스크롤은 도중에 멈춤 → 한 번에 이동('instant'는 html의 scroll-behavior:smooth도 무시)
  scrollTo({ top: want(), behavior: 'instant' });
  // 사진이 뜨면서 위쪽 높이가 바뀌면 2.5초 동안 자리를 다시 맞춤. 방문자가 직접 스크롤하면 바로 멈춤.
  let stop = false;
  const quit = () => { stop = true; };
  ['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, quit, { once: true, passive: true }));
  let tries = 0;
  const fix = () => {
    if (stop) return;
    const t = want();
    if (Math.abs(t - scrollY) > 2) scrollTo({ top: t, behavior: 'instant' });
    if (++tries < 25) setTimeout(fix, 100);
    else ['wheel', 'touchstart', 'keydown'].forEach(t => removeEventListener(t, quit));
  };
  setTimeout(fix, 100);
}

document.addEventListener('click', ev => {
  const a = ev.target.closest('a[href^="#"]');
  if (!a || a.dataset.action || ev.defaultPrevented) return;
  const id = a.getAttribute('href').slice(1);
  const el = id && document.getElementById(id);
  if (!el) return;
  ev.preventDefault();
  history.replaceState(null, '', '#' + id);
  goTo(el);
});

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-action]');
  if (!b) return;
  const act = b.dataset.action, id = b.dataset.id;
  if (act === 'backdrop') { if (ev.target === b) close(); return; }
  ev.preventDefault();
  if (act === 'close') close();
  else if (act === 'to-letter') goTo($('#letter'));
  else if (act === 'top') scrollTo({ top: 0, behavior: 'smooth' });
  else if (act === 'open-letter') openLetter(id);
  else if (act === 'react') toggleReaction(b.dataset.type, id);
  else if (act === 'docx') await downloadDocx(b);
  else if (act === 'pray') await pray(b);
  else if (act === 'wallpaper') openWallpaper();
  else if (act === 'wp-step') { const n = WP.list.length; WP.i = (WP.i + Number(b.dataset.step) + n) % n; paintWallpaper(); }
  else if (act === 'wp-save') await saveWallpaper(b);
  else if (act === 'size') { state.size = Math.max(16, Math.min(24, state.size + Number(b.dataset.step))); save(); render(); }
  else if (act === 'share') await share();
  else if (act === 'photo') modal(`<img src="${esc(b.dataset.src)}" alt="${esc(b.dataset.caption)}">${b.dataset.caption ? `<p class="help">${esc(b.dataset.caption)}</p>` : ''}`, '사진 크게 보기');
});
document.addEventListener('change', ev => { if (ev.target.id === 'edition') openLetter(ev.target.value); });
// 브라우저 ‘뒤로’로 이전에 보던 편지로 돌아가기
window.addEventListener('popstate', () => { if (!DATA) return; const want = new URLSearchParams(location.search).get('letter'); state.current = DATA.letters.some(l => l.id === want) ? want : null; render(); scrollTo({ top: 0 }); });
document.addEventListener('submit', ev => { if (ev.target.dataset?.form === 'subscribe') { ev.preventDefault(); subscribe(ev.target); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('.modal')) close();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.action === 'to-letter') { e.preventDefault(); e.target.click(); }
});

async function loadData() {
  if (sb.enabled) {
    try {
      const [rows, settings] = await Promise.all([
        sb.api('/rest/v1/letters_published?select=id,data'),
        sb.api('/rest/v1/site_settings?select=key,value'),
      ]);
      if (rows && rows.length) {
        const s = Object.fromEntries((settings || []).map(r => [r.key, r.value]));
        return { letters: rows.map(r => ({ ...r.data, id: r.id })), order: Array.isArray(s.order) ? s.order : [], featured: s.featured || null };
      }
    } catch {}
  }
  const r = await fetch('/content.json', { cache: 'no-cache' });
  if (!r.ok) throw Error(r.status);
  const d = await r.json();
  return { letters: d.letters, order: d.settings?.order || [], featured: d.settings?.featured || null };
}

loadData()
  .then(d => {
    DATA = d;
    if (!DATA.letters.length) throw Error('empty');
    const want = new URLSearchParams(location.search).get('letter');
    state.current = DATA.letters.some(l => l.id === want) ? want : null;
    render();
    try { if (location.hash) goTo(document.querySelector(location.hash)); } catch {}
    window.OTBCommunity?.afterFirstRender();
  })
  .catch(() => { $('#app').innerHTML = '<p class="noscript">편지를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>'; });
