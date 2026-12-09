'use strict';
// 편지 아래 "마음 남기기" (처음 이름: 한 줄 마음): 방문자가 이름과 한 줄을 남기고, 모두가 읽어요.
// 선교사 가정(관리자)의 답글과 하트는 관리자 화면에서 달아요.
// 표가 아직 없거나(SQL 적용 전) 불러오지 못하면 이 부분은 조용히 숨겨요.
(function () {
  const R = window.OTBRender, esc = R.esc;
  const sb = window.OTBSupabase('otb-notes-unused');
  const NAME_KEY = 'onetobeyond-note-name';
  const MAX = 500; // 2026-12-09: 120자에서 끊겨 두 번 나눠 쓰는 분들이 있어 늘림 (supabase/2026-12-notes-500.sql)
  const cache = {}; // letterId -> { items, state: 'loading'|'ready'|'off' }
  const PER = 7; // 2026-12-09: 글이 많이 쌓여 한 페이지에 7개씩 나눠 보여 줌
  let current = null, sending = false, formError = '', draft = '', nameDraft = null, page = 1;

  const savedName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
  const rememberName = n => { try { localStorage.setItem(NAME_KEY, n); } catch {} };
  const when = iso => {
    try {
      const d = new Date(iso), diff = (Date.now() - d) / 1000;
      if (diff < 60) return '방금';
      if (diff < 3600) return Math.floor(diff / 60) + '분 전';
      if (diff < 86400) return Math.floor(diff / 3600) + '시간 전';
      return d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    } catch { return ''; }
  };

  function itemHTML(n) {
    return `<li class="note"><div class="note-line"><b class="note-name">${esc(n.name)}</b><span class="note-body">${esc(n.body)}</span></div>
<div class="note-meta"><span>${esc(when(n.created_at))}</span>${n.hearted ? '<span class="note-heart" title="선교사 가정이 하트를 눌렀어요">♥ 선교사 가정</span>' : ''}</div>
${n.reply ? `<div class="note-reply"><span class="note-reply-from">선교사 가정</span>${esc(n.reply)}</div>` : ''}</li>`;
  }

  function pagerHTML(total) {
    const pages = Math.ceil(total / PER);
    if (pages < 2) return '';
    const nums = [];
    for (let i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - page) <= 2) nums.push(i);
      else if (nums[nums.length - 1] !== '…') nums.push('…');
    }
    const btn = (p, label, aria, dis) => `<button type="button" data-note-page="${p}" aria-label="${aria}" ${dis ? 'disabled' : ''}>${label}</button>`;
    return `<nav class="notes-pager" aria-label="마음 남기기 페이지">${btn(page - 1, '‹', '이전 페이지', page === 1)}${nums.map(n => n === '…' ? '<span class="gap">…</span>' : `<button type="button" data-note-page="${n}" ${n === page ? 'class="on" aria-current="page"' : ''} aria-label="${n}페이지">${n}</button>`).join('')}${btn(page + 1, '›', '다음 페이지', page === pages)}</nav>`;
  }
  function listHTML(items) {
    const pages = Math.max(1, Math.ceil(items.length / PER));
    page = Math.min(Math.max(1, page), pages);
    const shown = items.slice((page - 1) * PER, page * PER);
    return `<p class="notes-total">모두 ${items.length}개의 마음${pages > 1 ? ` · ${page} / ${pages} 페이지` : ''}</p><ul class="notes-list">${shown.map(itemHTML).join('')}</ul>${pagerHTML(items.length)}`;
  }

  function paint() {
    const root = document.getElementById('notes-root');
    if (!root || !current) return;
    const c = cache[current];
    if (!sb.enabled || !c || c.state === 'off') { root.innerHTML = ''; return; }
    const list = c.state === 'loading' ? '<p class="notes-empty">불러오는 중…</p>'
      : c.items.length ? listHTML(c.items)
      : '<p class="notes-empty">첫 번째 한 줄을 남겨 주세요.</p>';
    // 글을 쓰는 중에 목록이 다시 그려져도 글 상자는 그대로 둠 (2026-12-09: 쓰다가 키보드가 닫히고 끊기던 문제)
    const form = root.querySelector('form[data-form="note"]');
    if (form && root.dataset.letter === current) {
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = sending; btn.textContent = sending ? '남기는 중…' : '남기기';
      form.querySelector('.form-error').textContent = formError;
      const t = form.querySelector('#note-body');
      if (t.value !== draft) { t.value = draft; grow(t); }
      const cnt = form.querySelector('.note-count'); cnt.textContent = `${draft.length} / ${MAX}`; cnt.classList.toggle('near', draft.length > MAX - 30);
      root.querySelector('.notes-body').innerHTML = list;
      return;
    }
    root.dataset.letter = current;
    root.innerHTML = `<section class="section notes" id="notes" aria-labelledby="notes-title">
<div class="section-head"><div><div class="eyebrow">ONE LINE</div><h2 id="notes-title">마음 남기기</h2></div><p>편지를 읽고, 여러분의 사랑의 메세지를<br>선교사님 가정에 전달해주세요^^</p></div>
<form class="notes-form" data-form="note" novalidate>
<label class="sr" for="note-name">이름</label><input id="note-name" name="name" maxlength="20" autocomplete="name" enterkeyhint="next" placeholder="이름" value="${esc(nameDraft ?? savedName())}" required>
<label class="sr" for="note-body">전하고 싶은 마음</label><textarea id="note-body" name="body" maxlength="${MAX}" rows="2" autocomplete="off" enterkeyhint="enter" placeholder="전하고 싶은 마음을 적어 주세요 (줄을 바꿔도 돼요)" required>${esc(draft)}</textarea>
<input class="sr" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button class="btn" type="submit" ${sending ? 'disabled' : ''}>${sending ? '남기는 중…' : '남기기'}</button>
<div class="note-count" aria-live="polite">${draft.length} / ${MAX}</div>
<div class="form-error" role="alert">${esc(formError)}</div>
</form>
<div class="notes-body">${list}</div></section>`;
    const t = document.getElementById('note-body'); if (t && draft) grow(t);
  }

  async function load(id) {
    cache[id] = cache[id] || { items: [], state: 'loading' };
    paint();
    try {
      const rows = await sb.api(`/rest/v1/letter_notes?select=id,name,body,reply,hearted,created_at&letter_id=eq.${encodeURIComponent(id)}&order=created_at.desc&limit=1000`);
      cache[id] = { items: rows || [], state: 'ready' };
    } catch { cache[id] = { items: [], state: 'off' }; }
    if (current === id) paint();
  }

  async function submit(form) {
    if (sending) return; // 두 번 눌러 두 번 올라가지 않게
    const d = new FormData(form);
    const name = String(d.get('name') || '').trim(), body = String(d.get('body') || '').trim();
    draft = body;
    if (String(d.get('website') || '')) return; // 자동 등록 프로그램
    if (!name) { formError = '이름을 적어 주세요.'; return paint(); }
    if (!body) { formError = '전하고 싶은 마음을 적어 주세요.'; return paint(); }
    if (body.length > MAX) { formError = `${MAX}자 안으로 적어 주세요.`; return paint(); }
    sending = true; formError = ''; paint();
    const id = current;
    try {
      const newId = await sb.api('/rest/v1/rpc/add_letter_note', { method: 'POST', body: JSON.stringify({ p_letter: id, p_name: name, p_body: body }) });
      rememberName(name);
      if (newId) cache[id].items.unshift({ id: newId, name, body, reply: null, hearted: false, created_at: new Date().toISOString() });
      draft = ''; nameDraft = null; page = 1;
    } catch (e) {
      formError = /too many/.test(e.message) ? '지금 글이 많이 올라오고 있어요. 1분 뒤에 다시 남겨 주세요.' : '남기지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
    sending = false; paint();
    if (!formError) document.querySelector('.notes-list')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-note-page]');
    if (!b || b.disabled) return;
    page = Number(b.dataset.notePage) || 1;
    paint();
    const top = document.querySelector('.notes-total');
    if (top && top.getBoundingClientRect().top < 70) scrollTo({ top: scrollY + top.getBoundingClientRect().top - 80, behavior: 'instant' });
  });
  // 이름 칸에서 엔터(휴대폰 ‘다음/이동’)를 누르면 글이 올라가 버리던 문제 → 글 칸으로 넘어가기만 함
  document.addEventListener('keydown', ev => {
    if (ev.target.id === 'note-name' && (ev.key === 'Enter' || ev.keyCode === 13)) { ev.preventDefault(); document.getElementById('note-body')?.focus(); }
  });
  document.addEventListener('submit', ev => {
    if (ev.target.dataset?.form !== 'note') return;
    ev.preventDefault();
    if (ev.submitter && ev.submitter.type !== 'submit') return;
    submit(ev.target);
  });
  // 글 상자는 쓰는 만큼 늘어나고, 몇 자 썼는지 보여 줌. 화면을 다시 그려도 쓰던 이름·글은 그대로.
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 320) + 'px'; };
  document.addEventListener('input', ev => {
    if (ev.target.id === 'note-body') {
      draft = ev.target.value; grow(ev.target);
      const c = document.querySelector('.note-count'); if (c) { c.textContent = `${draft.length} / ${MAX}`; c.classList.toggle('near', draft.length > MAX - 30); }
    }
    if (ev.target.id === 'note-name') nameDraft = ev.target.value;
  });

  window.OTBNotes = {
    mount(letterId) {
      if (current !== letterId) { formError = ''; draft = ''; page = 1; }
      current = letterId;
      if (!cache[letterId]) load(letterId); else paint();
    },
  };
})();
