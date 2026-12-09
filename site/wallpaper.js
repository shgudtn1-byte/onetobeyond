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

  const cover = (g, bmp, x, y, w, h, fy = 0.5) => {
    if (!bmp) return;
    const s = Math.max(w / bmp.width, h / bmp.height), dw = bmp.width * s, dh = bmp.height * s;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.drawImage(bmp, x + (w - dw) / 2, y + (h - dh) * fy, dw, dh); g.restore();
  };
  const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const monthOf = l => { const ym = String(l.date || '').slice(0, 7).split('-'); return ym.length === 2 ? `${ym[0]}년 ${Number(ym[1])}월` : ''; };
  const prayersOf = l => (l.prayers || []).map(p => ({ title: String(p.title || '').trim(), body: String(p.body || '').replace(/\s+/g, ' ').trim() })).filter(p => p.title || p.body);
  const shadow = (g, on) => { g.shadowColor = on ? 'rgba(0,0,0,.35)' : 'transparent'; g.shadowBlur = on ? 18 : 0; g.shadowOffsetY = on ? 2 : 0; };
  const GOLD = '#e9c98f', DEEP = '#0f2e2c';

  // 형광펜 자국: 살짝 기울고 끝이 고르지 않게 (2026-12-09 요청: 하이라이트)
  function highlight(g, x, y, w, h) {
    g.save(); g.globalAlpha = .55; g.fillStyle = '#e9b45f';
    g.beginPath();
    g.moveTo(x + 6, y + 6); g.quadraticCurveTo(x + w * .5, y - 2, x + w, y + 2);
    g.lineTo(x + w - 8, y + h - 2); g.quadraticCurveTo(x + w * .5, y + h + 6, x, y + h);
    g.closePath(); g.fill();
    g.globalAlpha = .25; g.fillRect(x + w - 10, y + 6, 14, h - 10);
    g.restore();
  }
  // 손으로 쓱 그린 별 (조금 날림): 꼭짓점을 흔들고 두 번 겹쳐 그림
  function sketchStar(g, cx, cy, R) {
    let t = 7;
    const j = () => { t = (t * 16807) % 2147483647; return (t / 2147483647 - .5) * R * .22; };
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5 - .2, r = i % 2 ? R * .42 : R;
      pts.push([cx + Math.cos(a) * r + j(), cy + Math.sin(a) * r + j()]);
    }
    g.save(); g.strokeStyle = '#ffd98a'; g.lineCap = 'round'; g.lineJoin = 'round';
    [[0, 0, 4.5], [2.5, -1.5, 2.2]].forEach(([dx, dy, lw]) => {
      g.lineWidth = lw; g.beginPath(); g.moveTo(pts[0][0] + dx, pts[0][1] + dy);
      pts.slice(1).forEach(p => g.lineTo(p[0] + dx + j() * .3, p[1] + dy + j() * .3));
      g.lineTo(pts[0][0] + dx + 6, pts[0][1] + dy + 4); // 끝이 살짝 넘침
      g.stroke();
    });
    // 반짝임 두 줄
    g.lineWidth = 3.5; g.beginPath();
    g.moveTo(cx + R * 1.25, cy - R * .95); g.lineTo(cx + R * 1.55, cy - R * 1.25);
    g.moveTo(cx + R * 1.35, cy - R * .45); g.lineTo(cx + R * 1.75, cy - R * .5);
    g.stroke(); g.restore();
  }

  // ① 제목만 크게 — 사진이 주인공, 글은 짧고 크게
  function drawMinimal(g, l, bmp) {
    g.fillStyle = DEEP; g.fillRect(0, 0, W, H);
    cover(g, bmp, 0, 0, W, H);
    let gr = g.createLinearGradient(0, 0, 0, 560); gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, 560);
    gr = g.createLinearGradient(0, 1150, 0, H); gr.addColorStop(0, 'rgba(10,30,29,0)'); gr.addColorStop(.35, 'rgba(10,30,29,.55)'); gr.addColorStop(1, 'rgba(10,30,29,.82)');
    g.fillStyle = gr; g.fillRect(0, 1150, W, H - 1150);
    const ps = prayersOf(l), x = 110;
    g.textBaseline = 'alphabetic'; shadow(g, true);
    let y = H - 330 - ps.length * 128 - 210;
    g.fillStyle = GOLD; g.font = `600 30px ${FONT}`; g.letterSpacing = '6px';
    g.fillText('PRAY WITH US', x, y); g.letterSpacing = '0px';
    y += 92; g.font = `700 68px ${FONT}`;
    g.fillStyle = '#fff'; g.fillText('함께 기도해 주세요', x, y);
    y += 50; g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x, y, 70, 3);
    y += 110;
    ps.forEach((p, i) => {
      g.fillStyle = GOLD; g.font = `300 46px ${FONT}`; g.fillText(String(i + 1).padStart(2, '0'), x, y);
      g.fillStyle = '#fff'; g.font = `600 54px ${FONT}`;
      const t = wrap(g, p.title, W - x - 120 - 90)[0] || '';
      if (i === 0) { // 1번 기도제목: 형광펜 + 손그림 별 (2026-12-09 요청)
        const tw = g.measureText(t).width;
        shadow(g, false); highlight(g, x + 88, y - 26, tw + 26, 40);
        sketchStar(g, x + 100 + tw + 58, y - 50, 34); shadow(g, true);
        g.fillStyle = '#fff'; g.font = `600 54px ${FONT}`;
      }
      g.fillText(t, x + 100, y);
      y += 128;
    });
    g.fillStyle = 'rgba(255,255,255,.62)'; g.font = `500 26px ${FONT}`; g.letterSpacing = '2px';
    g.fillText(`${monthOf(l)} 기도제목  ·  ONE TO BEYOND`, x, H - 300); g.letterSpacing = '0px';
  }

  // ② 엽서 — 위는 사진, 아래는 종이 같은 밝은 면에 제목과 내용
  function drawPostcard(g, l, bmp) {
    const split = 1240;
    g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, W, H);
    cover(g, bmp, 0, 0, W, split + 80, 0.45);
    const gr = g.createLinearGradient(0, 0, 0, 520); gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, 520);
    g.fillStyle = '#f7f2e8'; rrect(g, 0, split, W, H - split + 60, 56); g.fill();
    const ps = prayersOf(l), x = 100, maxW = W - x * 2;
    g.textBaseline = 'top'; shadow(g, false);
    let k = 1, blocks, total;
    const measure = () => {
      blocks = ps.map(p => { g.font = `400 ${33 * k}px ${FONT}`; return { p, lines: wrap(g, p.body, maxW - 80 * k) }; });
      total = blocks.reduce((s, b) => s + 50 * k + 12 * k + b.lines.length * 33 * k * 1.55 + 44 * k, 0);
    };
    measure();
    const room = H - 300 - (split + 230);
    while (total > room && k > 0.72) { k -= 0.03; measure(); }
    let y = split + 92;
    g.fillStyle = '#b8742a'; g.font = `700 26px ${FONT}`; g.letterSpacing = '5px';
    g.fillText(`PRAY WITH US  ·  ${monthOf(l)}`, x, y); g.letterSpacing = '0px';
    y += 138 - 92 + 46;
    blocks.forEach((b, i) => {
      g.fillStyle = '#c98a3d'; g.font = `300 ${50 * k}px ${FONT}`; g.fillText(String(i + 1).padStart(2, '0'), x, y - 4 * k);
      g.fillStyle = '#1d2b28'; g.font = `700 ${46 * k}px ${FONT}`; g.fillText(b.p.title, x + 80 * k, y);
      y += 50 * k + 12 * k;
      g.fillStyle = '#5b625d'; g.font = `400 ${33 * k}px ${FONT}`;
      b.lines.forEach(s => { g.fillText(s, x + 80 * k, y); y += 33 * k * 1.55; });
      y += 44 * k;
    });
    g.fillStyle = '#9a9a92'; g.font = `500 24px ${FONT}`; g.letterSpacing = '2px';
    g.fillText('ONE TO BEYOND  ·  ABIDJAN, CÔTE D’IVOIRE', x, H - 270); g.letterSpacing = '0px';
  }

  // ③ 유리 카드 — 사진 전체 위에 흐린 반투명 카드
  function drawGlass(g, l, bmp) {
    g.fillStyle = DEEP; g.fillRect(0, 0, W, H);
    cover(g, bmp, 0, 0, W, H);
    const ps = prayersOf(l), cx = 70, cw = W - 140, x = cx + 64, maxW = cw - 128 - 74;
    let k = 1, blocks, total;
    const measure = () => {
      blocks = ps.map(p => { g.font = `400 ${32 * k}px ${FONT}`; return { p, lines: wrap(g, p.body, maxW) }; });
      total = 170 + blocks.reduce((s, b) => s + 48 * k + 10 * k + b.lines.length * 32 * k * 1.5 + 40 * k, 0) + 30;
    };
    measure();
    while (total > H - 300 - 1020 && k > 0.72) { k -= 0.03; measure(); }
    const cy = H - 300 - total;
    // 흐린 유리: 카드 자리만 사진을 흐리게 다시 그림
    g.save(); rrect(g, cx, cy, cw, total, 48); g.clip();
    if (bmp && 'filter' in g) { g.filter = 'blur(28px)'; cover(g, bmp, -40, -40, W + 80, H + 80); g.filter = 'none'; }
    g.fillStyle = 'rgba(12,32,30,.48)'; g.fillRect(cx, cy, cw, total);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2; rrect(g, cx + 1, cy + 1, cw - 2, total - 2, 47); g.stroke();
    g.textBaseline = 'top'; shadow(g, false);
    let y = cy + 64;
    g.fillStyle = GOLD; g.font = `600 26px ${FONT}`; g.letterSpacing = '5px';
    g.fillText(`PRAY WITH US  ·  ${monthOf(l)}`, x, y); g.letterSpacing = '0px';
    y += 106;
    blocks.forEach((b, i) => {
      g.fillStyle = GOLD; g.font = `300 ${48 * k}px ${FONT}`; g.fillText(String(i + 1).padStart(2, '0'), x, y - 4 * k);
      g.fillStyle = '#fff'; g.font = `700 ${44 * k}px ${FONT}`; g.fillText(b.p.title, x + 74, y);
      y += 48 * k + 10 * k;
      g.fillStyle = 'rgba(255,255,255,.82)'; g.font = `400 ${32 * k}px ${FONT}`;
      b.lines.forEach(s => { g.fillText(s, x + 74, y); y += 32 * k * 1.5; });
      y += 40 * k;
    });
  }

  const STYLES = { minimal: drawMinimal, postcard: drawPostcard, glass: drawGlass };
  async function build(l, photoUrl, style = 'minimal') {
    const fontsReady = document.fonts ? Promise.all(['300 46px', '400 33px', '600 54px', '700 68px'].map(f => document.fonts.load(`${f} ${FONT}`, '기도 PRAY'))).catch(() => {}) : null;
    const [bmp] = await Promise.all([photoUrl ? loadBitmap(photoUrl).catch(() => null) : null, fontsReady]);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    (STYLES[style] || drawMinimal)(g, l, bmp);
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

  window.OTBWallpaper = { photosOf, build, save, isPhone, STYLES: Object.keys(STYLES) };
})();
