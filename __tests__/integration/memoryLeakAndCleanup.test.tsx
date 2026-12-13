import React from 'react';
import { AppState, BackHandler, Keyboard } from 'react-native';
import { cleanup, fireEvent } from '@testing-library/react-native';
import HomeScreen from '../../src/features/dashboard/HomeScreen';
import HistoryScreen from '../../src/features/transactions/HistoryScreen';
import ReportsScreen from '../../src/features/reports/ReportsScreen';
import SettingsScreen from '../../src/features/settings/SettingsScreen';
import AppLockGate from '../../src/components/common/AppLockGate';
import TransactionModal from '../../src/components/forms/TransactionModal';
import { Transaction } from '../../src/types/transaction';
import {
  renderWithProviders,
  seedAppState,
} from '../helpers/renderWithProviders';

function buildTransactions(count: number): Transaction[] {
  const year = new Date().getFullYear();
  return Array.from({ length: count }, (_, idx) => {
    const month = String((idx % 12) + 1).padStart(2, '0');
    const day = String((idx % 28) + 1).padStart(2, '0');
    const isIncome = idx % 6 === 0;
    return {
      id: `mem-tx-${idx}`,
      type: isIncome ? 'income' : 'expense',
      amount: 150 + (idx % 25) * 40,
      title: isIncome ? `Credit ${idx}` : `Merchant ${idx}`,
      category: isIncome ? 'Salary' : idx % 2 === 0 ? 'Food' : 'Shopping',
      wallet: idx % 3 === 0 ? 'HDFC Bank' : 'UPI',
      note: `Automated leak test entry #${idx}`,
      date: `${year}-${month}-${day}`,
      timestamp:
        new Date(`${year}-${month}-${day}T10:30:00`).getTime() + idx * 1000,
      icon: isIncome ? 'wallet' : 'restaurant',
      color: isIncome ? '#34D399' : '#FF8A65',
    };
  });
}

