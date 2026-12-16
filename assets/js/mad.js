/* ============================================================
   БЕЗУМНАЯ ЧАСТЬ
   1. Глаза в досье следят за курсором.
   2. Консоль CCG по клавише ` (ё) — с настоящими командами.
   3. Режим голода: если archив долго не трогают, он начинает хотеть есть.
   ============================================================ */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const say = (t, ms) => window.KKtoast && KKtoast(t, ms);

  /* ============================================================
     1. СЛЕЖЕНИЕ ГЛАЗАМИ
     ============================================================ */
  (function eyes() {
    if (reduced || !matchMedia('(hover:hover)').matches) return;
    let mx = innerWidth / 2, my = innerHeight / 2;
    let rects = [], dirty = true, moved = false;

    const collect = () => {
      rects = $$('.por').map(svg => ({ svg, g: $('.eye-track', svg), r: null }))
                        .filter(o => o.g);
      dirty = true;
    };
    const measure = () => {
      rects.forEach(o => { o.r = o.svg.getBoundingClientRect(); });
      dirty = false;
    };

    addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; moved = true; }, { passive: true });
    addEventListener('scroll', () => { dirty = true; }, { passive: true });
    addEventListener('resize', () => { dirty = true; }, { passive: true });

    /* список портретов меняется: сетка перерисовывается фильтром и поиском */
    const mo = new MutationObserver(() => { clearTimeout(mo._t); mo._t = setTimeout(collect, 120); });
    mo.observe(document.body, { childList: true, subtree: true });
    collect();

    (function loop() {
      if (moved) {
        if (dirty) measure();
        for (const o of rects) {
          const r = o.r;
          if (!r || r.bottom < -80 || r.top > innerHeight + 80 || !r.width) continue;
          const cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
          const dx = mx - cx, dy = my - cy;
          const d = Math.hypot(dx, dy) || 1;
          /* зрачок уходит максимум на треть радужки — иначе вылезает за веко */
          const k = Math.min(1, d / 420) * (r.width / 200) * 11;
          o.g.setAttribute('transform',
            `translate(${(dx / d * k).toFixed(2)} ${(dy / d * k * 0.62).toFixed(2)})`);
        }
        moved = false;
      }
      requestAnimationFrame(loop);
    })();
  })();

  /* ============================================================
     2. РЕЖИМ ГОЛОДА
     ============================================================ */
  const hunger = (function () {
    let idle = null, grow = null, level = 0, on = false;
    const IDLE = 95000;     // столько тишины до первого урчания
    let note;

    function show() {
      if (on || reduced) return;
      on = true; level = 0;
      document.body.classList.add('hungry');
      note = document.createElement('div');
      note.className = 'hunger-note';
      note.innerHTML = '<span class="jp">腹が減った</span><b>архив давно не ел</b>' +
                       '<i>пошевелись — и он отвлечётся</i>';
      document.body.appendChild(note);
      grow = setInterval(() => {
        level++;
        document.body.style.setProperty('--hunger', Math.min(1, level / 14).toFixed(2));
        if (level === 14) {
          /* терпение кончилось */
          document.body.classList.add('snap');
          setTimeout(() => document.body.classList.remove('snap'), 900);
          if (window.KKcentipede) KKcentipede();
          say('он не дождался');
          stop();
        }
      }, 1400);
    }

    function stop() {
      clearInterval(grow); grow = null;
      if (!on) return;
      on = false; level = 0;
      document.body.classList.remove('hungry');
      document.body.style.setProperty('--hunger', '0');
      if (note) { note.remove(); note = null; }
    }

    function poke() {
      stop();
      clearTimeout(idle);
      idle = setTimeout(show, IDLE);
    }

    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(ev =>
      addEventListener(ev, poke, { passive: true }));
    poke();
    return { show, stop, poke, get on() { return on; } };
  })();


  /* ============================================================
     4. КАГУНЕ ИЗ КУРСОРА
     Зажми кнопку на пустом месте — из точки нажатия вырастут
     щупальца и потянутся за курсором. Отпустил — втянулись.
     ============================================================ */
  (function kagune() {
    if (reduced || !matchMedia('(hover:hover)').matches) return;

    const cv = document.createElement('canvas');
    cv.className = 'kag-layer';
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    let W, H;
    const fit = () => {
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit(); addEventListener('resize', fit);

    const SEG = 24, STRANDS = 3;
    let anchor = null, tip = { x: 0, y: 0 }, grow = 0, alive = false, hold = null, raf = null;
    const strands = Array.from({ length: STRANDS }, (_, s) => ({
      pts: Array.from({ length: SEG }, () => ({ x: 0, y: 0 })),
      ease: 0.34 - s * 0.06,
      phase: s * 2.1,
      w: 13 - s * 3
    }));

    function start(x, y) {
      anchor = { x, y }; tip = { x, y }; grow = 0; alive = true;
      strands.forEach(st => st.pts.forEach(p => { p.x = x; p.y = y; }));
      document.body.classList.add('kagune-out');
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function end() {
      alive = false;
      document.body.classList.remove('kagune-out');
    }

    function frame(t) {
      ctx.clearRect(0, 0, W, H);
      grow += ((alive ? 1 : 0) - grow) * 0.14;
      if (grow < 0.01 && !alive) {
        raf = null; anchor = null;
        return;
      }
      if (anchor) {
        strands.forEach((st, si) => {
          const wob = Math.sin(t / 240 + st.phase) * 16 * grow;
          /* голова тянется к курсору, остальное догоняет с задержкой */
          st.pts[0].x += (tip.x + wob - st.pts[0].x) * st.ease;
          st.pts[0].y += (tip.y - st.pts[0].y) * st.ease;
          for (let i = 1; i < SEG; i++) {
            const a = st.pts[i], b = st.pts[i - 1];
            /* хвост подтягивается к точке нажатия, чтобы щупальце не улетало */
            const k = i / (SEG - 1);
            const tx = b.x * (1 - k * 0.12) + anchor.x * (k * 0.12);
            const ty = b.y * (1 - k * 0.12) + anchor.y * (k * 0.12) + 3;
            a.x += (tx - a.x) * (0.42 - k * 0.16);
            a.y += (ty - a.y) * (0.42 - k * 0.16);
          }

          /* рисуем от хвоста к голове, сужая */
          for (let i = SEG - 1; i > 0; i--) {
            const a = st.pts[i], b = st.pts[i - 1];
            const k = 1 - i / SEG;
            const w = st.w * k * grow;
            if (w < 0.4) continue;
            const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
            g.addColorStop(0, `rgba(92,6,12,${0.5 * grow})`);
            g.addColorStop(1, `rgba(255,31,46,${0.85 * grow})`);
            ctx.strokeStyle = g;
            ctx.lineWidth = w;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
          /* жало */
          const h = st.pts[0], n = st.pts[1];
          const ang = Math.atan2(h.y - n.y, h.x - n.x);
          ctx.fillStyle = `rgba(255,70,80,${0.9 * grow})`;
          ctx.beginPath();
          ctx.moveTo(h.x + Math.cos(ang) * 16 * grow, h.y + Math.sin(ang) * 16 * grow);
          ctx.lineTo(h.x + Math.cos(ang + 2.4) * 7 * grow, h.y + Math.sin(ang + 2.4) * 7 * grow);
          ctx.lineTo(h.x + Math.cos(ang - 2.4) * 7 * grow, h.y + Math.sin(ang - 2.4) * 7 * grow);
          ctx.closePath(); ctx.fill();
          void si;
        });

        /* какухо в точке нажатия */
        const r = 16 * grow;
        const rg = ctx.createRadialGradient(anchor.x, anchor.y, 0, anchor.x, anchor.y, r * 2.4);
        rg.addColorStop(0, `rgba(255,40,52,${0.6 * grow})`);
        rg.addColorStop(1, 'rgba(255,40,52,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(anchor.x, anchor.y, r * 2.4, 0, 6.2832); ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    }

    addEventListener('pointermove', e => { tip.x = e.clientX; tip.y = e.clientY; }, { passive: true });

    addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const t = e.target;
      /* по ссылкам, кнопкам и тексту кликают, а не отращивают кагуне */
      if (t && t.nodeType === 1 && t.closest('a,button,input,select,textarea,label,.term,.seek,.modal,svg'))
        return;
      tip.x = e.clientX; tip.y = e.clientY;
      clearTimeout(hold);
      hold = setTimeout(() => start(e.clientX, e.clientY), 220);
    }, { passive: true });

    ['pointerup', 'pointercancel', 'blur'].forEach(ev =>
      addEventListener(ev, () => { clearTimeout(hold); if (alive) end(); }, { passive: true }));

    window.KKkagune = { start, end, get alive() { return alive; } };
  })();

  /* ============================================================
     3. КОНСОЛЬ CCG
     ============================================================ */
  const box = document.createElement('div');
  box.className = 'term';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Консоль CCG');
  box.innerHTML = `
    <div class="term-card">
      <div class="term-bar">
        <span class="term-dot" aria-hidden="true"></span>
        <span>ТЕРМИНАЛ CCG · УРОВЕНЬ ДОСТУПА 3</span>
        <button class="term-x" type="button" aria-label="Закрыть консоль">✕</button>
      </div>
      <div class="term-out" id="term-out" aria-live="polite"></div>
      <form class="term-in" id="term-form">
        <span class="term-ps" aria-hidden="true">ccg://архив&gt;</span>
        <input id="term-cmd" autocomplete="off" spellcheck="false" aria-label="Команда">
      </form>
    </div>`;
  document.body.appendChild(box);

  const out = $('#term-out', box), form = $('#term-form', box), cmd = $('#term-cmd', box);
  const hist = []; let hp = -1;

  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function print(html, cls) {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.innerHTML = html;
    out.appendChild(p);
    out.scrollTop = out.scrollHeight;
    return p;
  }
  const ok = t => print(esc(t), 'ok');
  const err = t => print(esc(t), 'err');
  const dim = t => print(esc(t), 'dim');

  function openTerm() {
    box.classList.add('on');
    if (!out.children.length) {
      dim('CCG ARCHIVE TERMINAL v0.9 — соединение установлено');
      dim('журнал ведётся. всё, что вы наберёте, останется в деле.');
      print('наберите <b>помощь</b>, чтобы увидеть список команд', 'ok');
    }
    setTimeout(() => cmd.focus(), 40);
  }
  function closeTerm() { box.classList.remove('on'); cmd.blur(); }
  window.KKterm = openTerm;

  $('.term-x', box).addEventListener('click', closeTerm);
  box.addEventListener('click', e => { if (e.target === box) closeTerm(); });

  addEventListener('keydown', e => {
    const t = e.target;
    const typing = t && t.nodeType === 1 && t.closest('input,textarea,[contenteditable]');
    if (e.code === 'Backquote' && !typing) { e.preventDefault(); box.classList.contains('on') ? closeTerm() : openTerm(); }
    else if (e.key === 'Escape' && box.classList.contains('on')) closeTerm();
  });

  cmd.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') { e.preventDefault(); if (hp < hist.length - 1) cmd.value = hist[++hp]; }
    else if (e.key === 'ArrowDown') { e.preventDefault(); hp = Math.max(-1, hp - 1); cmd.value = hp < 0 ? '' : hist[hp]; }
  });

  /* ---------------- вымарывание ---------------- */
  let redacted = [];
  function redactPage(n) {
    const nodes = [];
    const walk = document.createTreeWalker(document.querySelector('main') || document.body,
      NodeFilter.SHOW_TEXT, {
        acceptNode: nd => {
          if (!nd.nodeValue || nd.nodeValue.trim().length < 14) return NodeFilter.FILTER_REJECT;
          if (nd.parentElement.closest('.term, script, style, .seek')) return NodeFilter.FILTER_REJECT;
          const r = nd.parentElement.getBoundingClientRect();
          if (r.bottom < 0 || r.top > innerHeight) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
    let nd; while ((nd = walk.nextNode())) nodes.push(nd);
    if (!nodes.length) return 0;

    let done = 0;
    for (let i = 0; i < n && nodes.length; i++) {
      const node = nodes.splice(Math.floor(Math.random() * nodes.length), 1)[0];
      const words = node.nodeValue.split(/(\s+)/);
      if (words.length < 3) continue;
      const from = Math.floor(Math.random() * Math.max(1, words.length - 5));
      const len = 3 + Math.floor(Math.random() * 6);
      /* режем узел на три части: до / вымаранное / после */
      let start = 0;
      for (let j = 0; j < from; j++) start += words[j].length;
      let end = start;
      for (let j = from; j < Math.min(words.length, from + len); j++) end += words[j].length;
      if (end <= start) continue;
      const mid = node.splitText(start);
      mid.splitText(end - start);
      const span = document.createElement('span');
      span.className = 'redact-live';
      span.textContent = mid.nodeValue;
      mid.replaceWith(span);
      redacted.push(span);
      done++;
    }
    return done;
  }
  function unredact() {
    const n = redacted.length;
    redacted.forEach(s => { s.replaceWith(document.createTextNode(s.textContent)); });
    redacted = [];
    return n;
  }

  /* ---------------- ликвидация ---------------- */
  let killed = [];
  function liquidate() {
    const sel = '.dcard, .qcard, .tcard, .fcard, .mpanel, .tl-item, .arc, .face, .kag-card';
    const alive = $$(sel).filter(el => {
      const r = el.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0 && !el.classList.contains('liquidated');
    });
    if (!alive.length) return null;
    const v = alive[Math.floor(Math.random() * alive.length)];
    v.classList.add('liquidated');
    killed.push(v);
    const name = (v.querySelector('h2, h3') || {}).textContent || 'объект';
    return name.trim();
  }
  function revive() {
    const n = killed.length;
    killed.forEach(el => el.classList.remove('liquidated'));
    killed = [];
    return n;
  }

  /* ---------------- команды ---------------- */
  const HELP = [
    ['помощь', 'этот список'],
    ['найти <что>', 'поиск по всему архиву'],
    ['дело <имя>', 'открыть досье'],
    ['вымарать [n]', 'засекретить строки на этой странице'],
    ['восстановить', 'вернуть вымаранное и ликвидированное'],
    ['ликвидировать', 'убрать случайный объект с экрана'],
    ['сороконожка', 'выпустить'],
    ['кагуне', 'как отрастить своё'],
    ['голод', 'включить режим голода'],
    ['свет', 'вырубить свет на минуту'],
    ['пробуждение', 'переключить тьму и свет'],
    ['счёт', '1000 − 7, вслух'],
    ['статус', 'что сейчас происходит'],
    ['кто я', 'анализ RC-клеток посетителя'],
    ['очистить', 'очистить консоль'],
    ['выход', 'закрыть терминал']
  ];

  function findInArchive(q) {
    const idx = window.KKINDEX || [];
    q = q.toLowerCase();
    return idx.filter(i => i.hay.includes(q)).slice(0, 8);
  }

  function run(line) {
    const raw = line.trim();
    if (!raw) return;
    print('<span class="dim">ccg://архив&gt;</span> ' + esc(raw));
    const [verb, ...rest] = raw.split(/\s+/);
    const arg = rest.join(' ');
    const v = verb.toLowerCase().replace('ё', 'е');

    switch (true) {
      case /^(помощь|help|\?)$/.test(v):
        HELP.forEach(([c, d]) => print(`<b>${esc(c)}</b><span class="dim"> — ${esc(d)}</span>`));
        break;

      case /^(найти|find|поиск)$/.test(v): {
        if (!arg) return err('что искать? например: найти канеки');
        const r = findInArchive(arg);
        if (!r.length) return err('в архиве такого нет');
        ok(`найдено совпадений: ${r.length}`);
        r.forEach(i => print(
          `<span class="dim">[${esc(i.kind)}]</span> <a href="${i.href}">${esc(i.t)}</a>` +
          `<span class="dim"> — ${esc(i.sub)}</span>`));
        break;
      }

      case /^(дело|досье)$/.test(v): {
        if (!arg) return err('чьё дело? например: дело тока');
        const p = (window.PEOPLE || []).find(x =>
          x.name.toLowerCase().includes(arg.toLowerCase()) ||
          (x.alias || '').toLowerCase().includes(arg.toLowerCase()));
        if (!p) return err('такого в картотеке нет');
        ok(`${p.name} · ${p.rate} · ${(window.KAGUNE[p.kagune] || {}).ru || '—'}`);
        dim(p.role);
        print(`открываю дело…`, 'ok');
        setTimeout(() => { location.href = 'characters.html#' + p.id; }, 700);
        break;
      }

      case /^(вымарать|засекретить)$/.test(v): {
        const n = redactPage(Math.min(30, Math.max(1, parseInt(arg) || 6)));
        n ? ok(`вымарано строк: ${n}. так было всегда.`)
          : err('на экране нечего вымарывать — прокрутите к тексту');
        break;
      }

      case /^(восстановить|вернуть)$/.test(v): {
        const a = unredact(), b = revive();
        (a || b) ? ok(`восстановлено: ${a} вымаранных, ${b} ликвидированных`)
                 : dim('восстанавливать нечего');
        break;
      }

      case /^(ликвидировать|зачистить)$/.test(v): {
        const name = liquidate();
        name ? err(`объект «${name}» ликвидирован. дело закрыто.`)
             : dim('в зоне видимости нет целей');
        break;
      }

      case /^(кагуне|какухо)$/.test(v):
        ok('какухо у вас под курсором.');
        dim('зажмите левую кнопку на пустом месте и ведите мышью — вырастет ринкаку.');
        dim('отпустите — втянется. по ссылкам и кнопкам не работает: там обычный клик.');
        break;

      case /^(сороконожка|мукадэ)$/.test(v):
        if (window.KKcentipede) { closeTerm(); KKcentipede(); ok('выпущена'); }
        else err('модуль недоступен');
        break;

      case /^(голод|голодно)$/.test(v):
        closeTerm(); hunger.show(); break;

      case /^(свет|темнота|blackout)$/.test(v):
        document.body.classList.add('blackout');
        closeTerm();
        say('свет вырубили из терминала');
        {
          const move = e => {
            document.body.style.setProperty('--tx', e.clientX + 'px');
            document.body.style.setProperty('--ty', e.clientY + 'px');
          };
          addEventListener('pointermove', move, { passive: true });
          setTimeout(() => {
            document.body.classList.remove('blackout');
            removeEventListener('pointermove', move);
          }, 60000);
        }
        break;

      case /^(пробуждение|тьма|тема)$/.test(v):
        if (window.KKtheme) { KKtheme(!document.body.classList.contains('awakened')); ok('переключено'); }
        else err('модуль темы недоступен');
        break;

      case /^(счет|счёт|1000)$/.test(v): {
        let n = 1000, i = 0;
        const line = print('1000', 'count');
        const t = setInterval(() => {
          n -= 7; i++;
          line.textContent = n;
          if (i >= 14) { clearInterval(t); dim('…дальше ты уже не помнишь'); }
        }, 180);
        break;
      }

      case /^статус$/.test(v):
        ok(`страница: ${location.pathname.split('/').pop() || 'index.html'}`);
        dim(`тема: ${document.body.classList.contains('awakened') ? 'пробуждение' : 'тьма'}`);
        dim(`вымарано: ${redacted.length} · ликвидировано: ${killed.length}`);
        dim(`голод: ${hunger.on ? 'ДА' : 'нет'} · визитов: ${localStorage.getItem('kk_visits') || 1}`);
        break;

      case /^(кто|кто\s*я|whoami)$/.test(v): {
        const visits = +(localStorage.getItem('kk_visits') || 1);
        const rc = 180 + Math.min(900, visits * 37) + Math.floor(Math.random() * 120);
        ok(`RC-уровень посетителя: ${rc}`);
        if (rc < 500) dim('в пределах нормы. вы человек. пока.');
        else if (rc < 1000) print('повышенный фон. рекомендовано наблюдение.', 'err');
        else err('ПОРОГ ПРЕВЫШЕН. ВЫЗВАН ОТДЕЛ.');
        break;
      }

      case /^(очистить|clear|cls)$/.test(v):
        out.innerHTML = ''; break;

      case /^(выход|exit|quit|закрыть)$/.test(v):
        closeTerm(); break;

      default:
        err(`неизвестная команда: ${verb}`);
        dim('наберите «помощь»');
    }
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const line = cmd.value;
    if (line.trim()) { hist.unshift(line.trim()); hp = -1; }
    cmd.value = '';
    run(line);
  });

  /* подсказка про консоль — один раз на посетителя */
  if (!localStorage.getItem('kk_term_hint') && matchMedia('(hover:hover)').matches) {
    setTimeout(() => {
      say('нажми ` — откроется терминал CCG', 5200);
      localStorage.setItem('kk_term_hint', '1');
    }, 9000);
  }
})();
