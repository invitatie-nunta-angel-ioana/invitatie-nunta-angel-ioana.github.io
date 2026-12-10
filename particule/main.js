/* main.js — adaugă animația peste invitație, fără să modifice nimic din ea.
   - Creează singur canvasul (o fâșie fixă în partea de jos a ecranului, transparentă, fără clicuri).
   - Paginile = secțiunile invitației (#page > section); părinții + numărătoarea formează o singură pagină.
     Pe fiecare pagină: verighetele se formează, stau scurt, se desfac și cad, apoi apare săgeata (buton), în ~3,4 s.
     Săgeata parcurge pagina pas cu pas dacă e mai lungă decât ecranul („Drumul nostru”: câțiva pași
     ai mirilor; pergamentul verde: bucată cu bucată) și abia apoi trece la pagina următoare.
     Pe ultima pagină verighetele, mai mari, stau deasupra macilor, cu o sclipire fină la fiecare 5 s.
   - Adaugă (fără să schimbe textele invitației): un îndemn cu un fir auriu și o notă pe „Drumul nostru”,
     un contur auriu care sclipește pe butonul „Indicații” și un mesaj despre Google Maps.
   - Pornește abia după ce se deschide plicul (clasa „opened” pe #page).
   - Versiunea nouă: dacă particule/versiune.txt are alt număr decât ?v= din index.html, pagina se
     reîncarcă o dată, cu ?v=<nou> în adresă, ca telefonul să nu folosească fișiere vechi din memorie;
     formularul de confirmare început se păstrează.
   Parametri de test: ?debug=1 (fps, stare), ?n=… (număr de particule), ?reduce=1 (mod static). */
