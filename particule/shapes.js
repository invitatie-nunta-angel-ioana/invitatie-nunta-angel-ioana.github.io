/* shapes.js — geometria: două verighete înlănțuite și o săgeată, în partea de jos a ecranului.
   Aceeași geometrie servește la două lucruri:
   - desenul „adevărat”: verighetele sunt obiecte 3D (inele cu profil bombat), înlănțuite liber, randate
     o singură dată prin ray-marching cu reflexii de aur lustruit (vezi drawRings); săgeata e o linie groasă;
   - țintele particulelor (N puncte pe fiecare formă), ca particulele să se așeze exact pe desen.
   Rulează doar la pornire / redimensionare (aici alocările sunt permise). Cod scris de la zero. */
(function (NP) {
  'use strict';

  function rng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { return (r() + r() + r() - 1.5) / 1.5; }

  /* ---------- mici unelte vectoriale (doar la pornire) ---------- */
  function v(x, y, z) { return [x, y, z]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  // rotația vectorului a în jurul axei unitare k cu unghiul t (Rodrigues)
  function rot(a, k, t) {
    var c = Math.cos(t), s = Math.sin(t);
    return add(add(mul(a, c), mul(cross(k, a), s)), mul(k, dot(k, a) * (1 - c)));
  }
  var DEG = Math.PI / 180;

  /* ---------- scena, în unități de rază (raza verighetei = 1) ----------
     Verigheta A stă în picioare, rotită spre dreapta.
     Verigheta B e trecută prin A (centrul ei e pe „gura” lui A și invers: sunt înlănțuite) și e
     răsucită în jurul liniei dintre centre, ca să stea și ea aproape în picioare, liberă, nu simetrică.
     Banda e lată și bombată (profil eliptic). */
  var BAND = { hw: 0.3, ht: 0.11 };           // jumătate din lățimea benzii / din grosime (vezi setBand)
  function setBand() { var b = (NP.config || {}).band; if (b) { BAND.hw = b.hw; BAND.ht = b.ht; } }
  var CAM_EL = 24 * DEG;                       // camera privește ușor de sus
  function scene() {
    var cfg = NP.config || {}, P = cfg.pose || {};
    var yawA = (P.yawA != null ? P.yawA : 30) * DEG, pitchA = (P.pitchA != null ? P.pitchA : 0) * DEG;
    var nA = rot(rot(v(0, 0, 1), v(1, 0, 0), pitchA), v(0, 1, 0), yawA);
    // direcția spre B, în planul lui A: spre dreapta și puțin în jos
    var w = v(1, P.dropB != null ? P.dropB : -0.35, 0);
    var u = norm(add(w, mul(nA, -dot(w, nA))));
    var cA = v(0, 0, 0), cB = add(cA, mul(u, P.dist != null ? P.dist : 1.0));
    var nB0 = norm(cross(u, nA));
    // răsucim B în jurul lui u până stă cât mai culcat, apoi îl ridicăm puțin (twist) ca să se vadă interiorul
    var best = 0, by = -2;
    for (var t = 0; t < 360; t += 2) { var nn = rot(nB0, u, t * DEG); if (nn[1] > by) { by = nn[1]; best = t; } }
    var nB = rot(nB0, u, (best + (P.twistB != null ? P.twistB : 65)) * DEG);
    if (nB[2] < 0 && nB[1] < 0) nB = mul(nB, -1);
    return [mkRing(cA, nA), mkRing(cB, nB)];
  }
  function mkRing(c, n) {
    var e1 = norm(cross(n, Math.abs(n[1]) < 0.9 ? v(0, 1, 0) : v(1, 0, 0))), e2 = cross(n, e1);
    return { c: c, n: n, e1: e1, e2: e2 };
  }
  // camera ortografică: dreapta, sus, direcția privirii
  var CR = v(1, 0, 0), CU = v(0, Math.cos(CAM_EL), -Math.sin(CAM_EL)), CD = v(0, -Math.sin(CAM_EL), -Math.cos(CAM_EL));

  // punct pe banda unui inel: unghiul th pe cerc, raza rr, deplasarea a pe axă
  function bandPoint(R, th, rr, a) {
    return add(add(R.c, add(mul(R.e1, Math.cos(th) * rr), mul(R.e2, Math.sin(th) * rr))), mul(R.n, a));
  }

  /* ringSize = raza EXTERIOARĂ a verighetei în px CSS (implicit 24: fiecare verighetă are 48 px înălțime,
     ca primele verighete, la mărimea aleasă în simulare). s = raza la mijlocul benzii, în px de canvas. */
  /* o (opțional): { size: raza exterioară în px CSS, cyFromBottom: centrul perechii, în px CSS de la
     marginea de jos a fâșiei }. Folosit pentru verighetele mari de pe ultima pagină. */
  function layout(W, H, dpr, o) {
    var cfg = NP.config || {};
    setBand();
    var size = o && o.size ? o.size : (cfg.ringSize > 0 ? cfg.ringSize : 24);
    var s = size * dpr / (1 + BAND.ht);
    var rings = scene(), i, k, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (i = 0; i < 2; i++) for (k = 0; k < 96; k++) for (var sd = -1; sd <= 1; sd += 2) {
      var p = bandPoint(rings[i], k / 96 * 2 * Math.PI, 1 + BAND.ht, sd * BAND.hw);
      var px = dot(p, CR), py = dot(p, CU);
      if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
    }
    // perechea centrată pe orizontală, cu baza la ~30 px deasupra marginii de jos a fâșiei
    var X0 = W / 2 - (minx + maxx) / 2 * s, Y0 = H - 30 * dpr + miny * s;
    if (o && o.cyFromBottom) Y0 = H - o.cyFromBottom * dpr + (miny + maxy) / 2 * s;
    var cx = W / 2, cy = Y0 - (miny + maxy) / 2 * s;
    return {
      cx: cx, cy: cy, R: s, dpr: dpr, X0: X0, Y0: Y0, rings: rings,
      box: { x0: X0 + minx * s, x1: X0 + maxx * s, y0: Y0 - maxy * s, y1: Y0 - miny * s },
      stars: [[cx, cy], [cx, cy]],
      // săgeată groasă (6 px), cu vârf larg; mijlocul ei e în dreptul centrului verighetelor
      arrow: { x: W / 2, top: cy - 30 * dpr, bot: cy + 26 * dpr, head: 17 * dpr, lw: 6 * dpr }
    };
  }
  function project(g, p, out) { out[0] = g.X0 + dot(p, CR) * g.R; out[1] = g.Y0 - dot(p, CU) * g.R; }

  function sortInto(dstX, dstY, srcX, srcY, key) {
    var n = key.length, idx = new Array(n), i;
    for (i = 0; i < n; i++) idx[i] = i;
    idx.sort(function (a, b) { return key[a] - key[b]; });
    for (i = 0; i < n; i++) { dstX[i] = srcX[idx[i]]; dstY[i] = srcY[idx[i]]; }
  }

  // Inele: puncte pe cele două muchii exterioare ale benzii fiecărei verighete
  function ringTargets(g, X, Y, n, r, tx, ty, key) {
    var o = [0, 0], dpr = g.dpr;
    for (var i = 0; i < n; i++) {
      var R = g.rings[i & 1], th = r() * 2 * Math.PI, side = (i >> 1) & 1 ? 1 : -1;
      project(g, bandPoint(R, th, 1 + BAND.ht * 0.5, side * BAND.hw * 0.8), o);
      tx[i] = o[0] + gauss(r) * 0.4 * dpr; ty[i] = o[1] + gauss(r) * 0.4 * dpr;
      key[i] = Math.abs(Math.atan2(tx[i] - g.cx, -(ty[i] - g.cy)));
    }
    sortInto(X, Y, tx, ty, key);
  }

  function build(T, n, W, H, dpr) {
    var g = layout(W, H, dpr), r = rng(20270516), i;
    var tx = new Float32Array(n), ty = new Float32Array(n), key = new Float32Array(n);
    ringTargets(g, T.ringX, T.ringY, n, r, tx, ty, key);
    // verighetele mari de pe ultima pagină (poziția vine din main.js: spațiul liber de deasupra macilor)
    var fin = (NP.config || {}).final;
    g.big = layout(W, H, dpr, fin && fin.size ? fin : { size: 36, cyFromBottom: 190 });
    ringTargets(g.big, T.ringBigX, T.ringBigY, n, r, tx, ty, key);

    // Săgeată: tijă + două brațe
    var a = g.arrow, Ls = a.bot - a.top, Lh = a.head * Math.SQRT2, Lt = Ls + 2 * Lh;
    for (i = 0; i < n; i++) {
      var d = ((i + r() * 0.8) / n) * Lt, x, y;
      if (d < Ls) { x = a.x; y = a.top + d; }
      else if (d < Ls + Lh) { var u = (d - Ls) / Lh; x = a.x - a.head * (1 - u); y = a.bot - a.head * (1 - u); }
      else { var w = (d - Ls - Lh) / Lh; x = a.x + a.head * (1 - w); y = a.bot - a.head * (1 - w); }
      tx[i] = x + gauss(r) * 1.2 * dpr; ty[i] = y + gauss(r) * 1.2 * dpr; key[i] = ty[i];
    }
    sortInto(T.arrowX, T.arrowY, tx, ty, key);

    // De unde „apar” particulele înainte să se adune pe o formă: puțin deasupra, împrăștiate, invizibile.
    for (i = 0; i < n; i++) {
      var sx = gauss(r) * 26 * dpr, sy = (16 + 46 * r()) * dpr;
      T.appearRingX[i] = T.ringX[i] + sx;  T.appearRingY[i] = T.ringY[i] - sy;
      T.appearRingBigX[i] = T.ringBigX[i] + sx * 1.4; T.appearRingBigY[i] = T.ringBigY[i] - sy;
      T.appearArrowX[i] = T.arrowX[i] + sx; T.appearArrowY[i] = T.arrowY[i] - sy;
    }
    return g;
  }

  /* ---------- randarea verighetelor (o singură dată) ----------
     Pentru fiecare pixel (cu 2×2 eșantioane, pentru margini netede) se trimite o rază din cameră și se
     caută suprafața prin ray-marching pe funcția de distanță a benzii (profil eliptic, bombat).
     Culoarea = reflexia unui „studio” imaginar (lumină mare sus, o lumină laterală, o bandă întunecată
     la orizont, masa crem dedesubt), tentată cu culoarea aurului; aproape de cealaltă verighetă, umbră. */
  function smooth(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  var SIDE = norm(v(-0.75, 0.3, 0.6));
  function env(x, y, z) {
    var e;
    if (y > 0.1) e = 0.62 + 0.3 * y + 1.1 * smooth(0.6, 0.86, y);          // cer + softbox sus
    else if (y > -0.16) e = 0.16 + 0.5 * smooth(-0.02, 0.1, y);            // banda întunecată de la orizont
    else e = 0.36 + 0.2 * smooth(-0.6, -0.2, y);                           // masa crem, reflectată
    var sd = x * SIDE[0] + y * SIDE[1] + z * SIDE[2];
    e += 0.9 * smooth(0.82, 0.95, sd);                                       // lumina laterală (fâșie)
    e += 0.25 * smooth(0.5, 0.9, x) * smooth(-0.1, 0.3, y);                 // reflex cald din dreapta
    return e;
  }
  function ringSDF(R, px, py, pz) {
    var dx = px - R.c[0], dy = py - R.c[1], dz = pz - R.c[2];
    var a = dx * R.n[0] + dy * R.n[1] + dz * R.n[2];
    var rx = dx - a * R.n[0], ry = dy - a * R.n[1], rz = dz - a * R.n[2];
    var qx = Math.sqrt(rx * rx + ry * ry + rz * rz) - 1, qy = a, ht = BAND.ht, hw = BAND.hw;
    var k0 = Math.sqrt(qx * qx / (ht * ht) + qy * qy / (hw * hw));
    var k1 = Math.sqrt(qx * qx / (ht * ht * ht * ht) + qy * qy / (hw * hw * hw * hw)) || 1e-6;
    return k0 * (k0 - 1) / k1;
  }

  function drawRings(c, g) {
    var s = g.R, b = g.box, pad = 2 * g.dpr;
    var bx = Math.floor(b.x0 - pad), by = Math.floor(b.y0 - pad);
    var bw = Math.ceil(b.x1 + pad) - bx, bh = Math.ceil(b.y1 + pad) - by;

    // umbra moale pe masă, sub pereche (gradient, fără shadowBlur)
    c.save(); c.translate((b.x0 + b.x1) / 2, b.y1 - 0.06 * s); c.scale(1, 0.16);
    var rad = (b.x1 - b.x0) * 0.55, sh = c.createRadialGradient(0, 0, 0, 0, 0, rad);
    sh.addColorStop(0, 'rgba(105,70,30,.32)'); sh.addColorStop(0.6, 'rgba(105,70,30,.12)'); sh.addColorStop(1, 'rgba(105,70,30,0)');
    c.fillStyle = sh; c.beginPath(); c.arc(0, 0, rad, 0, Math.PI * 2); c.fill();
    c.restore();

    var SS = 2, W2 = bw * SS, H2 = bh * SS;
    var tmp = document.createElement('canvas'); tmp.width = W2; tmp.height = H2;
    var tc = tmp.getContext('2d'), img = tc.createImageData(W2, H2), D = img.data;
    var A = g.rings[0], B = g.rings[1], rings = g.rings;
    var lim = 1 + BAND.hw + BAND.ht + 0.02;
    var best = [[-1, 0, 0], [-1, 0, 0]];
    var dx = CD[0], dy = CD[1], dz = CD[2];
    for (var j = 0; j < H2; j++) {
      var sy = by + (j + 0.5) / SS;
      for (var i = 0; i < W2; i++) {
        var sx = bx + (i + 0.5) / SS;
        var ux = (sx - g.X0) / s, uy = -(sy - g.Y0) / s;
        // originea razei: punctul de pe ecran, adus în fața scenei
        var ox = ux * CR[0] + uy * CU[0] - 4 * dx, oy = ux * CR[1] + uy * CU[1] - 4 * dy, oz = ux * CR[2] + uy * CU[2] - 4 * dz;
        // intervalul de căutare: sferele care cuprind cele două inele
        var t0 = 1e9, t1 = -1e9;
        for (var q = 0; q < 2; q++) {
          var C = rings[q].c, lx = ox - C[0], ly = oy - C[1], lz = oz - C[2];
          var bb = lx * dx + ly * dy + lz * dz, cc = lx * lx + ly * ly + lz * lz - lim * lim, disc = bb * bb - cc;
          if (disc > 0) { var sq = Math.sqrt(disc); if (-bb - sq < t0) t0 = -bb - sq; if (-bb + sq > t1) t1 = -bb + sq; }
        }
        if (t1 < t0) continue;
        var t = Math.max(t0, 0), hit = -1, px, py, pz;
        for (var it = 0; it < 120 && t < t1; it++) {
          px = ox + dx * t; py = oy + dy * t; pz = oz + dz * t;
          var da = ringSDF(A, px, py, pz), db = ringSDF(B, px, py, pz), d = da < db ? da : db;
          if (d < 0.0007) { hit = da < db ? 0 : 1; break; }
          t += d > 0.002 ? d * 0.9 : 0.002;
        }
        if (hit < 0) continue;
        var R = rings[hit];
        // normala, din gradientul profilului eliptic
        var ex = px - R.c[0], ey = py - R.c[1], ez = pz - R.c[2];
        var a = ex * R.n[0] + ey * R.n[1] + ez * R.n[2];
        var rx = ex - a * R.n[0], ry = ey - a * R.n[1], rz = ez - a * R.n[2], rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
        var gx = (rl - 1) / (BAND.ht * BAND.ht), gy = a / (BAND.hw * BAND.hw);
        var nx = gx * rx / rl + gy * R.n[0], ny = gx * ry / rl + gy * R.n[1], nz = gx * rz / rl + gy * R.n[2];
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        var dn = dx * nx + dy * ny + dz * nz;
        if (dn > 0) { nx = -nx; ny = -ny; nz = -nz; dn = -dn; }
        var fx = dx - 2 * dn * nx, fy = dy - 2 * dn * ny, fz = dz - 2 * dn * nz;
        var e = env(fx, fy, fz);
        // umbra de contact: aproape de cealaltă verighetă lumina scade
        var other = ringSDF(rings[1 - hit], px, py, pz), ao = 0.45 + 0.55 * smooth(0, 0.28, other);
        // partea de jos a inelului, spre masă, primește mai puțină lumină
        ao *= 0.8 + 0.2 * smooth(-0.6, 0.4, ny);
        e *= ao;
        var fr = Math.pow(1 + dn, 5) * 0.55;                                 // Fresnel: margini mai deschise
        var r = 255 * (1.0 * e * (1 - fr) + e * fr + Math.max(0, e - 1.05) * 0.5);
        var gg = 255 * (0.74 * e * (1 - fr) + 0.93 * e * fr + Math.max(0, e - 1.05) * 0.55);
        var bl = 255 * (0.3 * e * (1 - fr) + 0.78 * e * fr + Math.max(0, e - 1.05) * 0.5);
        var k = (j * W2 + i) * 4;
        D[k] = r > 255 ? 255 : r; D[k + 1] = gg > 255 ? 255 : gg; D[k + 2] = bl > 255 ? 255 : bl; D[k + 3] = 255;
        // locul cel mai luminos din jumătatea de sus a fiecărei verighete = unde apare sclipirea
        if (e > best[hit][0] && py > R.c[1]) best[hit] = [e, sx, sy];
      }
    }
    tc.putImageData(img, 0, 0);
    c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(tmp, bx, by, bw, bh); c.restore();
    for (var h = 0; h < 2; h++) if (best[h][0] > 0) g.stars[h] = [best[h][1], best[h][2]];
  }

  function drawArrow(c, g) {
    var a = g.arrow, d = g.dpr;
    // halou crem moale în spate: săgeata rămâne lizibilă și peste fotografii / fundaluri închise
    var my = (a.top + a.bot) / 2, hr = 44 * d;
    var hg = c.createRadialGradient(a.x, my, 0, a.x, my, hr);
    hg.addColorStop(0, 'rgba(250,244,234,.92)'); hg.addColorStop(0.6, 'rgba(250,244,234,.7)'); hg.addColorStop(1, 'rgba(250,244,234,0)');
    c.fillStyle = hg; c.beginPath(); c.arc(a.x, my, hr, 0, 6.2832); c.fill();
    var gr = c.createLinearGradient(0, a.top, 0, a.bot);
    gr.addColorStop(0, 'rgba(184,140,70,.25)'); gr.addColorStop(0.3, '#c0924a'); gr.addColorStop(1, '#8f6a30');
    c.strokeStyle = gr; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = a.lw;
    c.beginPath(); c.moveTo(a.x, a.top); c.lineTo(a.x, a.bot); c.stroke();
    c.strokeStyle = '#8f6a30';
    c.beginPath(); c.moveTo(a.x - a.head, a.bot - a.head); c.lineTo(a.x, a.bot); c.lineTo(a.x + a.head, a.bot - a.head); c.stroke();
  }

  NP.shapes = {
    build: build, layout: layout, rng: rng, drawRings: drawRings, drawArrow: drawArrow,
    NAMES: ['ring', 'arrow', 'ringBig', 'appearRing', 'appearArrow', 'appearRingBig', 'loose', 'fall']
  };
})(window.NP = window.NP || {});
