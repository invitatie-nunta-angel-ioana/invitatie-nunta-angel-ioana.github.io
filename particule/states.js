/* states.js — mașina de stări.
   main.js îi dă doar semnale (fără să anime nimic):
     hooks.page()     -> pagina curentă (secțiunea invitației)
     hooks.isLast(p)  -> e ultima pagină?
     hooks.moving()   -> utilizatorul derulează chiar acum
     hooks.canStart() -> plicul s-a deschis
   Ciclul pe fiecare pagină, fără nicio acțiune din partea invitatului:
     verighetele se formează jos -> stau 5 s -> se desfac în particule care cad și dispar ->
     apare săgeata, care pulsează (și e buton spre pagina următoare) ->
     pe pagina următoare verighetele se formează din nou -> ...
   Pe ultima pagină verighetele rămân întregi, cu o sclipire fină la fiecare 5 s.
   Orice morf pornește din pozițiile curente, deci derularea rapidă / înapoi nu produce salturi. */
(function (NP) {
  'use strict';

  var HOLD = 600;            // cât stau verighetele întregi înainte să se desfacă
  var SPARKLE_EVERY = 5000; // sclipirea de pe ultima pagină

  var S = {
    INITIAL: 'INITIAL',                       // plicul încă nu s-a deschis
    RINGS_FORMING: 'RINGS_FORMING',           // praful se adună în verighete
    RINGS_IDLE: 'RINGS_IDLE',                 // verighete întregi, HOLD
    RINGS_DISSOLVING: 'RINGS_DISSOLVING',     // se desfac în particule
    PARTICLE_FLOW: 'PARTICLE_FLOW',           // particulele cad și se sting
    ARROW_FORMING: 'ARROW_FORMING',
    ARROW_VISIBLE: 'ARROW_VISIBLE',           // săgeata pulsează și se poate apăsa
    ARROW_DISSOLVING: 'ARROW_DISSOLVING',     // pagina s-a schimbat: săgeata se desface
    NEXT_SECTION_READY: 'NEXT_SECTION_READY', // nimic vizibil; așteptăm să se oprească derularea
    RINGS_REFORMING: 'RINGS_REFORMING',       // verighetele se formează pe pagina următoare
    RINGS_FINAL: 'RINGS_FINAL'                // ultima pagină: rămân, cu sclipiri
  };

  function smooth(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  function Machine(engine, hooks) {
    this.engine = engine;
    this.hooks = hooks;
    this.state = S.INITIAL;
    this.shape = 'ring';
    this.page = -1;          // pagina căreia îi aparține ce se vede acum
    this.enteredAt = 0;
    this.formedOnce = false;
  }

  Machine.prototype.go = function (st, now) {
    var e = this.engine;
    this.state = st; this.enteredAt = now;
    switch (st) {
      case S.RINGS_FORMING: case S.RINGS_REFORMING: case S.ARROW_FORMING:
        // pe ultima pagină: verighetele mari, deasupra macilor
        this.shape = st === S.ARROW_FORMING ? 'arrow' : (this.bigNext ? 'ringBig' : 'ring');
        e.snap(this.shape === 'arrow' ? 'appearArrow' : this.shape === 'ringBig' ? 'appearRingBig' : 'appearRing', 0);
        e.morphTo(this.shape, now, this.shape === 'ringBig' ? 1300 : 900, { alpha: 1, order: 0, mix: 1, drift: 7, ease: 0 });
        break;
      case S.RINGS_DISSOLVING: case S.ARROW_DISSOLVING:
        e.prepare('loose');     // din pozițiile curente (după formare, exact pe desenul plin)
        e.morphTo('loose', now, 300, { alpha: 1, order: 1, mix: 0.5, drift: 3, ease: 1 });
        break;
      case S.PARTICLE_FLOW:
        e.prepare('fall');
        e.morphTo('fall', now, 700, { alpha: 0, order: 1, mix: 0.6, drift: 10, ease: 2 });
        break;
    }
    if (this.hooks.onState) this.hooks.onState(st);
  };

  Machine.prototype.formRings = function (page, now) {
    this.page = page;
    this.bigNext = this.hooks.isLast(page);
    this.go(this.formedOnce ? S.RINGS_REFORMING : S.RINGS_FORMING, now);
    this.formedOnce = true;
  };

  Machine.prototype.update = function (now) {
    var e = this.engine, h = this.hooks, st = this.state;
    var page = h.page(), moving = h.moving(), changed = page !== this.page;

    switch (st) {
      case S.INITIAL:
        if (h.canStart()) this.formRings(page, now);
        break;
      case S.RINGS_FORMING: case S.RINGS_REFORMING:
        if (changed) this.go(S.RINGS_DISSOLVING, now);
        else if (e.done) this.go(h.isLast(page) ? S.RINGS_FINAL : S.RINGS_IDLE, now);
        break;
      case S.RINGS_IDLE:
        if (changed || now - this.enteredAt > HOLD) this.go(S.RINGS_DISSOLVING, now);
        break;
      case S.RINGS_FINAL:
        if (changed) this.go(S.RINGS_DISSOLVING, now);
        break;
      case S.RINGS_DISSOLVING: case S.ARROW_DISSOLVING:
        if (e.done) this.go(S.PARTICLE_FLOW, now);
        break;
      case S.PARTICLE_FLOW:
        if (!e.done) break;
        // verighetele acestei pagini s-au desfăcut -> săgeata; altfel așteptăm pagina nouă
        if (!changed && this.shape === 'ring' && !h.isLast(page)) this.go(S.ARROW_FORMING, now);
        else this.go(S.NEXT_SECTION_READY, now);
        break;
      case S.ARROW_FORMING:
        if (changed) this.go(S.ARROW_DISSOLVING, now);
        else if (e.done) this.go(S.ARROW_VISIBLE, now);
        break;
      case S.ARROW_VISIBLE:
        if (changed) this.go(S.ARROW_DISSOLVING, now);
        break;
      case S.NEXT_SECTION_READY:
        if (!moving) this.formRings(page, now);
        break;
    }

    // ce se vede în starea (eventual nouă)
    st = this.state;
    var p = e.progress, ring = this.shape !== 'arrow', t = now - this.enteredAt;
    e.bob = 0; e.star = 0; e.big = this.shape === 'ringBig';
    switch (st) {
      case S.INITIAL: case S.NEXT_SECTION_READY:
        e.partA = 0; e.ringA = 0; e.arrowA = 0; break;
      case S.RINGS_FORMING: case S.RINGS_REFORMING: case S.ARROW_FORMING:
        var solid = smooth(0.7, 1, p);
        e.partA = 1 - solid * 0.95;
        e.ringA = ring ? solid : 0; e.arrowA = ring ? 0 : solid; break;
      case S.RINGS_IDLE:
        e.partA = 0; e.ringA = 1; e.arrowA = 0; break;
      case S.RINGS_FINAL:
        e.partA = 0; e.ringA = 1; e.arrowA = 0;
        // o sclipire scurtă (0,9 s), prima la 1,2 s după formare, apoi la fiecare 5 s
        var k = (t - 1200) % SPARKLE_EVERY;
        if (t > 1200 && k < 900) { e.star = Math.sin(Math.PI * k / 900); e.starT = k / 900; e.starN = Math.floor((t - 1200) / SPARKLE_EVERY); }
        break;
      case S.ARROW_VISIBLE:
        // pulsează discret: opacitate între 0,5 și 1, plus un leagăn de 3 px
        e.partA = 0; e.ringA = 0; e.bob = 1;
        e.arrowA = 0.5 + 0.5 * (0.5 + 0.5 * Math.cos(t * 2 * Math.PI / 1400)); break;
      case S.RINGS_DISSOLVING: case S.ARROW_DISSOLVING:
        var fade = 1 - smooth(0, 0.5, p);
        e.partA = smooth(0, 0.25, p) * 0.9 + 0.1;
        e.ringA = ring ? fade : 0; e.arrowA = ring ? 0 : fade; break;
      case S.PARTICLE_FLOW:
        e.partA = 1; e.ringA = 0; e.arrowA = 0; break;
    }
  };

  Machine.prototype.arrowActive = function () {
    return this.state === S.ARROW_VISIBLE || this.state === S.ARROW_FORMING;
  };

  // Redimensionare: în repaus, particulele (invizibile) urmează noua formă; desenul plin e refăcut.
  Machine.prototype.relayout = function () {
    if (this.state === S.RINGS_IDLE || this.state === S.RINGS_FINAL) this.engine.snap(this.shape, 1);
    if (this.state === S.ARROW_VISIBLE) this.engine.snap('arrow', 1);
  };

  NP.S = S;
  NP.Machine = Machine;
})(window.NP = window.NP || {});
