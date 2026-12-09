# Invitație de nuntă · Angel & Ioana

Site static, fără build: `index.html` (invitația), `img/`, `muzica-v4.mp3`, `panou.html` (panou local
pentru confirmări din CSV), `particule/` (animația cu verighete, adăugată peste invitație).

## Reguli

- `index.html` nu se modifică decât când utilizatorul cere explicit acea parte. Funcțiile noi se
  adaugă în fișiere separate (`particule/`) și se injectează din JS. Verifică cu `git diff --stat index.html`.
- Textul din interfață e în română; asistentul răspunde în română.
- Nimic nu se salvează (commit), nu se urcă (push) și nu se publică fără acordul utilizatorului.
- Nu există issues sau CI. Lucrul merge pe ramuri `claude/...`, apoi fast-forward în `main`.

## Verificare (gates)

- `node --check particule/*.js` pentru fiecare fișier JS modificat.
- Test real în browser la 390 × 663 (iPhone cu barele browserului) și 390 × 844, server local
  `python -m http.server 8765` (vezi `.claude/launch.json`). `?debug=1` expune `NP_debug`
  (`tick`, `freeze`, `next`, `instant`); `?reduce=1` testează modul static.
- Consola fără erori. Pagina-țintă a săgeții se verifică numeric (`getBoundingClientRect`).

## Publicare

- Site-ul live: https://invitatie-nunta-angel-ioana.github.io/ (repo
  `invitatie-nunta-angel-ioana/invitatie-nunta-angel-ioana.github.io`, cont GitHub `gitpages-angel`).
- Sursa: repo privat `angel-iana/nunta-angel-ioana`. Pentru push acolo: `gh auth switch -u angel-iana`,
  apoi înapoi la `gitpages-angel`.
- Copia publică e în `C:\Users\user\Documents\GitHub\nunta-pages` (remote `pages`, fără istoric):
  `git archive HEAD | tar -x` din sursă, commit, `git push pages main`. Fără ștergeri forțate.
- GitHub Pages ține fișierele în cache ~10 minute; pe telefon se vede varianta nouă după aceea.
- Netlify (`…netlify.app`) e oprit (fără credite) și arată o variantă veche.
- Confirmările: pe GitHub Pages prin Web3Forms (`CONFIG.web3key`) pe e-mail, plus WhatsApp.