function toMB(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

describe('JS memory leaks, listener/timer cleanup, and heap profiling', () => {
  test('cleans up all listeners, timers, and animations with zero leaks on unmount', async () => {
    const counts = {
      appStateAdded: 0,
      appStateRemoved: 0,
      backAdded: 0,
      backRemoved: 0,
      keyboardAdded: 0,
      keyboardRemoved: 0,
    };

    const origAppStateAdd = AppState.addEventListener;
    const origBackAdd = BackHandler.addEventListener;
    const origKeyboardAdd = Keyboard.addListener;
    const callAppStateAdd = origAppStateAdd as unknown as (
      this: typeof AppState,
      t: string,
      h: (...args: unknown[]) => void,
    ) => { remove?: () => void } | undefined;

    AppState.addEventListener = ((type, handler) => {
      counts.appStateAdded += 1;
      const sub = callAppStateAdd.call(
        AppState,
        type,
        handler as (...args: unknown[]) => void,
      );
      let removed = false;
      return {
        remove: () => {
          if (!removed) {
            removed = true;
            counts.appStateRemoved += 1;
          }
          sub?.remove?.();
        },
      };
    }) as typeof AppState.addEventListener;

    BackHandler.addEventListener = ((eventName, handler) => {
      counts.backAdded += 1;
      const sub = origBackAdd.call(BackHandler, eventName, handler);
      let removed = false;
      return {
        remove: () => {
          if (!removed) {
            removed = true;
            counts.backRemoved += 1;
          }
          sub?.remove?.();
        },
      };
    }) as typeof BackHandler.addEventListener;

    Keyboard.addListener = ((eventType, listener) => {
      counts.keyboardAdded += 1;
      const sub = origKeyboardAdd.call(Keyboard, eventType, listener);
      let removed = false;
      return {
        remove: () => {
          if (!removed) {
            removed = true;
            counts.keyboardRemoved += 1;
          }
          sub?.remove?.();
        },
      };
    }) as typeof Keyboard.addListener;

    const errorSpy = jest.spyOn(console, 'error');

    try {
      await seedAppState({ transactions: buildTransactions(24) });

      // 1. HomeScreen: trigger monthly-limit edit focus timer and unmount early
      const home = await renderWithProviders(<HomeScreen />);
      await home.findByText('Monthly Expense Limit', {}, { timeout: 10000 });
      await fireEvent.press(home.getByText('Add'));
      await home.unmount();

      // 2. HistoryScreen: open Filter sheet (BackHandler) and unmount
      const history = await renderWithProviders(<HistoryScreen />);
      await history.findByText('Merchant 23', {}, { timeout: 10000 });
      await fireEvent.press(history.getByLabelText('Filters'));
      await history.findByText('Type', {}, { timeout: 5000 });
      await history.unmount();

      // 3. ReportsScreen: switch to Yearly charts and unmount
      const reports = await renderWithProviders(<ReportsScreen />);
      await reports.findByText('Statistics', {}, { timeout: 10000 });
      await fireEvent.press(reports.getByText('Yearly'));
      await reports.unmount();

      // 4. SettingsScreen + AppLockGate: trigger Theme rAF transition and unmount
      const settings = await renderWithProviders(
        <>
          <SettingsScreen />
          <AppLockGate />
        </>,
      );
      await settings.findByText('Settings', {}, { timeout: 10000 });
      await fireEvent.press(settings.getByText('Theme'));
      await settings.findByText('Midnight Ocean', {}, { timeout: 5000 });
      await fireEvent.press(settings.getByText('Midnight Ocean'));
      await settings.unmount();

      // 5. TransactionModal: trigger note validation scroll timer & keyboard listeners, then unmount
      const modal = await renderWithProviders(
        <TransactionModal
          visible
          editing={null}
          onClose={jest.fn()}
          onSave={jest.fn()}
        />,
      );
      const submitBtns = await modal.findAllByText('Add Transaction');
      await fireEvent.press(submitBtns[submitBtns.length - 1]);
      await modal.unmount();

      // Allow any uncancelled async timers / microtasks to surface
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(counts.appStateAdded).toBeGreaterThan(0);
      expect(counts.backAdded).toBeGreaterThan(0);
      expect(counts.keyboardAdded).toBeGreaterThan(0);

      expect(counts.appStateAdded - counts.appStateRemoved).toBe(0);
      expect(counts.backAdded - counts.backRemoved).toBe(0);
      expect(counts.keyboardAdded - counts.keyboardRemoved).toBe(0);

      const unmountErrors = errorSpy.mock.calls.filter(call =>
        call
          .map(String)
          .join(' ')
          .toLowerCase()
          .includes('unmounted component'),
      );
      expect(unmountErrors).toHaveLength(0);
    } finally {
      AppState.addEventListener = origAppStateAdd;
      BackHandler.addEventListener = origBackAdd;
      Keyboard.addListener = origKeyboardAdd;
      errorSpy.mockRestore();
    }
  });

  test('maintains bounded JS heap size across repeated mount/unmount cycles with 1,000 transactions', async () => {
    await seedAppState({ transactions: buildTransactions(1000) });

    const runGc = () => {
      const maybeGc = (globalThis as { gc?: () => void }).gc;
      if (typeof maybeGc === 'function') {
        maybeGc();
      }
    };

    runGc();
    const initialMem = process.memoryUsage();
    const cycles: Array<{
      cycle: number;
      heapUsedMB: number;
      heapTotalMB: number;
      rssMB: number;
      externalMB: number;
    }> = [];

    let peakHeapBytes = initialMem.heapUsed;

    for (let cycle = 1; cycle <= 10; cycle += 1) {
      const view = await renderWithProviders(
        <>
          <HomeScreen />
          <HistoryScreen />
          <ReportsScreen />
          <SettingsScreen />
          <AppLockGate />
        </>,
      );

      await view.findByText('Monthly Expense Limit', {}, { timeout: 15000 });
      await view.findByText('Statistics', {}, { timeout: 15000 });

      const midMem = process.memoryUsage();
      if (midMem.heapUsed > peakHeapBytes) {
        peakHeapBytes = midMem.heapUsed;
      }

      await cleanup();
      jest.clearAllMocks();
      await new Promise(resolve => setTimeout(resolve, 10));
      runGc();
      runGc();

      const afterMem = process.memoryUsage();
      cycles.push({
        cycle,
        heapUsedMB: toMB(afterMem.heapUsed),
        heapTotalMB: toMB(afterMem.heapTotal),
        rssMB: toMB(afterMem.rss),
        externalMB: toMB(afterMem.external),
      });
    }

    // Measure retained heap delta after JIT warmup (cycle 3 -> cycle 10)
    const postWarmupMB = cycles[2].heapUsedMB;
    const finalHeapMB = cycles[cycles.length - 1].heapUsedMB;
    const netRetainedDeltaMB = Number((finalHeapMB - postWarmupMB).toFixed(2));
    const perCycleDeltaMB = Number((netRetainedDeltaMB / 7).toFixed(3));

    const gcExposed =
      typeof (globalThis as { gc?: () => void }).gc === 'function';

    const summary = {
      datasetSize: 1000,
      gcExposed,
      baselineHeapUsedMB: toMB(initialMem.heapUsed),
      peakHeapUsedMB: toMB(peakHeapBytes),
      postWarmupCycle3MB: postWarmupMB,
      finalCycle10MB: finalHeapMB,
      netRetainedDeltaMB,
      perCycleDeltaMB,
      heapTotalMB: cycles[cycles.length - 1].heapTotalMB,
      rssMB: cycles[cycles.length - 1].rssMB,
      cycles,
    };

    process.stdout.write(`\n[HEAP_PROFILE] ${JSON.stringify(summary)}\n`);

    expect(cycles).toHaveLength(10);
    if (gcExposed) {
      expect(netRetainedDeltaMB).toBeLessThan(8);
    }
  }, 120000);
});
