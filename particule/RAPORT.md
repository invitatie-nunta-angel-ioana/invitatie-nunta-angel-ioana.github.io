# Animația cu verighete: raport

## Integrare: invitația rămâne neschimbată
În `index.html` s-au **adăugat 6 rânduri** înainte de `</body>`: un comentariu, un `<link>` spre `particule/style.css` și 4 `<script>`. Niciun alt rând nu s-a modificat (`git diff --stat`: `6 insertions(+)`, 0 ștergeri). Muzica, plicul și restul invitației funcționează ca înainte.

Toate elementele noi sunt create de `main.js` și stilizate doar în `particule/style.css`:
- **Canvasul `.nfx`.** Fâșie transparentă de 180 px, fixă jos, fără clicuri, cu `z-index` 40.
- **Butonul `.nfx-next`.** Butonul e transparent și stă peste verighete și peste săgeată, cu `aria-label` „Pagina următoare”. Apare doar când verighetele sau săgeata sunt vizibile și nu apare pe ultima pagină.
- **Bara `.nfx-bar`.** Bară de derulare de 3 px în dreapta, doar indicativă, fără clicuri.

Pe durata trecerii line între pagini, `scroll-behavior` de pe `<html>` e suspendat inline și refăcut imediat după.

## Ce face
1. După deschiderea plicului (~4,2 s, când apare citatul), praful auriu se adună jos, la mijloc, și devine **două verighete**.
2. Verighetele stau **3 s**. Apoi, fără nicio atingere, se desfac în particule care cad și se sting.
3. Apare o **săgeată groasă**, aurie, cu halou crem, care pulsează discret.
4. O atingere pe săgeată sau pe verighete duce la pagina următoare printr-o **derulare lină** de 0,9–1,8 s, cu ease-in-out. Derularea se oprește dacă invitatul atinge ecranul. Se poate și derula normal.
5. Pe pagina următoare verighetele se formează din nou, și ciclul se reia.
6. Pe **ultima pagină** verighetele rămân întregi. La fiecare 5 s, pe reflexia cea mai puternică, apare o **sclipire fină de diamant**: o stea cu patru raze, care durează sub o secundă.

Pagina curentă este ultima secțiune al cărei început a trecut de linia aflată la 30% din înălțimea ecranului. Dacă pagina e derulată până jos, contează ultima secțiune.

## Verighetele
- Sunt **două inele 3D înlănțuite liber**, ambele aproape în picioare, cu banda lată și bombată (profil eliptic). Fiecare are 48 px înălțime, iar perechea are ~65 × 52 px pe telefon.
- Se randează **o singură dată**, la încărcare și la redimensionare, prin ray-marching pe funcția de distanță a benzii, cu 2×2 eșantioane pe pixel. Culoarea vine din reflexia unui studio imaginar, tentată cu aur, plus o umbră de contact între inele.
- În animație nu se calculează nimic: se desenează imaginea deja pregătită.
- Timpul de randare a fost ~0,1 s pe PC.
- Mărimea: `NP.config.ringSize`, implicit 24 (raza exterioară, în px CSS). Poate fi schimbată pentru teste cu `?inel=`.

## Runda a doua (după verificarea pe iPhone)
- **Părinții + nașii + numărătoarea = o singură pagină.** Săgeata le aduce centrate, deasupra săgeții. Ca să încapă pe ecranul unui iPhone (~664 px vizibili în Safari), spațiile dintre cele două secțiuni sunt mai mici (doar marginile, din `particule/style.css`, clasele `nfx-pg-a/b`; textele nu se schimbă).
- **„Drumul nostru”:** săgeata mută mirii în 5 opriri (pe drum, la biserică, plecarea, pe drum, la petrecere), câte 2,4 s fiecare. Sub orar: un îndemn animat („Derulați ușor: mirii pornesc la drum”, dispare când ajung) și o notă că detaliile și indicațiile sunt pe pergamentul verde.
- **Pergamentul verde:** săgeata îl parcurge pas cu pas și trece mai departe doar de jos. „Indicații” are un contur auriu care sclipește și, deasupra, mesajul „Apăsați aici pentru a deschide indicațiile în Google Maps ↓”.
- **Ultima pagină:** verighete mai mari (raza 40 px față de 24), în spațiul liber dintre text și maci; urmează pagina dacă derulezi puțin în sus. Stratul lor se randează din timp, într-un moment liniștit.
- Fâșia animației are acum 320 px (era 180), ca să încapă verighetele mari.

## Fișiere (`particule/`)
| Fișier | Rol |
|---|---|
| `shapes.js` | scena 3D a verighetelor și randarea lor, săgeata, țintele particulelor |
| `particles.js` | motorul: N particule în `Float32Array`, morf din pozițiile curente, straturi pre-randate, sclipirea |
| `states.js` | mașina de stări (ciclul pe pagină, ultima pagină) |
| `main.js` | pagina curentă, butonul, derularea lină, bara de derulare, pornirea după plic, pauze, reduced-motion |
| `style.css` | doar stilurile elementelor adăugate |
| `simulare.html` | pagina de simulare: telefon la mărime reală, prim-plan, reglaj de mărime |

## Ce s-a schimbat față de prima specificație, și de ce
- **Compunere `'source-over'` și canvas transparent.** Pe hârtia deschisă a invitației, `'lighter'` ar albi aurul.
- **Ciclul e pe fiecare pagină, temporizat.** Specificația cerea alternanța inele / săgeată la derulare. Ciclul de acum e cel cerut de miri.
- **Verighetele sunt randate 3D o singură dată** (ray-marching), nu desenate din forme 2D. Doar așa înlănțuirea arată naturală.
- **Detectarea paginii după o linie la 30% din ecran**, în loc de IntersectionObserver după acoperire. Cu acoperirea, secțiunile scurte (numărătoarea) erau sărite.

## Teste (browserul din aplicație, 390×844, dpr 2)
- Am trecut cu săgeata prin toate cele 7 pagini, în ordine, până la `RINGS_FINAL`. Sclipirea apare la 5 s.
- Un clic real pe verighete a pornit derularea lină până la pagina următoare, iar `scroll-behavior` a fost refăcut.
- Muzica invitației pornește normal; nu e afectată.
- Nicio eroare în consolă.

## NEVERIFICAT
- fps și timpul de randare a verighetelor pe telefoane reale (estimat 0,3–0,4 s o singură dată, înainte de atingerea plicului).
- Bara de adrese din Safari iOS și Chrome Android, plus zona `safe-area` de jos.
- `prefers-reduced-motion` pornit din sistem (testat doar prin `?reduce=1`).
- Licențe: cod scris de la zero. Fotografiile trimise au fost folosite doar ca reper vizual.

Parametri de test: `?debug=1`, `?n=…`, `?reduce=1`, `?inel=24`, `?demo=1` (după atingerea sigiliului, apasă singur săgeata).
