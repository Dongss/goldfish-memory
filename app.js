/*
 * 金鱼记事本 Goldfish Pad
 *
 * 这个文件里没有 fetch、XMLHttpRequest、WebSocket、localStorage、
 * sessionStorage、IndexedDB 或 cookie。写下的内容只存在于页面上的
 * 那个文本框里，金鱼吃掉之后就没有了。
 */
(() => {
  'use strict';

  const I18N = window.GOLDFISH_I18N; // 文案在 i18n.js 里

  const SPAN_SECONDS = [7, 30, 120];

  const $ = (id) => document.getElementById(id);
  const tank = $('tank');
  const mirror = $('mirror');
  const swim = $('swim');
  const fishEl = $('fish');
  const statusEl = $('status');
  const announceEl = $('announce');
  const copyBtn = $('copy');
  const forgetBtn = $('forget');
  const langRoot = $('lang');
  const langButton = $('lang-button');
  const langList = $('lang-list');
  const langLabel = $('lang-label');
  const langCurrent = $('lang-current');
  const headlineEl = $('headline');
  const radios = Array.from(document.querySelectorAll('input[name="span"]'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let pad = $('pad');

  // 按浏览器的语言偏好挑第一个支持的语言，都不支持就用英文
  function detectLang() {
    const wanted = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (const tag of wanted) {
      const lower = String(tag).toLowerCase();
      if (lower.startsWith('zh')) return /hant|-tw|-hk|-mo/.test(lower) ? 'zh-hant' : 'zh';
      const code = lower.split('-')[0];
      if (I18N[code]) return code;
    }
    return 'en';
  }

  let lang = detectLang();
  let spanIndex = 0;

  // empty: 没有内容；remembering: 有内容，在倒计时；eating: 金鱼正在吃
  let state = 'empty';
  let deadline = 0;
  let lastInputAt = 0;
  let composing = false;
  let flash = null; // { key, until }
  let copyFlash = null; // { key, until }

  // 语言菜单的选项，顺序就是 i18n.js 里的书写顺序
  const langOptions = Object.keys(I18N).map((code) => {
    const option = document.createElement('li');
    option.id = `lang-option-${code}`;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.dataset.lang = code;
    option.lang = I18N[code].htmlLang;
    option.textContent = I18N[code].name;
    langList.appendChild(option);
    return option;
  });

  const now = () => performance.now();
  const t = () => I18N[lang];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /* ---------- 文案 ---------- */

  function applyLang() {
    const d = t();
    document.documentElement.lang = d.htmlLang;
    document.title = d.title(d.spans[spanIndex]);
    headlineEl.textContent = d.headline(d.spans[spanIndex]);
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = d[el.dataset.i18n];
    });
    document.querySelectorAll('[data-span]').forEach((el) => {
      el.textContent = d.spans[Number(el.dataset.span)];
    });
    pad.setAttribute('aria-label', d.padLabel);
    langLabel.textContent = d.langLabel;
    langCurrent.textContent = d.name;
    langCurrent.lang = d.htmlLang;
    langOptions.forEach((option) => {
      option.setAttribute('aria-selected', String(option.dataset.lang === lang));
    });
    forgetBtn.textContent = d.forget;
    render();
  }

  function render() {
    const d = t();
    const time = now();
    const hasText = pad.value !== '';

    let text;
    if (state === 'eating') {
      text = d.statusEating;
    } else if (state === 'remembering') {
      text = d.statusRemember(Math.max(1, Math.ceil((deadline - time) / 1000)));
    } else if (flash && time < flash.until) {
      text = d[flash.key];
    } else {
      text = '';
    }
    if (statusEl.textContent !== text) statusEl.textContent = text;

    const copyText = copyFlash && time < copyFlash.until ? d[copyFlash.key] : d.copy;
    if (copyBtn.textContent !== copyText) copyBtn.textContent = copyText;

    copyBtn.disabled = !hasText;
    forgetBtn.disabled = !hasText || state === 'eating';
    tank.classList.toggle('is-empty', !hasText && !composing);
  }

  function announce(key) {
    announceEl.textContent = t()[key];
  }

  /* ---------- 记与忘 ---------- */

  function spanMs() {
    return SPAN_SECONDS[spanIndex] * 1000;
  }

  function onInput() {
    lastInputAt = now();
    flash = null;
    if (pad.value === '') {
      state = 'empty';
    } else {
      // 吃到一半你又写了：它被吓到，重新开始记
      state = 'remembering';
      deadline = lastInputAt + spanMs();
    }
    fishEl.classList.remove('busy');
    render();
  }

  function bindPad(el) {
    el.addEventListener('input', onInput);
    el.addEventListener('compositionstart', () => {
      composing = true;
      render();
    });
    el.addEventListener('compositionend', () => {
      composing = false;
      onInput();
    });
  }

  let eatRate = 0;
  let eatBudget = 0;
  let eatArrived = false;

  function startEating() {
    if (pad.value === '') return;
    if (reducedMotion.matches || document.hidden) {
      forgetNow('statusForgot');
      return;
    }
    state = 'eating';
    eatRate = Math.max(16, pad.value.length / 4.2);
    eatBudget = 0;
    eatArrived = false;
    fishEl.classList.add('busy');
    announce('announceEating');
    render();
  }

  // 换一个全新的文本框，这样连浏览器的“撤销”记录也一起丢掉
  function resetPad() {
    const hadFocus = document.activeElement === pad;
    const fresh = pad.cloneNode(false);
    fresh.value = '';
    pad.value = '';
    pad.replaceWith(fresh);
    pad = fresh;
    bindPad(pad);
    if (hadFocus) pad.focus({ preventScroll: true });
  }

  function forgetNow(flashKey) {
    resetPad();
    state = 'empty';
    fishEl.classList.remove('busy');
    flash = { key: flashKey, until: now() + 2800 };
    announce('announceForgot');
    render();
  }

  function bite(count) {
    const value = pad.value;
    let end = Math.max(0, value.length - count);
    if (end > 0) {
      const code = value.charCodeAt(end);
      if (code >= 0xdc00 && code <= 0xdfff) end -= 1; // 不把一个 emoji 咬成两半
    }
    pad.value = value.slice(0, end);
    chomp();
    if (end === 0) forgetNow('statusForgot');
  }

  // 逻辑时钟：负责倒计时。页面在后台时动画会停，但忘记不能停。
  function tick() {
    const time = now();
    if (state === 'remembering') {
      if (composing) deadline = time + spanMs();
      if (time >= deadline) startEating();
    } else if (state === 'eating' && document.hidden) {
      forgetNow('statusForgot');
    }
    render();
  }

  /* ---------- 金鱼 ---------- */

  const fish = { x: 0, y: 0, dir: 1, wanderX: 0, restUntil: 0 };
  const box = { w: 0, h: 0, fw: 104, fh: 73, mouth: 45 };
  const marker = document.createElement('span');
  marker.textContent = '​';

  function measure() {
    box.w = tank.clientWidth;
    box.h = tank.clientHeight;
    box.fw = fishEl.offsetWidth || 104;
    box.fh = fishEl.offsetHeight || box.fw * 0.7;
    box.mouth = box.fw * 0.435;
    mirror.style.width = `${pad.clientWidth}px`;
    if (!fish.x) {
      fish.x = box.w * 0.74;
      fish.y = floorY();
      fish.wanderX = fish.x;
    }
    fish.x = clamp(fish.x, 0, box.w);
    fish.y = clamp(fish.y, 0, box.h);
    if (reducedMotion.matches) drawFish(0);
  }

  function floorY() {
    return box.h - box.fh / 2 - 16;
  }

  // 文本末尾在鱼缸里的坐标
  function endOfText() {
    mirror.textContent = pad.value;
    mirror.appendChild(marker);
    return {
      x: marker.offsetLeft,
      y: marker.offsetTop + marker.offsetHeight / 2 - pad.scrollTop,
    };
  }

  function swimTo(tx, ty, maxSpeed, dt, gain = 7) {
    const dx = tx - fish.x;
    const dy = ty - fish.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return dist;
    const step = Math.min(dist, Math.min(maxSpeed, dist * gain + 14) * dt);
    fish.x += (dx / dist) * step;
    fish.y += (dy / dist) * step;
    if (Math.abs(dx) > 10) fish.dir = dx > 0 ? 1 : -1;
    return dist - step;
  }

  function drawFish(time) {
    const bob = reducedMotion.matches ? 0 : Math.sin(time / 520) * 2.5;
    const x = fish.x - box.fw / 2;
    const y = fish.y - box.fh / 2 + bob;
    fishEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    fishEl.classList.toggle('left', fish.dir < 0);
  }

  let chompTimer = 0;
  let lastBubbleAt = 0;

  function chomp() {
    fishEl.classList.add('chomp');
    clearTimeout(chompTimer);
    chompTimer = setTimeout(() => fishEl.classList.remove('chomp'), 90);

    const time = now();
    if (time - lastBubbleAt < 110) return;
    lastBubbleAt = time;
    const size = 5 + Math.random() * 7;
    const bubble = document.createElement('span');
    bubble.className = 'bubble';
    bubble.style.width = `${size}px`;
    bubble.style.height = `${size}px`;
    bubble.style.left = `${fish.x + fish.dir * box.mouth - size / 2}px`;
    bubble.style.top = `${fish.y - size / 2}px`;
    bubble.style.setProperty('--dx', `${(Math.random() * 28 - 14).toFixed(0)}px`);
    bubble.addEventListener('animationend', () => bubble.remove());
    swim.appendChild(bubble);
  }

  let lastFrame = 0;

  function frame(time) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (time - lastFrame) / 1000 || 0);
    lastFrame = time;
    if (reducedMotion.matches || !box.w) return;

    if (state === 'eating') {
      pad.scrollTop = pad.scrollHeight;
      const end = endOfText();
      // 嘴对准最后一个字：鱼在文字右边，朝左
      const tx = clamp(end.x + 4 + box.mouth, box.fw * 0.3, box.w + box.fw * 0.3);
      const ty = clamp(end.y, box.fh * 0.4, box.h - box.fh * 0.4);
      const left = swimTo(tx, ty, 1200, dt, 20);
      if (left < 18) {
        fish.dir = -1;
        eatArrived = true;
      }
      // 游到第一口之后就不停嘴，换行时边追边吃，长文也能在几秒内吃完
      if (eatArrived) {
        eatBudget += eatRate * dt;
        const count = Math.floor(eatBudget);
        if (count > 0) {
          eatBudget -= count;
          bite(count);
        }
      }
    } else if (
      state === 'remembering' &&
      deadline - time < Math.min(2600, spanMs() * 0.4) &&
      time - lastInputAt > 500
    ) {
      // 快忘了：它慢慢凑到文字末尾旁边等着
      const end = endOfText();
      const tx = clamp(end.x + box.mouth + 44, box.fw / 2, box.w - box.fw * 0.2);
      const ty = clamp(end.y + 26, box.fh / 2, box.h - box.fh / 2);
      const left = swimTo(tx, ty, 190, dt);
      if (left < 12) fish.dir = -1;
    } else {
      // 平时在缸底来回游
      const lo = box.fw / 2 + 14;
      const hi = box.w - box.fw / 2 - 14;
      if (Math.abs(fish.x - fish.wanderX) < 6 && Math.abs(fish.y - floorY()) < 6) {
        if (!fish.restUntil) {
          fish.restUntil = time + 600 + Math.random() * 2200;
        } else if (time > fish.restUntil) {
          fish.restUntil = 0;
          const reach = (hi - lo) * (0.3 + Math.random() * 0.7);
          const goRight = fish.x < (lo + hi) / 2 ? Math.random() < 0.8 : Math.random() < 0.2;
          fish.wanderX = clamp(fish.x + (goRight ? reach : -reach), lo, hi);
        }
      }
      swimTo(clamp(fish.wanderX, lo, hi), floorY(), state === 'empty' && flash ? 260 : 46, dt);
    }

    drawFish(time);
  }

  /* ---------- 按钮 ---------- */

  async function copyText() {
    const text = pad.value;
    if (!text) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (err) {
      // 某些环境（比如直接打开本地文件）没有剪贴板接口，退回老办法
      const start = pad.selectionStart;
      const end = pad.selectionEnd;
      pad.select();
      try {
        ok = document.execCommand('copy');
      } catch (err2) {
        ok = false;
      }
      pad.setSelectionRange(start, end);
    }
    copyFlash = { key: ok ? 'copied' : 'copyFailed', until: now() + (ok ? 1600 : 3200) };
    render();
  }

  copyBtn.addEventListener('click', copyText);
  forgetBtn.addEventListener('click', startEating);

  /* ---------- 语言菜单 ---------- */

  // 不用系统自带的 <select>：它在 macOS 上会把当前选中项对齐到按钮位置，
  // 每次展开的方向都不一样。这里自己画，永远从按钮下方按固定顺序展开。
  let langActive = 0;

  function setLangActive(index, reveal) {
    langActive = (index + langOptions.length) % langOptions.length;
    langOptions.forEach((option, i) => option.classList.toggle('is-active', i === langActive));
    langList.setAttribute('aria-activedescendant', langOptions[langActive].id);
    if (reveal) langOptions[langActive].scrollIntoView({ block: 'nearest' });
  }

  function openLangMenu() {
    langList.hidden = false;
    langButton.setAttribute('aria-expanded', 'true');
    // 按钮靠左时（窄屏换行后），菜单改为左对齐，免得伸出屏幕
    langRoot.classList.remove('align-left');
    if (langList.getBoundingClientRect().left < 8) langRoot.classList.add('align-left');
    // 用按钮下方的全部空间，尽量一屏放下所有语言；展开时总是从第一项开始
    const room = window.innerHeight - langButton.getBoundingClientRect().bottom - 20;
    langList.style.maxHeight = `${Math.max(200, room)}px`;
    langList.scrollTop = 0;
    setLangActive(Math.max(0, langOptions.findIndex((option) => option.dataset.lang === lang)), false);
    langList.focus({ preventScroll: true });
  }

  function closeLangMenu(returnFocus) {
    if (langList.hidden) return;
    langList.hidden = true;
    langButton.setAttribute('aria-expanded', 'false');
    langList.removeAttribute('aria-activedescendant');
    if (returnFocus) langButton.focus({ preventScroll: true });
  }

  function chooseLang(code) {
    closeLangMenu(true);
    if (!I18N[code] || code === lang) return;
    lang = code;
    applyLang();
  }

  // Safari 点按钮时不会把焦点给按钮，菜单会先因为失焦而收起；
  // 所以在按下的那一刻记住菜单是不是开着，免得一收一开
  let langWasOpen = false;
  langButton.addEventListener('pointerdown', () => {
    langWasOpen = !langList.hidden;
  });
  langButton.addEventListener('click', (event) => {
    const wasOpen = event.detail === 0 ? !langList.hidden : langWasOpen;
    if (wasOpen) closeLangMenu(true);
    else openLangMenu();
  });

  langButton.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openLangMenu();
    }
  });

  langList.addEventListener('click', (event) => {
    const option = event.target.closest('[role="option"]');
    if (option) chooseLang(option.dataset.lang);
  });

  langList.addEventListener('mousemove', (event) => {
    const option = event.target.closest('[role="option"]');
    const index = langOptions.indexOf(option);
    if (index >= 0 && index !== langActive) setLangActive(index, false);
  });

  langList.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === 'ArrowDown') setLangActive(langActive + 1, true);
    else if (key === 'ArrowUp') setLangActive(langActive - 1, true);
    else if (key === 'Home') setLangActive(0, true);
    else if (key === 'End') setLangActive(langOptions.length - 1, true);
    else if (key === 'Enter' || key === ' ') chooseLang(langOptions[langActive].dataset.lang);
    else if (key === 'Escape') closeLangMenu(true);
    else if (key === 'Tab') {
      closeLangMenu(false);
      return;
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // 按字母跳到以它开头的语言
      const letter = key.toLocaleLowerCase();
      for (let step = 1; step <= langOptions.length; step += 1) {
        const index = (langActive + step) % langOptions.length;
        if (langOptions[index].textContent.toLocaleLowerCase().startsWith(letter)) {
          setLangActive(index, true);
          break;
        }
      }
    } else {
      return;
    }
    event.preventDefault();
  });

  // 点到菜单外面，或者焦点离开，就收起
  document.addEventListener('pointerdown', (event) => {
    if (!langRoot.contains(event.target)) closeLangMenu(false);
  });
  langRoot.addEventListener('focusout', (event) => {
    if (!langRoot.contains(event.relatedTarget)) closeLangMenu(false);
  });

  radios.forEach((radio, index) => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      spanIndex = index;
      if (state === 'remembering') deadline = now() + spanMs();
      applyLang();
    });
  });

  // 点鱼缸的任何地方都能开始写
  tank.addEventListener('click', (event) => {
    if (event.target !== pad) pad.focus();
  });

  /* ---------- 页面生命周期 ---------- */

  // 离开页面时清空，避免浏览器在“后退”时把内容恢复回来
  window.addEventListener('pagehide', () => {
    pad.value = '';
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted || pad.value !== '') {
      resetPad();
      state = 'empty';
      render();
    }
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(measure).observe(tank);
  } else {
    window.addEventListener('resize', measure);
  }
  reducedMotion.addEventListener('change', measure);

  /* ---------- 启动 ---------- */

  radios.forEach((radio, index) => {
    radio.checked = index === 0;
  });
  pad.value = '';
  bindPad(pad);
  applyLang();
  measure();
  drawFish(0);
  setInterval(tick, 200);
  requestAnimationFrame(frame);
})();