(function (NP) {
  'use strict';

  /* ---------- versiunea nouă după publicare ----------
     GitHub Pages lasă telefonul să păstreze fișierele 10 minute, iar Chrome pe iPhone redeschide
     adesea tab-ul din memorie. La deschidere și la revenirea în pagină întrebăm serverul (fără
     memorie) ce versiune e publicată; dacă e alta, reîncărcăm o singură dată, cu adresă nouă.
     Invitația pornește din nou de la plic. Dacă invitatul începuse formularul de confirmare,
     ce scrisese se salvează în memoria tab-ului, se pune la loc după reîncărcare, iar după
     deschiderea plicului pagina merge direct la formular. */
  (function () {
    var me = document.currentScript && document.currentScript.src || '';
    var cur = (me.match(/[?&]v=([^&#]+)/) || [])[1];
    var form = document.getElementById('f');
    var FIELDS = ['nume', 'vin', 'adulti', 'copii', 'vegetarian', 'vegan', 'alte', 'msg'];
    var SAVE = 'nfx-formular';

    function el(n) { return form && form.elements[n]; }
    function started() {
      if (!form) return false;
      return FIELDS.some(function (n) {
        var e = el(n);
        if (!e) return false;
        if (e.length && e[0] && e[0].type === 'radio')
          return Array.prototype.some.call(e, function (r) { return r.checked !== r.defaultChecked; });
        if (e.tagName === 'SELECT')
          return Array.prototype.some.call(e.options, function (o) { return o.selected !== o.defaultSelected; });
        return e.value !== e.defaultValue;
      });
    }
    function save() {
      var d = {};
      FIELDS.forEach(function (n) { var e = el(n); if (e) d[n] = e.value; });
      sessionStorage.setItem(SAVE, JSON.stringify(d));
    }
    function restore() {
      var raw = null;
      try { raw = sessionStorage.getItem(SAVE); sessionStorage.removeItem(SAVE); } catch (e) { return; }
      if (!raw || !form) return;
      var d; try { d = JSON.parse(raw); } catch (e) { return; }
      FIELDS.forEach(function (n) {
        var e = el(n);
        if (!e || d[n] == null) return;
        if (e.length && e[0] && e[0].type === 'radio') {
          Array.prototype.forEach.call(e, function (r) { r.checked = r.value === d[n]; });
          e[0].dispatchEvent(new Event('change'));   // afișează sau ascunde câmpurile pentru „Da”
        } else {
          e.value = d[n];
        }
      });
      if (el('adulti')) el('adulti').dispatchEvent(new Event('change')); // butoanele +/- ale meniurilor, după toate valorile
      form.dispatchEvent(new Event('input'));
      // după deschiderea plicului, direct la formular
      var pg = document.getElementById('page'), rsvp = document.getElementById('rsvp');
      if (!pg || !rsvp) return;
      var mo = new MutationObserver(function () {
        if (!pg.classList.contains('opened')) return;
        mo.disconnect();
        setTimeout(function () { rsvp.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 400);
      });
      mo.observe(pg, { attributes: true, attributeFilter: ['class'] });
    }

    function check() {
      fetch('particule/versiune.txt?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (t) {
          var v = t.trim();
          if (!v || v === cur) return;
          var key = 'nfx-v-' + v;
          try {
            if (sessionStorage.getItem(key)) return;   // o singură reîncărcare pentru fiecare versiune
            sessionStorage.setItem(key, '1');
            if (started()) save();
          } catch (e) { return; }
          var u = new URL(location.href);
          u.searchParams.set('v', v);
          location.replace(u.toString());               // păstrează #numele invitatului
        })
        .catch(function () {});
    }

    restore();
    if (!cur || !window.fetch) return;
    check();
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) check(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
  })();

  var page = document.getElementById('page');
  var sections = page ? Array.prototype.slice.call(page.querySelectorAll(':scope > section')) : [];
  if (!sections.length) return;

  var qs = new URLSearchParams(location.search);
  var DEBUG = qs.get('debug') === '1';
  // ?inel=15 fixează raza verighetelor în px CSS (pentru simulare / alegerea mărimii).
  var ringPx = parseFloat(qs.get('inel'));
  NP.config = NP.config || {};
  if (ringPx >= 6 && ringPx <= 40) NP.config.ringSize = ringPx;

  var canvas = document.createElement('canvas');
  canvas.className = 'nfx';
  canvas.setAttribute('aria-hidden', 'true');
  if (!canvas.getContext) return;
  document.body.appendChild(canvas);

  // Inelele sunt mici, deci ajung puține particule. Valori de start, NEVERIFICAT pe telefoane.
  function pickCount() {
    var forced = parseInt(qs.get('n'), 10);
    if (forced > 0) return Math.min(forced, 4000);
    var mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    return (mem <= 2 || cores <= 2) ? 180 : 280;
  }

  var engine = new NP.Engine(canvas, pickCount());

  /* Ultima pagină: verighetele mari stau în spațiul liber dintre textul de jos și maci.
     Stratul lor se desenează o singură dată, centrat în fâșie; la fiecare cadru e mutat (offY) exact
     în mijlocul spațiului liber, citit din pagină, deci urmează pagina și la o derulare mică în sus. */
  var endSec = sections[sections.length - 1], BIG = 40;   // raza exterioară, px CSS (cele obișnuite: 24)
  NP.config.final = { size: BIG, cyFromBottom: 150 };
  function finalOffset() {
    var field = endSec.querySelector('.field'), g = engine.geo && engine.geo.big;
    if (!field || !g) return 0;
    // ultimul element vizibil de deasupra macilor (creditul muzicii poate fi ascuns -> atunci data)
    var el = field.previousElementSibling, cb = null;
    for (; el; el = el.previousElementSibling) {
      var r = el.getBoundingClientRect();
      if (r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el).opacity !== 0) { cb = r.bottom; break; }
    }
    var fr = field.getBoundingClientRect();
    if (cb === null) cb = fr.top - 120;
    var spot = (cb + fr.top + fr.height * 0.5) / 2;         // pe la jumătatea câmpului încep florile din desen
    var canvasTop = canvas.getBoundingClientRect().top;
    var off = (spot - canvasTop) * engine.dpr - g.cy;
    return Math.max(off, 6 * engine.dpr - g.box.y0);          // să nu iasă pe sus din fâșie
  }
  var reduce = qs.get('reduce') === '1' ? { matches: true } : window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- pagina curentă ----------
     Pagina = ultima secțiune al cărei început a trecut de linia aflată la 30% din înălțimea ecranului.
     Așa și secțiunile scurte (numărătoarea) devin „pagina curentă” când săgeata duce la ele.
     Jos de tot în document = ultima pagină (secțiunea finală poate fi mai scundă decât ecranul).
     Se recalculează doar după derulare / redimensionare (o citire de layout, nu în fiecare cadru). */
  // Pagini = grupuri de secțiuni: secțiunea cu numărătoarea (.cd) se alipește celei de dinainte (părinții).
  var RESERVE = 104;   // locul de jos ocupat de verighete / săgeată, px CSS
  var pages = [], pageOf = [];
  sections.forEach(function (sec, i) {
    if (i > 0 && sec.querySelector('.cd')) pages[pages.length - 1].push(sec);
    else pages.push([sec]);
    pageOf[i] = pages.length - 1;
  });
  // părinții + numărătoarea: spațiile dintre ele mai strânse, ca să încapă împreună pe ecranul telefonului
  pages.forEach(function (g) { if (g.length > 1) { g[0].classList.add('nfx-pg-a'); g[g.length - 1].classList.add('nfx-pg-b'); } });
  /* Pagina cu părinții + numărătoarea ocupă exact un ecran: părinții încep sus, nașii vin spre mijloc,
     numărătoarea jos, iar sub ea rămâne locul verighetelor / săgeții. Spațiul liber se împarte între
     blocuri, ca să nu se vadă bucăți din paginile vecine.
     Ecranul = cea mai mică înălțime văzută până acum (cu barele browserului afișate), ca pagina să nu
     se rearanjeze când barele se ascund la derulare. */
  var svhProbe = document.createElement('div');
  svhProbe.style.cssText = 'position:fixed;top:0;left:-9px;width:1px;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
  document.body.appendChild(svhProbe);
  var minVH = 1e9, fitW = 0;
  // force: remăsoară și când ecranul nu s-a schimbat (fonturi încărcate, plic deschis)
  function fitPages(force) {
    if (window.innerWidth !== fitW) { fitW = window.innerWidth; minVH = 1e9; force = true; }   // rotire / alt ecran
    var sv = Math.min(svhProbe.offsetHeight || 1e9, window.innerHeight);
    if (sv < minVH - 1) { minVH = sv; force = true; }
    if (force !== true) return;
    sv = minVH;
    // ultima pagină: exact un ecran (textul sus, macii jos), ca să nu se mai vadă pagina de dinainte
    var endS = sections[sections.length - 1];
    if (endS.querySelector('.field')) {
      endS.classList.add('nfx-end');
      endS.style.minHeight = sv + 'px';
      endS.style.paddingTop = Math.max(48, Math.round(sv * 0.11)) + 'px';
    }
    pages.forEach(function (g) {
      if (g.length < 2) return;
      var a = g[0], b = g[g.length - 1], kids = Array.prototype.slice.call(a.children);
      var nasi = kids.filter(function (el) { return /naș/i.test(el.textContent); })[0];
      a.style.paddingTop = b.style.paddingTop = b.style.paddingBottom = '';
      if (nasi) nasi.style.marginTop = '';
      var first = a.firstElementChild, last = b.lastElementChild;
      if (!first || !last) return;
      var C = last.getBoundingClientRect().bottom - first.getBoundingClientRect().top;
      var TOP = 22, BOTTOM = RESERVE + 8;
      var free = sv - C - TOP - BOTTOM;
      if (free < 0) { a.style.paddingTop = Math.max(8, TOP + free) + 'px'; b.style.paddingBottom = BOTTOM + 'px'; return; }
      // spațiul liber: 45% între părinți și nași, 55% între nași și numărătoare
      var g1 = Math.round(free * 0.45), g2 = free - g1;
      a.style.paddingTop = TOP + 'px';
      if (nasi) nasi.style.marginTop = (parseFloat(getComputedStyle(nasi).marginTop) || 0) + g1 + 'px'; else g2 += g1;
      b.style.paddingTop = (parseFloat(getComputedStyle(b).paddingTop) || 0) + g2 + 'px';
      b.style.paddingBottom = BOTTOM + 'px';
    });
  }
  var LAST = pages.length - 1, current = 0, dirty = true, calcT = 0, docH = 0;
  var pinned = null; // după o trecere cu săgeata: pagina țintă rămâne „curentă” cât timp invitatul nu derulează
  function markDirty() { dirty = true; }
  window.addEventListener('scroll', markDirty, { passive: true });
  window.addEventListener('resize', markDirty);
  function pageNow() {
    var t = performance.now();
    if (!dirty && t - calcT < 300) return current;   // și la 300 ms: conținutul își poate schimba înălțimea
    dirty = false; calcT = t;
    var se = document.scrollingElement || document.documentElement, vh = window.innerHeight;
    docH = se.scrollHeight;
    if (pinned && Math.abs(window.scrollY - pinned.y) < 40 && !glide) return (current = pinned.page);
    if (window.scrollY > 0 && window.scrollY + vh >= docH - 4) return (current = LAST);
    var line = vh * 0.3, p = 0;
    for (var i = 0; i < sections.length; i++) if (sections[i].getBoundingClientRect().top <= line) p = i;
    return (current = pageOf[p]);
  }
  function shapeOf(i) { return i === LAST ? 'ringBig' : 'arrow'; } // doar pentru modul static

  /* ---------- săgeata și verighetele ca buton ----------
     Un element real, transparent, peste desen: o atingere pe săgeată SAU pe verighete duce la pagina
     următoare. Nu există pe ultima pagină (acolo verighetele rămân). */
  var nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'nfx-next';
  nextBtn.setAttribute('aria-label', 'Pagina următoare');
  nextBtn.hidden = true;
  document.body.appendChild(nextBtn);

  /* Trecerea la pagina următoare: o derulare lină, animată de noi (ca o derulare cu degetul, mai lentă
     decât „smooth” din browser), 0,9–1,8 s după distanță. Se oprește imediat dacă invitatul atinge ecranul. */
  var glide = 0, instantScroll = false; // instantScroll: doar pentru teste (?debug=1)
  function stopGlide() { if (glide) { cancelAnimationFrame(glide); glide = 0; restoreSB(); } }
  var sbSaved = null;
  function restoreSB() { if (sbSaved !== null) { document.documentElement.style.scrollBehavior = sbSaved; sbSaved = null; } }
  function glideTo(y, durMs) {
    stopGlide();
    var y0 = window.scrollY, dist = y - y0;
    if (reduce.matches || instantScroll || Math.abs(dist) < 2) { window.scrollTo(0, y); return; }
    var dur = durMs || Math.max(900, Math.min(1800, 700 + Math.abs(dist) * 0.5)), t0 = performance.now();
    // invitația are scroll-behavior:smooth; pe durata animației îl suspendăm (doar inline, apoi îl refacem),
    // altfel fiecare pas ar porni propria animație a browserului
    sbSaved = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    function step(now) {
      var t = Math.min(1, (now - t0) / dur);
      var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      window.scrollTo(0, Math.round(y0 + dist * e));
      if (t < 1) glide = requestAnimationFrame(step); else { glide = 0; restoreSB(); }
    }
    glide = requestAnimationFrame(step);
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, stopGlide, { passive: true }); });

  /* Unde se oprește săgeata pe pagina i: începutul paginii vine sus (pagina părinților are deja
     exact înălțimea ecranului, vezi fitPages). */
  function maxScroll() { var se = document.scrollingElement || document.documentElement; return se.scrollHeight - window.innerHeight; }
  function pageTarget(i) {
    var t = pages[i][0].getBoundingClientRect().top + window.scrollY;
    return Math.max(0, Math.min(Math.round(t), maxScroll()));
  }
  var STORY_STOPS = [0.4, 0.72, 1];   // la biserică, pe drum, la petrecere
  function goNext() {
    var cur = pageNow(), grp = pages[cur], y = window.scrollY, vh = window.innerHeight;
    var last = grp[grp.length - 1], bottom = last.getBoundingClientRect().bottom + y;
    var end = Math.min(bottom - vh, maxScroll());
    // pas cu pas doar pe paginile lungi (mai mult de 1,4 ecrane); la cele doar puțin mai înalte trece direct
    var tall = bottom - (grp[0].getBoundingClientRect().top + y) > vh * 1.4;
    if (end > y + 8 && (tall || end - y > vh * 0.35)) {
      // mai e din pagina asta sub ecran: un pas în pagină, încet
      if (grp[0].id === 'story') {
        // „Drumul nostru”: mirii merg câțiva pași la fiecare atingere (derularea îi mișcă)
        // opririle urmează povestea
        var top = grp[0].getBoundingClientRect().top + y, span = end - top, now = (y - top) / span, k = 0;
        while (k < STORY_STOPS.length - 1 && STORY_STOPS[k] <= now + 0.02) k++;
        glideTo(Math.round(top + span * STORY_STOPS[k]), 1500);
      } else {
        glideTo(Math.min(end, Math.round(y + (vh - RESERVE) * 0.8)), 1700);
      }
      return;
    }
    if (cur >= LAST) return;
    var to = pageTarget(cur + 1);
    pinned = { page: cur + 1, y: to };
    glideTo(to);
  }
  nextBtn.addEventListener('click', goNext);
  // conturul de focus apare doar la navigarea cu tastatura, nu după o atingere
  window.addEventListener('keydown', function (e) { if (e.key === 'Tab') document.documentElement.classList.add('nfx-kbd'); });
  window.addEventListener('pointerdown', function () { document.documentElement.classList.remove('nfx-kbd'); }, { passive: true });
  function placeBtn() {
    var g = engine.geo; if (!g) return;
    var mid = g.cy / g.dpr;                                       // px CSS de la marginea de sus a fâșiei
    nextBtn.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + ' + Math.round(canvas.clientHeight - mid - 48) + 'px)';
    if (dirNote) dirNote.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + ' + Math.max(4, Math.round(canvas.clientHeight - mid - 62)) + 'px)';
  }
  function showBtn(on) { if (nextBtn.hidden === on) { nextBtn.hidden = !on; if (on) placeBtn(); } }

  /* Pe „Drumul nostru”, sub săgeata aurie: un rând scurt despre indicațiile de drum de mai jos. */
  var dirNote = document.createElement('p');
  dirNote.className = 'nfx-dir';
  dirNote.setAttribute('aria-live', 'polite');
  dirNote.textContent = 'Indicațiile de drum vă așteaptă mai jos.';
  document.body.appendChild(dirNote);
  var storyPage = -2;
  function showDir(arrowOn) {
    if (storyPage === -2) {
      var st = document.getElementById('story');
      storyPage = -1;
      for (var k = 0; k < pages.length; k++) if (pages[k].indexOf(st) >= 0) storyPage = k;
    }
    var on = !!arrowOn && storyPage >= 0 && pageNow() === storyPage;
    if (on) placeBtn();
    dirNote.classList.toggle('nfx-on', on);
  }

  /* ---------- bara de derulare subțire (doar indică faptul că mai urmează ceva) ---------- */
  var bar = document.createElement('div'), thumb = document.createElement('div');
  bar.className = 'nfx-bar'; thumb.className = 'nfx-thumb';
  bar.setAttribute('aria-hidden', 'true'); bar.hidden = true;
  bar.appendChild(thumb); document.body.appendChild(bar);
  var barY = -1, barH = -1, barRaf = 0;
  function queueBar() { if (!barRaf && !bar.hidden) barRaf = requestAnimationFrame(function () { barRaf = 0; updateBar(); }); }
  window.addEventListener('scroll', queueBar, { passive: true });
  window.addEventListener('resize', queueBar);
  setInterval(queueBar, 1000); // conținutul își poate schimba înălțimea (imagini, formular)
  function updateBar() {
    var se = document.scrollingElement || document.documentElement, vh = window.innerHeight, total = se.scrollHeight;
    if (total <= vh + 4) { bar.hidden = true; return; }
    var track = vh - 16, h = Math.max(36, track * vh / total), y = (track - h) * window.scrollY / (total - vh);
    if (Math.abs(y - barY) < 0.5 && Math.abs(h - barH) < 0.5) return;
    barY = y; barH = h;
    thumb.style.height = h + 'px';
    thumb.style.transform = 'translateY(' + y.toFixed(1) + 'px)';
  }

  /* ---------- adăugiri pe pagini (elemente noi; textele invitației rămân neatinse) ---------- */
  // „Drumul nostru”: un rând de îndemn și un fir auriu care se umple în ritmul mirilor
  var story = document.getElementById('story'), storyHint = null;
  var sticky = story && story.querySelector('.sticky');
  if (sticky) {
    storyHint = document.createElement('div');
    storyHint.className = 'nfx-hint';
    storyHint.innerHTML = '<span>Urmați-ne pe drum</span>' +
      '<span class="nfx-thread" aria-hidden="true"><i></i><b></b></span>';
    sticky.appendChild(storyHint);
    var thread = storyHint.querySelector('.nfx-thread i'), hintT = 0;
    // Aceeași poziție a mirilor ca în invitație (x de la -90 la 330), ca firul să țină pasul cu ei.
    var coupleX = function (p) {
      return p < .38 ? -90 + 236 * (p / .38) : p < .55 ? 146 : p < .92 ? 146 + 184 * ((p - .55) / .37) : 330;
    };
    var syncHint = function () {
      hintT = 0;
      var r = story.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      thread.style.transform = 'scaleY(' + ((coupleX(p) + 90) / 420).toFixed(3) + ')';
      storyHint.classList.toggle('nfx-moved', p > 0.01);   // după prima derulare capătul nu mai pulsează
      storyHint.classList.toggle('nfx-done', p > 0.97);    // mirii au ajuns: firul plin și textul se sting
    };
    window.addEventListener('scroll', function () {
      if (!hintT) hintT = requestAnimationFrame(syncHint);
    }, { passive: true });
    syncHint();
  }
  // „Indicații”: contur auriu care sclipește + mesaj că se deschide Google Maps
  Array.prototype.forEach.call(document.querySelectorAll('a[href*="google.com/maps"]'), function (a) {
    a.classList.add('nfx-maps');
    var box = a.parentElement;   // .btns: mesajul vine chiar deasupra butoanelor
    if (box && !(box.previousElementSibling && box.previousElementSibling.classList.contains('nfx-maps-note'))) {
      var m = document.createElement('p');
      m.className = 'nfx-maps-note';
      m.textContent = 'Apăsați aici pentru a deschide indicațiile în Google Maps';
      box.parentNode.insertBefore(m, box);
    }
  });

  /* ---------- derularea: listenerul doar notează momentul, bucla decide ---------- */
  var lastScrollT = -1e9, restY = window.scrollY, SETTLE = 240, MIN_MOVE = 20;
  window.addEventListener('scroll', function () { lastScrollT = performance.now(); }, { passive: true });
  function moving() {
    return performance.now() - lastScrollT < SETTLE && Math.abs(window.scrollY - restY) > MIN_MOVE;
  }

  /* ---------- pornire după deschiderea plicului ---------- */
  var openedAt = -1, START_DELAY = 4200; // după ce apare citatul din prima pagină
  function checkOpened() {
    if (openedAt < 0 && page.classList.contains('opened')) { openedAt = performance.now(); bar.hidden = false; updateBar(); }
  }
  new MutationObserver(checkOpened).observe(page, { attributes: true, attributeFilter: ['class'] });
  checkOpened();

  var dbg = null, dbgState = '';
  var machine = new NP.Machine(engine, {
    moving: moving,
    page: pageNow,
    isLast: function (p) { return p === LAST; },
    canStart: function () { return openedAt >= 0 && performance.now() - openedAt > START_DELAY && !moving(); },
    onState: function (st) {
      if (st === NP.S.RINGS_FORMING || st === NP.S.RINGS_REFORMING || st === NP.S.ARROW_FORMING) restY = window.scrollY;
      dbgState = st;
      if (st === NP.S.RINGS_IDLE && !engine.bigReady) {
        // verighetele mari se pregătesc din timp, într-un moment liniștit (nu la sosirea pe ultima pagină)
        (window.requestIdleCallback || function (f) { return setTimeout(f, 1200); })(function () { engine.ensureBig(); });
      }
      showDir(st === NP.S.ARROW_FORMING || st === NP.S.ARROW_VISIBLE);
      showBtn(st === NP.S.ARROW_FORMING || st === NP.S.ARROW_VISIBLE ||
        ((st === NP.S.RINGS_FORMING || st === NP.S.RINGS_REFORMING || st === NP.S.RINGS_IDLE) && pageNow() !== LAST));
    }
  });

  /* ---------- buclă și pauze ---------- */
  var raf = 0, last = 0, clock = 0, frames = 0, fpsT = 0, worst = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = last ? now - last : 16;
    last = now;
    clock += dt > 50 ? 50 : dt;
    machine.update(clock);
    engine.step(clock);
    if (engine.big) engine.offY = finalOffset();
    engine.draw(clock);
    if (dbg) {
      frames++; if (dt > worst) worst = dt;
      if (now - fpsT >= 1000) {
        dbg.textContent = Math.round(frames * 1000 / (now - fpsT)) + ' fps · max ' + Math.round(worst) + ' ms · N ' + engine.n +
          '\npagina ' + pageNow() + ' · ' + dbgState;
        frames = 0; fpsT = now; worst = 0;
      }
    }
  }
  var frozen = false; // doar pentru teste (?debug=1)
  function sync() {
    var run = !reduce.matches && !document.hidden && !frozen;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  document.addEventListener('visibilitychange', sync);

  /* ---------- prefers-reduced-motion: forma plină, schimbată doar când derularea se oprește ---------- */
  var st = 0;
  function scheduleStatic() {
    clearTimeout(st);
    st = setTimeout(function () {
      if (!reduce.matches) return;
      if (openedAt < 0) { engine.drawStatic(''); showBtn(false); return; }
      var sh = shapeOf(pageNow());
      engine.resize();
      engine.offY = 0;
      if (sh === 'ringBig') { engine.big = true; engine.offY = finalOffset(); }
      engine.drawStatic(sh); showBtn(sh === 'arrow'); showDir(sh === 'arrow');
    }, SETTLE);
  }
  if (reduce.addEventListener) reduce.addEventListener('change', function () { sync(); scheduleStatic(); });
  if (reduce.matches) {
    window.addEventListener('scroll', scheduleStatic, { passive: true });
    new MutationObserver(function () { checkOpened(); setTimeout(scheduleStatic, START_DELAY); })
      .observe(page, { attributes: true, attributeFilter: ['class'] });
  }

  var rt = 0;
  function relayout() {
    fitPages();
    if (!engine.resize()) return;
    placeBtn();
    if (reduce.matches) scheduleStatic(); else machine.relayout();
  }
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(relayout, 120); });

  if (DEBUG) {
    dbg = document.createElement('pre');
    dbg.className = 'nfx-dbg';
    document.body.appendChild(dbg);
    window.NP_debug = {
      engine: engine, machine: machine,
      get page() { return pageNow(); }, next: goNext, target: pageTarget,
      set instant(v) { instantScroll = v; }, get running() { return !!raf; }, relayout: relayout,
      freeze: function () { frozen = true; sync(); },
      // Avansează simularea manual (teste cu tab ascuns). „moving” poate fi forțat.
      force: { moving: null },
      tick: function (ms, stepMs) {
        stepMs = stepMs || 16.7;
        var sum = 0, max = 0, c = 0;
        for (var t = 0; t < ms; t += stepMs) {
          var a = performance.now();
          clock += stepMs; machine.update(clock); engine.step(clock); if (engine.big) engine.offY = finalOffset(); engine.draw(clock);
          var d = performance.now() - a; sum += d; if (d > max) max = d; c++;
        }
        return { state: machine.state, avg: +(sum / c).toFixed(3), max: +max.toFixed(2) };
      }
    };
    var hm = machine.hooks.moving;
    machine.hooks.moving = function () { var f = window.NP_debug.force.moving; return f == null ? hm() : f; };
    var hs = machine.hooks.canStart;
    machine.hooks.canStart = function () { return window.NP_debug.force.start || hs(); };
  }

  /* ---------- ?demo=1: redare automată pentru simulare ----------
     Plicul îl deschide invitatul (o atingere reală pe sigiliu, ca să pornească și muzica: browserele
     nu pornesc sunetul fără o atingere). Apoi, ca un invitat, apasă săgeata la ~2 s după ce apare. */
  if (qs.get('demo') === '1') {
    var seen = 0;
    setInterval(function () {
      if (machine.state !== NP.S.ARROW_VISIBLE || glide) { seen = 0; return; }
      if (!seen) seen = performance.now();
      else if (performance.now() - seen > 2000) { seen = 0; goNext(); }
    }, 200);
  }

  fitPages(true);
  window.addEventListener('load', function () { fitPages(true); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitPages(true); });
  new MutationObserver(function () { setTimeout(function () { fitPages(true); }, 50); }).observe(page, { attributes: true, attributeFilter: ['class'] });
  engine.resize();
  sync();
  if (reduce.matches) scheduleStatic();
})(window.NP);
