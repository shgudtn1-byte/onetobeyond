'use strict';
// 편지 배경음악 (편지 data.bgm = { url, title })
// 브라우저는 방문자가 화면을 누르기 전에는 소리를 막아요. 그래서 처음 누르는 순간 잔잔하게 시작하고,
// 화면 구석 버튼으로 언제든 끄고 켤 수 있어요. 끈 선택은 이 기기에 기억해요.
// 편지 속 영상을 틀면 음악은 멈춰요.
(function () {
  const R = window.OTBRender;
  const OFF_KEY = 'onetobeyond-bgm-off';
  const VOL = 0.35;
  let audio = null, btn = null, url = '', title = '', activated = false, fadeT = 0, resumeOnShow = false;

  const isOff = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch { return false; } };
  const setOff = v => { try { v ? localStorage.setItem(OFF_KEY, '1') : localStorage.removeItem(OFF_KEY); } catch {} };
  const playing = () => !!audio && !audio.paused;

  function paint() {
    if (!btn) return;
    const on = playing();
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', (on ? '배경음악 끄기' : '배경음악 켜기') + (title ? ` (${title})` : ''));
    btn.title = title || '배경음악';
    btn.innerHTML = on
      ? '<span class="bgm-eq" aria-hidden="true"><i></i><i></i><i></i></span><span>음악 끄기</span>'
      : '<span aria-hidden="true">♪</span><span>음악 켜기</span>';
  }

  // iOS는 볼륨을 코드로 바꿀 수 없어서 서서히 커지기/작아지기는 다른 기기에서만 돼요.
  function fade(to, ms, done) {
    clearInterval(fadeT);
    const from = audio.volume, steps = Math.max(1, Math.round(ms / 50));
    let i = 0;
    fadeT = setInterval(() => {
      i++;
      try { audio.volume = Math.min(1, Math.max(0, from + (to - from) * i / steps)); } catch {}
      if (i >= steps) { clearInterval(fadeT); done && done(); }
    }, 50);
  }

  function play() {
    if (!audio) return Promise.resolve(false);
    try { audio.volume = 0; } catch {}
    const p = audio.play();
    return Promise.resolve(p).then(() => { fade(VOL, 1500); paint(); return true; }, () => { paint(); return false; });
  }
  function stop(fast) {
    if (!playing()) return paint();
    if (fast) { clearInterval(fadeT); audio.pause(); return paint(); }
    fade(0, 400, () => { audio.pause(); paint(); });
  }

  // 화면을 처음 누르는(또는 키를 누르는) 순간 시작
  const FIRST = ['pointerup', 'touchend', 'keydown'];
  function onFirst(e) {
    if (activated) return;
    if (e.target && e.target.closest && e.target.closest('.bgm-btn, video, audio')) return;
    if (!audio || isOff()) return;
    play().then(ok => { if (ok) { activated = true; FIRST.forEach(t => document.removeEventListener(t, onFirst, true)); } });
  }
  FIRST.forEach(t => document.addEventListener(t, onFirst, true));

  document.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest('.bgm-btn')) return;
    if (playing()) { setOff(true); stop(); }
    else { setOff(false); play().then(ok => { if (ok) activated = true; }); }
  });

  // 영상을 틀면 음악 멈춤
  document.addEventListener('play', e => { if (e.target && e.target.tagName === 'VIDEO') stop(true); }, true);

  // 다른 앱/탭으로 가면 멈추고, 돌아오면 이어서
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { resumeOnShow = playing(); if (resumeOnShow) stop(true); }
    else if (resumeOnShow && !isOff()) { resumeOnShow = false; play(); }
  });

  window.OTBBgm = {
    set(letter) {
      const next = R.safeUrl(letter && letter.bgm && letter.bgm.url) || '';
      title = (letter && letter.bgm && letter.bgm.title) || '';
      if (!next) {
        if (audio) { stop(true); audio.removeAttribute('src'); audio = null; }
        url = '';
        if (btn) { btn.remove(); btn = null; }
        return;
      }
      if (next !== url) {
        const wasPlaying = playing();
        if (audio) { stop(true); audio.removeAttribute('src'); }
        audio = new Audio();
        audio.loop = true;
        audio.preload = 'none';
        audio.src = next;
        url = next;
        if ((wasPlaying || activated) && !isOff()) play();
      }
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bgm-btn';
        document.body.appendChild(btn);
      }
      paint();
    },
  };
})();
