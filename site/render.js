'use strict';
// Shared by the public page and the admin preview so both look identical.
// Letter model:
// { id, issue, date, title, subtitle, cover, sidePhoto, intro(html), quote,
//   sections:[{title, html, photos:[{url,caption}]}], prayers:[{title, body}],
//   gallery:[{url, caption}], youtube:{url, title, description} }
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');

  // ---------- rich-text sanitizer (allowlist) ----------
  const INLINE = new Set(['B', 'STRONG', 'U', 'I', 'EM', 'SPAN', 'BR']);
  const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE']);
  const SIZE_OK = new Set(['small', 'large', 'x-large']);
  const FONT_SIZE = { 1: 'small', 2: 'small', 4: 'large', 5: 'large', 6: 'x-large', 7: 'x-large' };
  const COLOR_RE = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i;

  function inlineStyle(el) {
    const out = [], st = el.style || {};
    const prev = { 'fs-s': 'small', 'fs-l': 'large', 'fs-xl': 'x-large' }[el.className] || '';
    const color = (st.color || el.getAttribute?.('color') || '').trim();
    if (color && COLOR_RE.test(color)) out.push('color:' + color);
    let size = (st.fontSize || '').trim() || prev;
    if (!size && el.tagName === 'FONT' && el.getAttribute('size')) size = FONT_SIZE[el.getAttribute('size')] || '';
    if (size === 'x-small') size = 'small';
    if (size === 'xx-large' || size === 'xxx-large') size = 'x-large';
    const px = /^(\d{1,2}(?:\.\d+)?)px$/.exec(size);
    if (px && +px[1] >= 10 && +px[1] <= 48) out.push('font-size:' + Math.round(+px[1]) + 'px');
    else if (SIZE_OK.has(size)) out.push('size:' + size);
    if (st.fontStyle === 'italic') out.push('font-style:italic');
    if (st.fontWeight === 'bold' || Number(st.fontWeight) >= 600) out.push('font-weight:700');
    if ((st.textDecoration || st.textDecorationLine || '').includes('underline')) out.push('text-decoration:underline');
    return out.join(';');
  }
  function blockStyle(el) {
    const out = [], st = el.style || {};
    const align = (st.textAlign || el.getAttribute?.('align') || '').toLowerCase();
    if (['left', 'center', 'right'].includes(align) && align !== 'left') out.push('text-align:' + align);
    const m = /^(\d(?:\.\d+)?)em$/.exec((st.marginLeft || '').trim());
    if (m && Number(m[1]) > 0) out.push('margin-left:' + Math.min(6, Number(m[1])) + 'em');
    return out.join(';');
  }

  function sanitize(html) {
    if (!html) return '';
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    const out = document.createElement('div');
    let para = null;
    const flush = () => { if (para && (para.textContent.trim() || para.querySelector('br'))) out.appendChild(para); para = null; };
    const cur = () => (para ||= document.createElement('p'));

    function inline(node, parent) {
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 3) { parent.appendChild(document.createTextNode(n.nodeValue)); continue; }
        if (n.nodeType !== 1) continue;
        const tag = n.tagName;
        if (tag === 'BR') { parent.appendChild(document.createElement('br')); continue; }
        if (BLOCK.has(tag)) { inline(n, parent); parent.appendChild(document.createElement('br')); continue; }
        if (INLINE.has(tag) || tag === 'FONT') {
          const raw = inlineStyle(n).split(';').filter(Boolean);
          const sizeTok = raw.find(x => x.startsWith('size:'));
          const style = raw.filter(x => !x.startsWith('size:')).join(';');
          const cls = sizeTok ? ({ small: 'fs-s', large: 'fs-l', 'x-large': 'fs-xl' })[sizeTok.slice(5)] : '';
          const map = { B: 'strong', STRONG: 'strong', U: 'u', I: 'em', EM: 'em' };
          let target = parent;
          if (map[tag]) { const el = document.createElement(map[tag]); parent.appendChild(el); target = el; }
          if (style || cls) { const s = document.createElement('span'); if (style) s.setAttribute('style', style); if (cls) s.className = cls; target.appendChild(s); target = s; }
          inline(n, target);
          continue;
        }
        inline(n, parent); // unknown tag: keep its text only
      }
    }
    function walk(node) {
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 1 && BLOCK.has(n.tagName)) {
          const hasBlockKids = [...n.children].some(c => BLOCK.has(c.tagName));
          if (hasBlockKids) { flush(); walk(n); continue; }
          flush();
          const p = document.createElement('p');
          const bs = blockStyle(n);
          if (bs) p.setAttribute('style', bs);
          inline(n, p);
          while (p.lastChild && p.lastChild.nodeName === 'BR' && p.childNodes.length > 1) p.removeChild(p.lastChild);
          if (p.textContent.trim()) out.appendChild(p);
        } else if (n.nodeType === 1 && /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|svg|SVG|MATH|IMG|VIDEO|AUDIO)$/.test(n.tagName)) {
          continue;
        } else {
          const wrapper = document.createElement('div'); wrapper.appendChild(n.cloneNode(true));
          inline(wrapper, cur());
        }
      }
      flush();
    }
    walk(doc.body);
    return out.innerHTML;
  }

  // Plain text → paragraphs (used for content without markup)
  const textToHtml = t => String(t || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');

  // ---------- YouTube ----------
  function youtubeId(url) {
    if (!url) return '';
    try {
      const u = new URL(url.trim());
      if (/(^|\.)youtu\.be$/.test(u.hostname)) return u.pathname.slice(1).split('/')[0];
      if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) {
        if (u.searchParams.get('v')) return u.searchParams.get('v');
        const m = /^\/(shorts|embed|live|v)\/([\w-]{6,})/.exec(u.pathname);
        if (m) return m[2];
      }
    } catch {}
    return /^[\w-]{11}$/.test(url.trim()) ? url.trim() : '';
  }
  // ---------- 편지별 디자인 ----------
  // 편지 data.theme 값. 비어 있으면 아래 규칙으로 정합니다.
  const THEMES = { lagune: '라군 · 깊은 청록, 큰 표지 사진', bonjour: '봉주르 · 연두색, 첫 편지 디자인' };
  const DEFAULT_THEME = 'lagune';
  const LEGACY_THEMES = { 'first-letter': 'bonjour' }; // 디자인을 고르기 전에 공개된 첫 편지
  const themeOf = l => (l && THEMES[l.theme]) ? l.theme : (l && LEGACY_THEMES[l.id]) || DEFAULT_THEME;

  // ---------- 줄 간격 (편지마다 data.spacing) ----------
  // lh = 줄과 줄 사이, gap = 엔터로 나눈 문단 사이
  // 숫자(줄 높이 배수)로 고름. 문단 사이(엔터)는 줄 간격에 맞춰 자동으로 정함.
  const SPACING = ['1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.75', '1.8', '1.9', '2.0', '2.2'];
  const DEFAULT_SPACING = '1.75';
  const LEGACY_SPACING = { tight: '1.6', normal: '1.75', loose: '1.95' };
  const spacingOf = l => {
    let v = l && l.spacing != null ? String(l.spacing) : '';
    v = LEGACY_SPACING[v] || v;
    const n = Number(v);
    return n >= 1 && n <= 3 ? String(n === Math.round(n) ? n.toFixed(1) : n) : DEFAULT_SPACING;
  };
  const spacingStyle = l => { const lh = Number(spacingOf(l)); return `--lh:${lh};--pgap:${Math.max(0, Math.round((lh - 1) * 18))}px`; };

  const safeUrl = u => /^(https:\/\/|\/(?!\/)|data:image\/(jpeg|png|webp|gif);base64,)/.test(String(u || '')) ? String(u) : '';

  // ---------- 직접 올린 짧은 영상 ----------
  // #t=0.1 makes phones show the first frame instead of a black box before play.
  const videoTag = (url, caption) => `<video src="${esc(safeUrl(url))}#t=0.1" controls playsinline preload="metadata" aria-label="${esc(caption || '영상')}"></video>`;

  // ---------- letter page ----------
  // ctx: { react(type,id,label) -> html, share() -> html }
  function letterHTML(l, ctx) {
    const a = esc;
    const react = ctx.react || (() => ''), share = ctx.share || (() => '');
    const sections = l.sections || [], prayers = l.prayers || [], gallery = (l.gallery || []).filter(g => safeUrl(g.url)), videos = (l.videos || []).filter(v => safeUrl(v.url));
    const side = safeUrl(l.sidePhoto) || (gallery[0] && gallery[0].url) || safeUrl(l.cover);
    const yt = l.youtube && youtubeId(l.youtube.url);
    const date = String(l.date || '');
    return `
<section class="hero"><div class="hero-copy"><div class="eyebrow">LETTRE DE PRIÈRE · NO. ${a(pad(l.issue || 1))}</div><h1>${a(l.title)}</h1><p class="hero-sub">${a(l.subtitle)}</p><a class="btn" href="#letter">편지 읽기 ↓</a><p class="hero-date">${a(date.replaceAll('-', '. '))} &nbsp;·&nbsp; ABIDJAN, CÔTE D’IVOIRE</p></div>${safeUrl(l.cover) ? `<figure class="hero-visual" data-action="to-letter" role="link" tabindex="0" aria-label="편지 본문으로"><img src="${a(safeUrl(l.cover))}" alt="소식지 대표 사진"><span class="place">ABIDJAN</span><figcaption>Bonjour,<br>Côte d’Ivoire.</figcaption></figure>` : ''}</section>
<section id="letter" class="reading" style="${spacingStyle(l)}"><aside><div class="eyebrow">FROM THE FIELD</div><h2>아비장에서<br>전하는 안부</h2><p>한결같은 마음으로,<br>한 통씩 쌓아가는 이야기.</p><nav class="toc" aria-label="이야기 목차">${sections.map((s, i) => `<a href="#story-${i}"><span>${pad(i + 1)}</span>${a(s.title)}</a>`).join('')}</nav>${side ? `<img loading="lazy" src="${a(side)}" alt="">` : ''}</aside>
<div class="prose rich"><span class="greeting">사랑하는 동역자 여러분께,</span>${sanitize(l.intro)}
${sections.map((s, i) => `<article class="story" id="story-${i}"><div class="story-head"><span>${pad(i + 1)}</span><h3>${a(s.title)}</h3></div>${sanitize(s.html)}${(s.photos || []).filter(p => safeUrl(p.url)).map(p => p.kind === 'video'
  ? `<figure class="story-photo story-video">${videoTag(p.url, p.caption)}${p.caption ? `<figcaption>${a(p.caption)}</figcaption>` : ''}</figure>`
  : `<figure class="story-photo"><button data-action="photo" data-src="${a(p.url)}" data-caption="${a(p.caption)}" aria-label="사진 크게 보기"><img loading="lazy" src="${a(p.url)}" alt="${a(p.caption)}"></button>${p.caption ? `<figcaption>${a(p.caption)}</figcaption>` : ''}</figure>`).join('')}<div class="story-end">${react('likes', l.id + ':story:' + i, '')}</div></article>`).join('')}
${l.quote ? '<blockquote>“' + a(l.quote) + '”</blockquote>' : ''}<div class="reading-end">${react('likes', 'letter:' + l.id, '좋아요')}${share()}</div></div></section>
${gallery.length || yt || videos.length ? `<section class="section" id="moments"><div class="section-head"><div><div class="eyebrow">EVERYDAY GRACE</div><h2>일상에 스며든 은혜</h2></div><p>새로운 만남, 낯선 풍경.<br>우리의 일상을 함께 나눠요.</p></div>${gallery.length ? `<div class="gallery">${gallery.map(g => g.kind === 'video'
  ? `<div class="gallery-video">${videoTag(g.url, g.caption)}<span class="caption">${a(g.caption)}</span></div>`
  : `<button data-action="photo" data-src="${a(g.url)}" data-caption="${a(g.caption)}" aria-label="${a(g.caption || '사진')} 크게 보기"><img loading="lazy" src="${a(g.url)}" alt="${a(g.caption)}"><span class="caption">${a(g.caption)}<span>↗</span></span></button>`).join('')}</div>` : ''}
${videos.length ? `<div class="video-list">${videos.map(v => `<figure class="story-photo story-video">${videoTag(v.url, v.caption)}${v.caption ? `<figcaption>${a(v.caption)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
${yt ? `<a class="music video-card" href="https://www.youtube.com/watch?v=${a(yt)}" target="_blank" rel="noopener"><span class="video-thumb"><img loading="lazy" src="https://i.ytimg.com/vi/${a(yt)}/hqdefault.jpg" alt="영상 미리보기"><span class="play" aria-hidden="true">▶</span></span><div><strong>${a(l.youtube.title || '영상')}</strong>${l.youtube.description ? `<p>${a(l.youtube.description).replace(/\n/g, '<br>')}</p>` : ''}<span class="video-link">YouTube에서 보기 ↗</span></div></a>` : ''}</section>` : ''}`;
  }

  // 강조한 기도제목: 형광펜 + 손으로 그린 별 (2026-12-09). 관리자 기도제목의 ‘강조’(p.star === '1').
  // 고르기 전에 공개된 2편은 1번(기도의 무릎)을 강조 — 사용자 요청.
  const LEGACY_STARS = { 'letter-20261109-4nex': 0 };
  const starOf = (l, p, i) => p.star !== undefined ? p.star === '1' : LEGACY_STARS[l.id] === i;
  const HAND_STAR = '<svg class="hand-star" viewBox="0 0 60 52" aria-hidden="true"><path d="M21.1 7.3 L28.8 19.2 L41.7 17.7 L30.4 26.0 L39.5 38.7 L27.1 31.7 L15.6 41.1 L16.8 29.3 L3.2 21.3 L17.1 20.9 L24.1 9.8" stroke-width="2.6"/><path d="M22.8 5.8 L30.6 17.8 L43.2 16.2 L30.9 25.7 L40.3 37.4 L29.2 31.4 L16.6 40.9 L18.2 28.6 L4.1 21.1 L18.7 20.7 L23.1 8.3" stroke-width="1.3" opacity=".8"/><path d="M47 7 L53 2 M49 15 L57 14" stroke-width="2.2"/></svg>';
  function prayersHTML(l, ctx) {
    const a = esc, react = ctx.react || (() => ''), prayers = l.prayers || [];
    if (!prayers.length) return '';
    const ym = String(l.date || '').slice(0, 7).split('-');
    return `<section class="prayer-section" id="prayers"><div class="prayer-inner"><div class="section-head"><div><div class="eyebrow">PRAY WITH US</div><h2>이 기도에, 함께해 주세요.</h2></div><p>${ym.length === 2 ? a(ym[0] + '년 ' + Number(ym[1]) + '월 ') : ''}기도제목<br>기도하신 뒤 ‘함께 기도했어요’를 눌러 주세요.</p></div>${ctx.prayersTop || ''}<div class="prayer-grid">${prayers.map((p, i) => { const st = starOf(l, p, i); return `<article class="prayer-card${st ? ' starred' : ''}"><span class="prayer-number">${pad(i + 1)}</span><h3>${st ? `<span class="hl">${a(p.title)}</span>${HAND_STAR}` : a(p.title)}</h3><p>${a(p.body)}</p>${ctx.pray ? ctx.pray(l, i) : react('amens', l.id + ':prayer:' + i, '아멘')}</article>`; }).join('')}</div>${ctx.prayersExtra || ''}<p class="prayer-note">여러분의 기도가 이곳의 하루를 지탱합니다.</p></div></section>`;
  }

  window.OTBRender = { starOf, esc, sanitize, textToHtml, youtubeId, safeUrl, letterHTML, prayersHTML, THEMES, DEFAULT_THEME, themeOf, SPACING, DEFAULT_SPACING, spacingOf, spacingStyle };
})();
