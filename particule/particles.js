/* particles.js — motorul: un singur sistem de N particule, reutilizat pentru toate formele.
   - Float32Array prealocate; în step()/draw() nu se alocă obiecte.
   - Fără shadowBlur: sprite-uri pre-randate (atlas) desenate cu drawImage.
   - Inelele și săgeata „adevărate” sunt pre-randate o dată pe canvasuri off-screen și apar cu
     globalAlpha (fade) când particulele s-au adunat; particulele se văd doar în tranziții.
   - morphTo() pornește din pozițiile CURENTE, deci orice schimbare de țintă e fără salt.
   Compoziție: 'source-over', nu 'lighter'. Canvasul e transparent peste hârtia deschisă a invitației,
   iar 'lighter' ar albi aurul până devine invizibil pe un fundal deschis. */
(function (NP) {
  'use strict';

  var SPR = 16, LEVELS = 4;                 // 4 niveluri de opacitate + 1 sclipire
  var MAXD = 0.35;

  function makeAtlas() {
    var c = document.createElement('canvas');
    c.width = SPR * (LEVELS + 1); c.height = SPR;
    var g = c.getContext('2d'), h = SPR / 2, l, gr;
    for (l = 0; l < LEVELS; l++) {
      var a = (l + 1) / LEVELS, x = l * SPR + h;
      gr = g.createRadialGradient(x, h, 0, x, h, h);
      gr.addColorStop(0, 'rgba(176,128,52,' + a + ')');
      gr.addColorStop(0.35, 'rgba(206,162,86,' + (a * 0.75) + ')');
      gr.addColorStop(1, 'rgba(224,190,120,0)');
      g.fillStyle = gr; g.fillRect(l * SPR, 0, SPR, SPR);
    }
    var gx = LEVELS * SPR + h;              // sclipire: miez crem-alb
    gr = g.createRadialGradient(gx, h, 0, gx, h, h);
    gr.addColorStop(0, 'rgba(255,252,240,1)'); gr.addColorStop(0.3, 'rgba(255,240,200,.7)'); gr.addColorStop(1, 'rgba(255,230,170,0)');
    g.fillStyle = gr; g.fillRect(LEVELS * SPR, 0, SPR, SPR);
    return c;
  }

  // Steaua de diamant: patru raze subțiri (două lungi, două scurte) + un miez mic; pre-randată o dată.
  function makeStar() {
    var S = 128, h = S / 2, c = document.createElement('canvas');
    c.width = c.height = S;
    var g = c.getContext('2d');
    function ray(len, wid, a) {
      var gr = g.createLinearGradient(h - len, 0, h + len, 0);
      gr.addColorStop(0, 'rgba(255,244,214,0)');
      gr.addColorStop(0.5, 'rgba(255,253,246,' + a + ')');
      gr.addColorStop(1, 'rgba(255,244,214,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(h - len, h); g.quadraticCurveTo(h, h - wid, h + len, h); g.quadraticCurveTo(h, h + wid, h - len, h);
      g.fill();
    }
    ray(h * 0.98, 3.2, 1);                                  // orizontală
    g.save(); g.translate(h, h); g.rotate(Math.PI / 2); g.translate(-h, -h); ray(h * 0.98, 3.2, 1); g.restore();
    g.save(); g.translate(h, h); g.rotate(Math.PI / 4); g.translate(-h, -h); ray(h * 0.42, 2, 0.55); g.restore();
    g.save(); g.translate(h, h); g.rotate(-Math.PI / 4); g.translate(-h, -h); ray(h * 0.42, 2, 0.55); g.restore();
    var gr = g.createRadialGradient(h, h, 0, h, h, h * 0.3);
    gr.addColorStop(0, 'rgba(255,255,252,1)'); gr.addColorStop(0.3, 'rgba(255,243,205,.75)'); gr.addColorStop(1, 'rgba(255,225,160,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return c;
  }

  function ease(id, t) {
    switch (id) {
      case 1: return 1 - (1 - t) * (1 - t);   // out
      case 2: return t * t;                   // in
      default: return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
  }

  function Engine(canvas, n) {
    this.canvas = canvas;
    this.n = n;
    this.ctx = canvas.getContext('2d');     // transparent: invitația se vede dedesubt
    this.atlas = makeAtlas();
    this.starImg = makeStar();
    this.ringLayer = document.createElement('canvas');
    this.ringBigLayer = document.createElement('canvas');  // verighetele mari (ultima pagină), randate leneș
    this.bigReady = false; this.big = false; this.offY = 0;
    this.arrowLayer = document.createElement('canvas');
    var F = function () { return new Float32Array(n); };
    this.px = F(); this.py = F(); this.pb = F();
    this.fx = F(); this.fy = F(); this.fb = F();
    this.T = {};
    var names = NP.shapes.NAMES, k, i;
    for (k = 0; k < names.length; k++) { this.T[names[k] + 'X'] = F(); this.T[names[k] + 'Y'] = F(); }
    var r = NP.shapes.rng(7);
    this.kRand = F(); this.kSize = F(); this.kPh = F(); this.kW = F(); this.kDrift = F(); this.kFall = F();
    for (i = 0; i < n; i++) {
      this.kRand[i] = r();
      this.kSize[i] = 2 + Math.pow(r(), 2) * 2.6;   // px CSS
      this.kPh[i] = r() * 6.2832;
      this.kW[i] = 0.0006 + r() * 0.0012;
      this.kDrift[i] = (r() - 0.5) * 2;
      this.kFall[i] = r();
    }
    this.tx = this.T.ringX; this.ty = this.T.ringY; this.tbv = 0;
    this.t0 = 0; this.dur = 1; this.order = 0; this.mix = 1; this.drift = 0; this.easeId = 0;
    this.progress = 1; this.done = true;
    // ce se vede: opacitatea globală a particulelor și a formelor pline
    this.partA = 0; this.ringA = 0; this.arrowA = 0; this.bob = 0;
    this.star = 0; this.starT = 0; this.starN = 0;
    this.W = 0; this.H = 0; this.dpr = 1; this.geo = null;
  }

  Engine.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    var h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (w === this.W && h === this.H && dpr === this.dpr) return false;
    this.W = w; this.H = h; this.dpr = dpr;
    this.canvas.width = w; this.canvas.height = h;
    this.geo = NP.shapes.build(this.T, this.n, w, h, dpr);
    var L = [this.ringLayer, this.arrowLayer, this.ringBigLayer];
    for (var i = 0; i < 3; i++) { L[i].width = w; L[i].height = h; }
    this.bigReady = false;
    NP.shapes.drawRings(this.ringLayer.getContext('2d'), this.geo);
    NP.shapes.drawArrow(this.arrowLayer.getContext('2d'), this.geo);
    return true;
  };

  // Verighetele mari se randează doar când e nevoie (sau din timp, când pagina e liniștită): durează mai mult.
  Engine.prototype.ensureBig = function () {
    if (this.bigReady || !this.geo) return;
    NP.shapes.drawRings(this.ringBigLayer.getContext('2d'), this.geo.big);
    this.bigReady = true;
  };

  // Mută particulele direct (folosit doar când sunt invizibile, deci fără salt vizibil).
  Engine.prototype.snap = function (shape, alpha) {
    var X = this.T[shape + 'X'], Y = this.T[shape + 'Y'];
    this.px.set(X); this.py.set(Y); this.pb.fill(alpha);
    this.tx = X; this.ty = Y; this.tbv = alpha; this.done = true; this.progress = 1;
  };

  // Ținte calculate din pozițiile curente: „loose” (se desprind) și „fall” (cad și se sting).
  Engine.prototype.prepare = function (kind) {
    var n = this.n, d = this.dpr, X = this.T[kind + 'X'], Y = this.T[kind + 'Y'];
    var px = this.px, py = this.py, kd = this.kDrift, kf = this.kFall, kr = this.kRand;
    for (var i = 0; i < n; i++) {
      if (kind === 'loose') {
        X[i] = px[i] + kd[i] * 7 * d;
        Y[i] = py[i] + (kr[i] - 0.3) * 9 * d;
      } else {
        X[i] = px[i] + kd[i] * 16 * d;
        Y[i] = py[i] + (55 + 90 * kf[i]) * d;
      }
    }
  };

  /* o.alpha: opacitatea țintă a particulelor; o.order: 0 aleator, 1 de sus, -1 de jos;
     o.mix: partea aleatoare a întârzierii; o.drift: derivă laterală (px CSS). */
  Engine.prototype.morphTo = function (shape, now, dur, o) {
    this.fx.set(this.px); this.fy.set(this.py); this.fb.set(this.pb);
    this.tx = this.T[shape + 'X']; this.ty = this.T[shape + 'Y']; this.tbv = o.alpha == null ? 1 : o.alpha;
    this.t0 = now; this.dur = dur;
    this.order = o.order || 0; this.mix = o.mix == null ? 1 : o.mix;
    this.drift = (o.drift || 0) * this.dpr; this.easeId = o.ease || 0;
    this.done = false; this.progress = 0;
  };

  Engine.prototype.step = function (now) {
    var n = this.n, px = this.px, py = this.py, pb = this.pb;
    if (this.done) { px.set(this.tx); py.set(this.ty); return; }
    var t = (now - this.t0) / this.dur;
    if (t > 1) t = 1;
    this.progress = t;
    var fx = this.fx, fy = this.fy, fb = this.fb, tx = this.tx, ty = this.ty, tb = this.tbv;
    var kr = this.kRand, kd = this.kDrift, ord = this.order, mix = this.mix, drift = this.drift, eid = this.easeId;
    var inv = 1 / (1 - MAXD), last = n - 1 || 1;
    for (var i = 0; i < n; i++) {
      var o = ord === 0 ? kr[i] : (ord > 0 ? i / last : 1 - i / last);
      var ti = (t - MAXD * (mix * kr[i] + (1 - mix) * o)) * inv;
      ti = ti < 0 ? 0 : ti > 1 ? 1 : ti;
      var e = ease(eid, ti);
      px[i] = fx[i] + (tx[i] - fx[i]) * e + kd[i] * drift * Math.sin(Math.PI * e);
      py[i] = fy[i] + (ty[i] - fy[i]) * e;
      pb[i] = fb[i] + (tb - fb[i]) * e;
    }
    if (t >= 1) this.done = true;
  };

  Engine.prototype.draw = function (now) {
    var c = this.ctx, n = this.n, px = this.px, py = this.py, pb = this.pb, atlas = this.atlas, dpr = this.dpr, ks = this.kSize, i, d;
    c.clearRect(0, 0, this.W, this.H);
    // pe ultima pagină totul urmează pagina când invitatul derulează puțin în sus (offY, px de canvas)
    var oy = this.big ? Math.round(this.offY) : 0;
    if (oy) { c.save(); c.translate(0, oy); }
    if (this.ringA > 0.003) {
      if (this.big) this.ensureBig();
      c.globalAlpha = this.ringA; c.drawImage(this.big ? this.ringBigLayer : this.ringLayer, 0, 0);
    }
    if (this.arrowA > 0.003) {
      c.globalAlpha = this.arrowA;
      c.drawImage(this.arrowLayer, 0, (this.bob * Math.sin(now * 0.0045) * 3 * dpr + 0.5) | 0);
    }
    if (this.partA > 0.003) {
      c.globalAlpha = this.partA;
      for (i = 0; i < n; i++) {
        var b = pb[i];
        if (b < 0.04) continue;
        var lvl = (b * LEVELS) | 0; if (lvl >= LEVELS) lvl = LEVELS - 1;
        d = (ks[i] * dpr + 0.5) | 0;
        c.drawImage(atlas, lvl * SPR, 0, SPR, SPR, (px[i] - d * 0.5 + 0.5) | 0, (py[i] - d * 0.5 + 0.5) | 0, d, d);
      }
    }
    // sclipirea de diamant (ultima pagină): o stea fină cu patru raze, pe reflexia cea mai puternică,
    // alternativ pe cea din față și pe cea din spate; crește puțin și se rotește ușor cât e vizibilă
    if (this.star > 0.003 && this.geo) {
      var g = this.big ? this.geo.big : this.geo, st = g.stars[this.starN & 1];   // cel mai luminos punct al verighetei (din randare)
      var sx = st[0], sy = st[1];
      var sz = g.R * (0.8 + 0.4 * this.starT);
      c.save();
      c.globalAlpha = this.star;
      c.translate(sx, sy); c.rotate(0.15 + 0.35 * this.starT);
      c.drawImage(this.starImg, -sz, -sz, sz * 2, sz * 2);
      c.restore();
    }
    c.globalAlpha = 1;
    if (oy) c.restore();
  };

  // Mod static (prefers-reduced-motion): doar forma plină, fără particule.
  Engine.prototype.drawStatic = function (shape) {
    this.ringA = shape === 'ring' || shape === 'ringBig' ? 1 : 0; this.arrowA = shape === 'arrow' ? 1 : 0;
    this.big = shape === 'ringBig';
    this.partA = 0; this.star = 0; this.bob = 0;
    this.draw(0);
  };

  NP.Engine = Engine;
})(window.NP = window.NP || {});
