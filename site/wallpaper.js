// 기도제목 휴대폰 배경화면 (2026-12-09)
// 편지의 기도제목을 편지 사진 위에 얹어 휴대폰 화면 크기(1170×2532) 이미지로 만든다.
// 사진 순서: 관리자에서 고른 ‘배경화면 사진’(data.wallpaper) → 대표 사진 → 본문 옆 → 이야기 사진 → 갤러리.
// 저장: 휴대폰은 공유 창(‘이미지 저장’), 그 밖에는 파일 내려받기.
(function () {
  const W = 1170, H = 2532, PAD = 96;
  const FONT = "'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
  const cache = {};

  function photosOf(l) {
    const R = window.OTBRender, set = [];
    const add = u => { const s = R.safeUrl(u); if (s && !set.includes(s)) set.push(s); };
    add(l.wallpaper); add(l.cover); add(l.sidePhoto);
    (l.sections || []).forEach(s => (s.photos || []).forEach(p => p.kind !== 'video' && add(p.url)));
    (l.gallery || []).forEach(p => p.kind !== 'video' && add(p.url));
    return set;
  }

  async function loadBitmap(url) {
    if (!cache[url]) cache[url] = (async () => {
      const res = await fetch(new URL(url, location.href).href, { mode: 'cors' });
      if (!res.ok) throw Error('photo');
      return createImageBitmap(await res.blob());
    })();
    try { return await cache[url]; } catch (e) { delete cache[url]; throw e; }
  }

  // 한국어 줄바꿈: 띄어쓰기 단위로 넘기고(keep-all), 한 단어가 너무 길면 글자 단위로 자른다.
  function wrap(g, text, maxW) {
    const lines = [];
    String(text).split('\n').forEach(par => {
      let cur = '';
      par.split(/\s+/).filter(Boolean).forEach(word => {
        const next = cur ? cur + ' ' + word : word;
        if (g.measureText(next).width <= maxW) { cur = next; return; }
        if (cur) lines.push(cur);
        cur = '';
        for (const ch of word) {
          if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ''; }
          cur += ch;
        }
      });
      if (cur) lines.push(cur);
    });
    return lines;
  }

  function layout(g, prayers, k) {
    const t = Math.round(50 * k), b = Math.round(37 * k), maxW = W - PAD * 2 - 8;
    const blocks = prayers.map((p, i) => {
      g.font = `700 ${t}px ${FONT}`;
      const tl = wrap(g, p.title, maxW - 86 * k);
      g.font = `400 ${b}px ${FONT}`;
      const bl = wrap(g, p.body, maxW);
      return { n: String(i + 1).padStart(2, '0'), tl, bl };
    });
    const tLH = t * 1.3, bLH = b * 1.55, gap = 58 * k;
    const h = blocks.reduce((s, x) => s + x.tl.length * tLH + 14 * k + x.bl.length * bLH, 0) + gap * (blocks.length - 1);
    return { blocks, t, b, tLH, bLH, gap, h };
  }

  async function build(l, photoUrl) {
    const fontsReady = document.fonts ? Promise.all([document.fonts.load(`700 50px ${FONT}`, '기도'), document.fonts.load(`400 37px ${FONT}`, '기도')]).catch(() => {}) : null;
    const [bmp] = await Promise.all([photoUrl ? loadBitmap(photoUrl).catch(() => null) : null, fontsReady]);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');

    // 배경 사진 (화면 가득, 가운데 맞춤)
    g.fillStyle = '#123c3a'; g.fillRect(0, 0, W, H);
    if (bmp) {
      const s = Math.max(W / bmp.width, H / bmp.height), dw = bmp.width * s, dh = bmp.height * s;
      g.drawImage(bmp, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }
    // 위: 시계가 잘 보이게 살짝, 아래: 글이 잘 읽히게 짙게
    let gr = g.createLinearGradient(0, 0, 0, 620);
    gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, 620);

    const prayers = (l.prayers || []).map(p => ({ title: String(p.title || '').trim(), body: String(p.body || '').replace(/\s+/g, ' ').trim() })).filter(p => p.title || p.body);
    // 글 자리: 잠금화면 시계 아래(약 40%)부터 아래 손전등·카메라 버튼 위(아래 300px)까지
    const top = 1000, bottom = H - 300;
    let k = 1, L = layout(g, prayers, k);
    while (L.h + 190 > bottom - top && k > 0.6) { k -= 0.04; L = layout(g, prayers, k); }
    const y0 = Math.max(top, bottom - L.h - 190);

    gr = g.createLinearGradient(0, y0 - 420, 0, H);
    gr.addColorStop(0, 'rgba(8,24,23,0)'); gr.addColorStop(0.3, 'rgba(8,24,23,.62)'); gr.addColorStop(1, 'rgba(8,24,23,.86)');
    g.fillStyle = gr; g.fillRect(0, y0 - 420, W, H - y0 + 420);

    g.textBaseline = 'top';
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 2;
    let y = y0;
    const ym = String(l.date || '').slice(0, 7).split('-');
    g.fillStyle = '#e9c98f';
    g.font = `600 ${Math.round(30 * Math.max(k, .8))}px ${FONT}`;
    g.fillText(`PRAY WITH US${ym.length === 2 ? `  ·  ${ym[0]}년 ${Number(ym[1])}월 기도제목` : ''}`, PAD, y);
    y += 110 * Math.max(k, .8);

    L.blocks.forEach((x, i) => {
      g.fillStyle = '#e9c98f'; g.font = `300 ${L.t}px ${FONT}`;
      g.fillText(x.n, PAD, y);
      g.fillStyle = '#ffffff'; g.font = `700 ${L.t}px ${FONT}`;
      x.tl.forEach((s, j) => g.fillText(s, PAD + 86 * k, y + j * L.tLH));
      y += x.tl.length * L.tLH + 14 * k;
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `400 ${L.b}px ${FONT}`;
      x.bl.forEach(s => { g.fillText(s, PAD, y); y += L.bLH; });
      if (i < L.blocks.length - 1) y += L.gap;
    });

    g.fillStyle = 'rgba(255,255,255,.6)';
    g.font = `500 ${Math.round(26 * Math.max(k, .8))}px ${FONT}`;
    g.fillText('ONE TO BEYOND  ·  ABIDJAN, CÔTE D’IVOIRE', PAD, Math.min(y + 70 * k, H - 250));

    return new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9));
  }

  const isPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

  // 휴대폰: 공유 창 → ‘이미지 저장’. 공유를 취소하면 그대로 둔다. 그 밖(컴퓨터 등): 내려받기.
  async function save(blob, name) {
    const file = new File([blob], name, { type: 'image/jpeg' });
    if (isPhone() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'downloaded';
  }

  window.OTBWallpaper = { photosOf, build, save, isPhone };
})();
