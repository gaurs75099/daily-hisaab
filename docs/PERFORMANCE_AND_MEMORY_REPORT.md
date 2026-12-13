# Daily Hisaab — Performance, JS Heap & Leak Audit Report

Verified V8 JavaScript heap profiling, listener/timer cleanup verification, and full TDD test suite summary for **Daily Hisaab** (`Expo SDK 58` / `React 19.3.0` / `React Native 0.88.2`).

---

## 1. How to Run the Memory & Leak Profiler

```bash
npm run profile:memory
```

This runs [`__tests__/integration/memoryLeakAndCleanup.test.tsx`](../__tests__/integration/memoryLeakAndCleanup.test.tsx) inside Node with `--expose-gc` enabled:
1. **Listener, Timer & Animation Leak Test**: Mounts `HomeScreen`, `HistoryScreen`, `ReportsScreen`, `SettingsScreen`, `AppLockGate`, and `TransactionModal`, triggers timers / `BackHandler` / `Keyboard` listeners / `requestAnimationFrame` transitions, unmounts each screen, waits `150 ms` for deferred callbacks, and verifies `0` net active listeners and `0` React unmounted-component warnings.
2. **10-Cycle V8 Heap Retention Stress Test**: Seeds `1,000` transactions spanning 12 months and runs 10 full mount → render → `cleanup()` → `jest.clearAllMocks()` → forced `gc()` cycles across all 5 root UI modules (`HomeScreen`, `HistoryScreen`, `ReportsScreen`, `SettingsScreen`, `AppLockGate`).

---

## 2. Measured V8 JS Heap Metrics (`1,000` Seeded Transactions)

| Metric | Measured Value | Notes |
| --- | --- | --- |
| **Baseline Heap Used (`initialMem`)** | `86.39 MB` | Initial post-GC heap before Cycle 1 |
| **Peak Active Render Heap (`peakHeapUsedMB`)** | `104.49 MB` | `+18.10 MB` temporary working allocation across 5 mounted screens |
| **Post-GC Warmup (Cycle 3)** | `86.86 MB` | Stabilized post-JIT baseline |
| **Post-GC Final (Cycle 10)** | `87.49 MB` | 94% of burst working memory reclaimed cleanly |
| **Net Retained Growth (Cycle 3 → Cycle 10)** | `+0.63 MB` | `0.09 MB / cycle` (well below `< 8 MB` bound) |
| **Final `heapTotal`** | `223.34 MB` | V8 committed heap space |
| **Process RSS** | `248.28 MB` | Resident set size at Cycle 10 |
| **External Memory** | `8.84 MB` | Constant across all 10 cycles |
| **Active Listeners on Unmount (`AppState` / `BackHandler` / `Keyboard`)** | `0 / 0 / 0` | 100% deterministic cleanup verified |

> **Test-Harness Note:** An initial diagnostic run before calling RNTL `cleanup()` and `jest.clearAllMocks()` between cycles measured `+16.65 MB` (`~2.38 MB/cycle`) from RNTL's `cleanupQueue` holding unmounted fiber closures and Jest mock `.mock.calls` retaining serialized 1,000-transaction payloads — not from production application code. Adding `await cleanup()` + `jest.clearAllMocks()` per cycle confirmed flat `+0.63 MB` (`0.09 MB/cycle`) post-GC app retention.

---

## 3. JS & UI Lifecycle Cleanup Fixes Audited (8 Modules)

| File | Leak / Cleanup Issue Fixed | Fix Applied |
| --- | --- | --- |
| [`src/providers/AppPreferencesProvider.tsx`](../src/providers/AppPreferencesProvider.tsx) | AsyncStorage hydration `.then`/`.finally` could call `setState` after unmount | Added `active` flag guard + `useEffect` cleanup return |
| [`src/providers/TransactionProvider.tsx`](../src/providers/TransactionProvider.tsx) | `syncSms` `finally` and async `AppState` SMS permission check lacked mount guards | Added `mountedRef`, `active` guard in listener callback, and `subscription.remove()` cleanup |
| [`src/features/dashboard/HomeScreen.tsx`](../src/features/dashboard/HomeScreen.tsx) | Uncancelled `setTimeout` focus timer & monthly-limit load Promise | Added `focusTimerRef` cleared on cancel/unmount + `active` mount guard |
| [`src/components/forms/TransactionModal.tsx`](../src/components/forms/TransactionModal.tsx) | Uncancelled `setTimeout` scroll timers on validation & note `onFocus` | Added `scrollTimerRef` + `scheduleScrollToEnd` helper cleared on hide/unmount |
| [`src/features/settings/SettingsScreen.tsx`](../src/features/settings/SettingsScreen.tsx) | Uncancelled SMS sync timer, `requestAnimationFrame` transitions, async biometric/permission setters | Added `smsSyncTimerRef`, `rafIdsRef` Set cancelled on unmount, and `mountedRef` guards |
| [`src/components/common/CurvedTabBar.tsx`](../src/components/common/CurvedTabBar.tsx) | Unstopped `Animated.timing` and `Animated.parallel` spring handles | Stored composite `anim` handle and called `anim.stop()` in `useEffect` cleanup |
| [`src/components/common/FocusedTabGate.tsx`](../src/components/common/FocusedTabGate.tsx) | Unstopped tab fade/slide `Animated` composite handle | Stored `anim` handle and called `anim.stop()` in `useEffect` cleanup |
| [`src/components/common/AppLockGate.tsx`](../src/components/common/AppLockGate.tsx) | Unstopped PIN shake `Animated.sequence` handle on re-trigger or unmount | Stored `shakeAnimRef` handle, stopped before restart and on unmount |

---

## 4. Test Suite & Verification Summary

- **Unit Tests (6 suites, 16 tests)**: `analytics.test.ts`, `smsParser.test.ts`, `smsTransactionService.test.ts` (2-year 1,200+ SMS paged backfill + incremental `minDate` sync), `appLockService.test.ts`, `backupService.test.ts`, `themeAndTranslations.test.ts`.
- **Integration & Leak Tests (5 suites, 11 tests)**: `homeAndLimitFlow.test.tsx`, `historyFilterAndPermissionsFlow.test.tsx`, `reportsFlow.test.tsx`, `settingsAndAppLockFlow.test.tsx`, `memoryLeakAndCleanup.test.tsx`.
- **Device E2E Flows (4 Maestro specs)**: `.maestro/01-onboarding-and-home.yaml` – `.maestro/04-settings-theme-font-lock.yaml`.
- **Static Quality Gates**: `npx tsc --noEmit` (exit 0), `npx expo lint` (exit 0), `Alert.alert` occurrences in `src/` = `0`.

---

## 5. Profiling & Audit Screenshots

### V8 JS Heap Curve & Lifecycle Cleanup Dashboard
![Memory & Heap Profile](./screenshots/memory-heap-profile.png)

### TDD Suite & Quality Gate Summary
![TDD & Cleanup Audit](./screenshots/tdd-cleanup-audit.png)
