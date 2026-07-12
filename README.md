# Adaptacja 90 — PWA (v2)

Lokalna aplikacja PWA do bezpiecznej progresji treningowej (check-in objawów → bramki → rekomendacja sesji → log serii → progresja). Bez zewnętrznych bibliotek, bez build stepu — natywne moduły ES.

## Architektura

```
index.html               shell aplikacji (statyczny chrome + <main id="app">)
styles.css               system wizualny (design tokens + komponenty)
sw.js                    service worker (precache shella, SWR, offline fallback)
manifest.webmanifest     manifest PWA
offline.html             strona awaryjna offline
smoke-test.mjs           test dymny domeny i store'u (node smoke-test.mjs)

js/
  main.js                punkt wejścia: mapa akcji + delegacja zdarzeń + init PWA
  core/
    utils.js             czyste funkcje pomocnicze (daty, esc, clamp, download…)
    store.js             jedno źródło prawdy: load / migrate / save / subscribe
  data/
    exercises.js         baza ćwiczeń (dane, zero logiki)
    content.js           treści statyczne (red flagi, drabina, testy, cele…)
  domain/                logika — czyste funkcje, zero DOM i storage
    schedule.js          harmonogram 90 dni
    engine.js            readiness, bramki, decyzje o ćwiczeniach, rekomendacja
    metrics.js           streak, momentum, objętość, trend, updateDerived
    session.js           cykl życia sesji + progresja (jedyne akcje mutujące)
    backup.js            eksport CSV/JSON, import JSON
  ui/                    warstwa prezentacji — czyste funkcje string → HTML
    icons.js             zestaw ikon SVG
    components.js        współdzielone komponenty (chipy, kanały, heatmapa…)
    modals.js            bottom sheety, toasty, konfetti
    render.js            router hashowy + orkiestracja renderu
    views/               dashboard / today / plan+map / more
```

### Zasady

- **Przepływ danych w jedną stronę**: zdarzenie → akcja (mutacja stanu) → `commit()` → render. Pola formularzy zapisują się „cicho" (`save()`) bez przerysowania — fokus i pozycja scrolla są zachowane; rekomendacja przelicza się na `change`.
- **Domena jest czysta**: `engine`/`metrics`/`schedule` nie dotykają DOM ani localStorage — są testowalne w Node (patrz `smoke-test.mjs`, 32 asercje).
- **Migracje**: klucz storage z v1 jest zachowany; każdy odczyt przechodzi przez `migrate()` (scalanie z domyślnymi, walidacja harmonogramu, rollover check-inu po północy). Istniejące dane nie giną.
- **Router hashowy** (`#/today` itd.) — działa przycisk „wstecz" i deep-linki.
- **Stan ulotny UI** (rozwinięte karty ćwiczeń) żyje poza persystencją.

## Uruchomienie

```bash
python -m http.server 8080
# → http://localhost:8080
```

Service worker wymaga `localhost` albo HTTPS (moduły ES również nie działają z `file://`). Instalacja PWA: przycisk „Instaluj" lub ikona w pasku przeglądarki.

## Test dymny

```bash
node smoke-test.mjs
```

## Dane

Dane żyją w `localStorage`. Regularnie:

- **eksport JSON** — backup,
- **import JSON** — odtworzenie danych,
- **eksport CSV** — analiza historii.

## Uwaga kliniczna

Aplikacja wspiera prowadzenie zaakceptowanego planu ruchowego i autoregulację obciążenia. Nie zastępuje lekarza ani fizjoterapeuty. Przy czerwonych flagach trening jest blokowany i zapisywany jako dzień bezpieczeństwa.
