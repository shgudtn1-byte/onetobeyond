'use strict';
// 기도편지 → Word(.docx) 내려받기 (2026-12-09).
// 프린트해서 나눠 주고 싶다는 요청으로 만듦. 외부 라이브러리 없이 브라우저에서
// 글·사진을 그대로 담은 .docx(zip)를 만든다. 영상은 넣을 수 없어 안내 문구만 남김.
(function () {
  const R = window.OTBRender;
  const xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const CM = 360000; // EMU per cm
  const FONT = 'Malgun Gothic';
  const ACCENT = '8B6B3D';

  // ---------- zip (store, no compression) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const csize = central.reduce((s, p) => s + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  // ---------- images: fetch → JPEG (최대 1600px) ----------
  async function loadImage(url) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return null;
      const bmp = await createImageBitmap(await res.blob());
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
      return { data: new Uint8Array(await blob.arrayBuffer()), w, h };
    } catch { return null; }
  }

  // ---------- builder ----------
  function Doc(spacing) {
    const body = [], media = [];
    const line = Math.round((Number(spacing) || 1.75) * 240 * 0.9); // 화면보다 조금 좁게(인쇄용)
    const run = (text, o = {}) => {
      const pr = [`<w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}"/>`];
      if (o.b) pr.push('<w:b/>'); if (o.i) pr.push('<w:i/>'); if (o.u) pr.push('<w:u w:val="single"/>');
      if (o.color) pr.push(`<w:color w:val="${o.color}"/>`);
      if (o.sz) pr.push(`<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>`);
      if (o.spacing) pr.push(`<w:spacing w:val="${o.spacing}"/>`);
      const segs = String(text).split('\n');
      return `<w:r><w:rPr>${pr.join('')}</w:rPr>${segs.map((s, i) => (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xe(s)}</w:t>`).join('')}</w:r>`;
    };
    const para = (runs, o = {}) => {
      const pr = [];
      if (o.align) pr.push(`<w:jc w:val="${o.align}"/>`);
      pr.push(`<w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 160}" w:line="${o.line ?? line}" w:lineRule="auto"/>`);
      if (o.indent) pr.push(`<w:ind w:left="${o.indent}" w:right="${o.indent}"/>`);
      if (o.shade) pr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${o.shade}"/>`);
      if (o.keepNext) pr.push('<w:keepNext/>');
      if (o.pageBreak) pr.push('<w:pageBreakBefore/>');
      body.push(`<w:p><w:pPr>${pr.join('')}</w:pPr>${Array.isArray(runs) ? runs.join('') : runs}</w:p>`);
    };
    const image = (img, maxW = 15, maxH = 12) => {
      const n = media.length + 1, rid = 'rIdImg' + n;
      media.push({ name: `image${n}.jpg`, data: img.data, rid });
      let w = maxW * CM, h = w * img.h / img.w;
      if (h > maxH * CM) { h = maxH * CM; w = h * img.w / img.h; }
      w = Math.round(w); h = Math.round(h);
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    };
    return { run, para, image, body, media, line };
  }

  // 편지 본문 HTML(이미 sanitize된 것) → Word 문단
  function htmlToParas(doc, html, base = {}) {
    const root = new DOMParser().parseFromString(`<div>${R.sanitize(html || '')}</div>`, 'text/html').body.firstChild;
    const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE']);
    const SIZES = { 'fs-s': 18, 'fs-l': 28, 'fs-xl': 34 };
    let runs = [], align = null;
    const flush = () => { if (runs.length) doc.para(runs, { align }); runs = []; align = null; };
    const hex = c => { const m = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c || ''); if (m) return [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, '0')).join('').toUpperCase(); const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c || ''); if (!h) return null; return (h[1].length === 3 ? h[1].replace(/./g, x => x + x) : h[1]).toUpperCase(); };
    const walk = (node, fmt) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) { const t = n.nodeValue.replace(/\r/g, ''); if (t) runs.push(doc.run(t, fmt)); continue; }
        if (n.nodeType !== 1) continue;
        const tag = n.tagName, f = { ...fmt };
        if (tag === 'BR') { runs.push('<w:r><w:br/></w:r>'); continue; }
        if (tag === 'B' || tag === 'STRONG' || /^H\d$/.test(tag)) f.b = true;
        if (tag === 'I' || tag === 'EM') f.i = true;
        if (tag === 'U') f.u = true;
        const st = n.style || {};
        if (st.color) f.color = hex(st.color) || f.color;
        const px = /^(\d+(?:\.\d+)?)px$/.exec(st.fontSize || '');
        if (px) f.sz = Math.round(+px[1] * 1.5); // px → half-points (×0.75×2)
        if (SIZES[n.className]) f.sz = SIZES[n.className];
        if (st.fontStyle === 'italic') f.i = true;
        if (BLOCKS.has(tag)) {
          flush();
          const ta = st.textAlign; align = ta === 'center' ? 'center' : ta === 'right' ? 'right' : null;
          walk(n, f); flush();
        } else walk(n, f);
      }
    };
    walk(root, base); flush();
  }

  async function build(l, onProgress) {
    const doc = Doc(R.spacingOf ? R.spacingOf(l) : '1.75');
    const { run, para, image } = doc;
    const safe = u => R.safeUrl(u);
    const urls = [];
    const addUrl = u => { if (safe(u) && !urls.includes(safe(u))) urls.push(safe(u)); };
    addUrl(l.cover);
    (l.sections || []).forEach(s => (s.photos || []).forEach(p => p.kind !== 'video' && addUrl(p.url)));
    (l.gallery || []).forEach(g => g.kind !== 'video' && addUrl(g.url));
    const imgs = {};
    let done = 0;
    await Promise.all(urls.map(async u => { imgs[u] = await loadImage(new URL(u, location.href).href); onProgress?.(++done, urls.length); }));
    const pic = (u, maxW, maxH) => imgs[safe(u)] ? image(imgs[safe(u)], maxW, maxH) : '';
    const caption = t => t && para(run(t, { sz: 18, color: '6F746C' }), { align: 'center', after: 280 });
    const videoNote = t => para(run('▶ 영상' + (t ? ` · ${t}` : '') + ' — 사이트(onetobeyond.org)에서 볼 수 있어요.', { sz: 18, color: '6F746C', i: true }), { align: 'center', after: 280 });

    // 머리
    para(run(`LETTRE DE PRIÈRE · NO. ${pad(l.issue || 1)}`, { sz: 18, color: ACCENT, b: true, spacing: 40 }), { after: 120 });
    para(run(String(l.title || ''), { sz: 48, b: true }), { after: 160, line: 300 });
    if (l.subtitle) para(run(String(l.subtitle), { sz: 24, color: '555555' }), { after: 160 });
    para(run(`${String(l.date || '').replaceAll('-', '. ')}  ·  ABIDJAN, CÔTE D’IVOIRE`, { sz: 16, color: '888888', spacing: 20 }), { after: 280 });
    if (imgs[safe(l.cover)]) para(pic(l.cover, 16, 11), { align: 'center', after: 360 });

    // 본문
    para(run('사랑하는 동역자 여러분께,', { b: true, color: ACCENT }), { after: 200 });
    htmlToParas(doc, l.intro);
    (l.sections || []).forEach((s, i) => {
      para([run(pad(i + 1) + '  ', { color: ACCENT, sz: 28 }), run(String(s.title || ''), { b: true, sz: 28 })], { before: 360, after: 200, keepNext: true });
      htmlToParas(doc, s.html);
      (s.photos || []).filter(p => safe(p.url)).forEach(p => {
        if (p.kind === 'video') return videoNote(p.caption);
        if (!imgs[safe(p.url)]) return;
        para(pic(p.url, 14, 11), { align: 'center', before: 120, after: p.caption ? 60 : 280, keepNext: !!p.caption });
        caption(p.caption);
      });
    });
    if (l.quote) para(run(`“${l.quote}”`, { sz: 26, i: true }), { before: 240, after: 240, indent: 400, shade: 'F0EEE8' });

    // 기도제목
    const prayers = l.prayers || [];
    if (prayers.length) {
      para(run('함께 기도해 주세요', { b: true, sz: 32 }), { before: 480, after: 240, keepNext: true });
      prayers.forEach((p, i) => {
        para([run(pad(i + 1) + '  ', { color: ACCENT, b: true }), run(String(p.title || ''), { b: true })], { after: 80, keepNext: true });
        if (p.body) para(run(String(p.body), { color: '444444' }), { after: 220 });
      });
    }

    // 일상에 스며든 은혜
    const gallery = (l.gallery || []).filter(g => safe(g.url));
    const videos = (l.videos || []).filter(v => safe(v.url));
    if (gallery.length || videos.length) {
      para(run('일상에 스며든 은혜', { b: true, sz: 32 }), { before: 480, after: 240, keepNext: true });
      gallery.forEach(g => {
        if (g.kind === 'video') return videoNote(g.caption);
        if (!imgs[safe(g.url)]) return;
        para(pic(g.url, 13, 10), { align: 'center', after: g.caption ? 60 : 280, keepNext: !!g.caption });
        caption(g.caption);
      });
      videos.forEach(v => videoNote(v.caption));
    }
    para(run('ONE TO BEYOND · onetobeyond.org', { sz: 16, color: '888888', spacing: 20 }), { align: 'center', before: 480 });

    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${doc.body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${doc.media.map(m => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('')}</Relationships>`;
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
      { name: 'word/document.xml', data: documentXml },
      { name: 'word/styles.xml', data: styles },
      { name: 'word/_rels/document.xml.rels', data: rels },
      ...doc.media.map(m => ({ name: 'word/media/' + m.name, data: m.data })),
    ];
    return zip(files);
  }

  async function download(l, onProgress) {
    const blob = await build(l, onProgress);
    const title = String(l.title || '').replace(/\s+/g, ' ').replace(/[\\/:*?"<>|]/g, '').trim();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `기도편지 No.${l.issue || 1} - ${title}.docx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  window.OTBDocx = { build, download };
})();
