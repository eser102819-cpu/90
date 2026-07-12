// smoke-test.mjs — test dymny warstwy domenowej i store'u (Node, mock localStorage).
const mem = new Map();
globalThis.localStorage = {
  getItem: k => mem.has(k) ? mem.get(k) : null,
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k)
};

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok  :', msg); };

const { generateSchedule, programDay, todaySchedule } = await import('./js/domain/schedule.js');
const { readiness, gates, recommendation, exerciseDecision, smartIds, painZone, mission } = await import('./js/domain/engine.js');
const store = await import('./js/core/store.js');
const { updateDerived, weeklyVolume, calculateStreak, trendRows } = await import('./js/domain/metrics.js');
const { finishSession, saveSafetyDay } = await import('./js/domain/session.js');
const { exerciseDB } = await import('./js/data/exercises.js');

const { state, TODAY, getEmptyCheckin } = store;

// Harmonogram
const sched = generateSchedule(TODAY);
assert(sched.length === 90, 'harmonogram ma 90 dni');
assert(sched[0].date === TODAY && sched[0].day === 1, 'dzień 1 = dzisiaj');
assert(sched.filter(d => d.deload).length === 21, 'deload co 4. tydzień (3 tygodnie × 7)');

// Stan domyślny
assert(state.version === 2, 'schema v2');
assert(programDay(state, TODAY) === 1, 'programDay=1 na starcie');
assert(Object.keys(state.progression).length === Object.keys(exerciseDB).length, 'progresja dla każdego ćwiczenia');

// Silnik — dane bazowe
const c0 = getEmptyCheckin();
assert(readiness(c0) === 100 - 2*7 - 3*4 + 2*4 + 2*3, `readiness bazowy = ${readiness(c0)}`);
assert(painZone(2)[0] === 'green' && painZone(5)[0] === 'yellow' && painZone(7)[0] === 'red', 'strefy bólu');
const g0 = gates(c0);
assert(Object.keys(g0).length === 5, '5 bramek');
assert(g0.knee.status === 'green' && g0.systemic.status === 'green', 'bramki zielone przy bazie');

// Rekomendacja standardowa
const rec0 = recommendation(state, TODAY);
assert(rec0.key === 'standard' && rec0.status === 'green', `rekomendacja standard (${rec0.key})`);
assert(rec0.exerciseIds.length > 0, 'sesja ma ćwiczenia');
assert(mission(rec0)[0].length > 0, 'misja generowana');

// Red flag → safety
const cRF = { ...c0, redFlags: ['x'] };
assert(readiness(cRF) === 0, 'red flag zeruje readiness');
assert(recommendation(state, TODAY, cRF).key === 'safety', 'red flag → dzień bezpieczeństwa');

// Kolano czerwone → swap / recovery regionalne
const cKnee = { ...c0, kneePain: 7 };
const gK = gates(cKnee);
assert(gK.knee.status === 'red', 'kolano czerwone przy bólu 7');
const dSq = exerciseDecision('squatBox', gK);
assert(dSq.status === 'red' && dSq.swap === 'gluteBridge', 'squat → swap na gluteBridge');
assert(recommendation(state, TODAY, cKnee).key === 'recovery', 'czerwona bramka regionalna → recovery');

// Żółta bramka → plan lekki + smart swaps
const cY = { ...c0, wristPain: 4 };
const recY = recommendation(state, TODAY, cY);
assert(recY.key === 'light', 'żółta bramka → plan lekki');
const sm = smartIds(['pullPrep', 'gluteBridge'], gates(cY));
assert(sm.swaps.length >= 1, 'smartIds raportuje swapy');

// Sesja end-to-end
state.today.completedExercises.push('gluteBridge');
state.today.exerciseLogs.gluteBridge = [{ side: '—', load: '20', reps: 12, rpe: 6, rir: 3, quality: 9 }];
state.today.post = { painAfter: 2, rpe: 6, rir: 3, reaction24: 'stable', win: 'test' };
const { session } = finishSession();
assert(state.sessions.length === 1, 'sesja zapisana');
assert(session.post.painAfter === 2 && session.exerciseLogs.gluteBridge.length === 1, 'log serii w sesji');
assert(state.progression.gluteBridge.status === 'green' && state.progression.gluteBridge.tolerated === 1, 'progresja: tolerated++');
assert(state.today.completedExercises.length === 0, 'check-in wyzerowany po sesji');
assert(calculateStreak(state, TODAY) === 1, 'streak=1');

// Metryki pochodne
const rec1 = updateDerived(state, TODAY);
assert(state.painLoad.stability === 100, 'stabilność 100% (1/1 stabilna)');
assert(typeof rec1.type === 'string', 'updateDerived zwraca rekomendację');
const vol = weeklyVolume(state, TODAY);
assert(vol.glutes >= 1, `objętość glutes=${vol.glutes}`);
assert(trendRows(state).length === 4, 'trend: 4 wiersze');

// Dzień bezpieczeństwa + persystencja/migracja
saveSafetyDay();
assert(state.safetyDays.length === 1, 'dzień bezpieczeństwa zapisany');
const raw = JSON.parse(localStorage.getItem(store.STORAGE_KEY));
assert(raw.sessions.length === 1 && raw.version === 2, 'persystencja działa');
const migrated = store.migrate({ sessions: raw.sessions, settings: { startDate: TODAY } });
assert(migrated.schedule.length === 90 && migrated.progression.squatBox, 'migracja uzupełnia braki');

console.log(process.exitCode ? '\n== TESTY: BŁĘDY ==' : '\n== TESTY: WSZYSTKO OK ==');
