import React from 'react';
import Toast from 'react-native-toast-message';
import { fireEvent, waitFor } from '@testing-library/react-native';
import HistoryScreen from '../../src/features/transactions/HistoryScreen';
import { Transaction } from '../../src/types/transaction';
import { renderWithProviders, seedAppState } from '../helpers/renderWithProviders';

describe('HistoryScreen pagination, filters, and view/edit/delete permissions', () => {
  const makeTransactions = (): Transaction[] => {
    const now = Date.now();
    return Array.from({ length: 45 }, (_, idx) => {
      const n = 45 - idx;
      const isIncome = n % 5 === 0;
      return {
        id: `hist-${n}`,
        type: isIncome ? 'income' : 'expense',
        amount: 100 * n,
        title: `Entry ${n}`,
        category: isIncome ? 'Salary' : n % 2 === 0 ? 'Food' : 'Transport',
        wallet: 'UPI',
        note: `Transaction note ${n}`,
        date: '2026-12-10',
        timestamp: now + n * 1000,
        icon: isIncome ? 'wallet' : 'restaurant',
        color: isIncome ? '#34D399' : '#FF8A65',
      };
    });
  };

  test('loads initial 10 items, paginates 10 at a time on scroll, searches, and applies/clears filters', async () => {
    await seedAppState({ transactions: makeTransactions() });
    const screen = await renderWithProviders(<HistoryScreen />);

    // Initial page renders 10 of 45 (Entry 45..36)
    expect(await screen.findByText('Entry 45')).toBeTruthy();
    expect(screen.getByText('Entry 36')).toBeTruthy();
    expect(screen.getByText('Loading more... (10 of 45)')).toBeTruthy();
    expect(screen.queryByText('Entry 35')).toBeNull();

    // Fast-scroll / end-reached burst should load exactly 10 more and ignore rapid duplicate triggers
    const list = screen.getByTestId('history-transaction-list');
    await fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 800 },
        contentSize: { height: 1200, width: 390 },
        layoutMeasurement: { height: 640, width: 390 },
      },
    });
    await fireEvent(list, 'onEndReached');
    // Immediate duplicate onEndReached inside the 120ms lock window must NOT skip a page
    await fireEvent(list, 'onEndReached');

    expect(await screen.findByText('Entry 35')).toBeTruthy();
    expect(screen.getByText('Entry 45')).toBeTruthy();
    expect(screen.getByText('Loading more... (20 of 45)')).toBeTruthy();
    expect(screen.queryByText('Entry 25')).toBeNull();

    // Search narrows down
    await fireEvent.changeText(
      screen.getByPlaceholderText('Search payee, category, note...'),
      'Entry 40',
    );
    expect(await screen.findByText('Entry 40')).toBeTruthy();
    expect(screen.queryByText('Entry 45')).toBeNull();

    // Clear search
    await fireEvent.changeText(
      screen.getByPlaceholderText('Search payee, category, note...'),
      '',
    );

    // Open Filter sheet and filter by Income
    await fireEvent.press(screen.getByLabelText('Filters'));
    expect(await screen.findByText('Type')).toBeTruthy();

    await fireEvent.press(screen.getByText('Income'));
    await fireEvent.press(screen.getByText('Apply'));

    await waitFor(() => {
      expect(screen.getByText('9')).toBeTruthy();
    });
    expect(screen.getByText('Clear all')).toBeTruthy();

    await fireEvent.press(screen.getByText('Clear all'));
    await waitFor(() => {
      expect(screen.getByText('45')).toBeTruthy();
    });
  });

  test('allows View, Edit, and Delete when permissions are enabled', async () => {
    await seedAppState({
      transactions: makeTransactions().slice(0, 3),
    });
    const screen = await renderWithProviders(<HistoryScreen />);

    expect(await screen.findByText('Entry 45')).toBeTruthy();

    // View opens TransactionDetailModal
    await fireEvent.press(screen.getByLabelText('View Entry 45 transaction'));
    expect(await screen.findByText('Transaction Details')).toBeTruthy();
    await fireEvent.press(screen.getByText('Close'));

    // Edit opens TransactionModal
    const editButtons = screen.getAllByLabelText('Edit transaction');
    await fireEvent.press(editButtons[0]);
    expect(await screen.findByText('Edit Transaction')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close'));

    // Delete shows ConfirmDialog and deletes item
    const deleteButtons = screen.getAllByLabelText('Delete transaction');
    await fireEvent.press(deleteButtons[0]);
    expect(await screen.findByText('Delete transaction?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Delete'));

    await waitFor(() => {
      expect(screen.queryByText('Entry 45')).toBeNull();
    });
  });

  test('blocks View, Edit, and Delete with toast when locked in permissions', async () => {
    await seedAppState({
      transactions: makeTransactions().slice(0, 2),
      prefs: {
        'hisabbook.canViewTransactions': 'false',
        'hisabbook.canEditTransactions': 'false',
        'hisabbook.canDeleteTransactions': 'false',
      },
    });
    const screen = await renderWithProviders(<HistoryScreen />);

    expect(await screen.findByText('Entry 45')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('View Entry 45 transaction'));
    expect(screen.queryByText('Transaction Details')).toBeNull();

    await fireEvent.press(screen.getAllByLabelText('Edit transaction')[0]);
    expect(screen.queryByText('Edit Transaction')).toBeNull();

    await fireEvent.press(screen.getAllByLabelText('Delete transaction')[0]);
    expect(screen.queryByText('Delete transaction?')).toBeNull();

    expect(Toast.show).toHaveBeenCalledTimes(3);
  });

  test('stays non-blank during rapid fast scrolling across 150 transactions', async () => {
    const now = Date.now();
    const bulk: Transaction[] = Array.from({ length: 150 }, (_, idx) => {
      const n = 150 - idx;
      return {
        id: `bulk-${n}`,
        type: 'expense',
        amount: 100 + n,
        title: `BulkTx ${n}`,
        category: 'Food',
        wallet: 'UPI',
        note: `Fast scroll item ${n}`,
        date: '2026-12-10',
        timestamp: now + n * 1000,
        icon: 'restaurant',
        color: '#FF8A65',
      };
    });

    await seedAppState({ transactions: bulk });
    const screen = await renderWithProviders(<HistoryScreen />);

    expect(await screen.findByText('Loading more... (10 of 150)')).toBeTruthy();
    expect(screen.getByText('BulkTx 150')).toBeTruthy();

    const list = screen.getByTestId('history-transaction-list');
    for (const y of [500, 1200, 2400, 600]) {
      await fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { height: 2800, width: 390 },
          layoutMeasurement: { height: 640, width: 390 },
        },
      });
    }
    await fireEvent(list, 'onEndReached');

    expect(await screen.findByText('Loading more... (20 of 150)')).toBeTruthy();
    expect(screen.getByText('Transactions')).toBeTruthy();
    expect(screen.getByText('BulkTx 150')).toBeTruthy();

    // Release 120ms lock before next 10-item page
    await new Promise(resolve => setTimeout(resolve, 150));
    await fireEvent(list, 'onEndReached');

    expect(await screen.findByText('Loading more... (30 of 150)')).toBeTruthy();
    expect(screen.getByText('BulkTx 150')).toBeTruthy();
  });

  test('filters transactions by Year and Month', async () => {
    const dated: Transaction[] = [
      {
        id: 'ym-1',
        type: 'expense',
        amount: 500,
        title: 'Jan25Coffee',
        category: 'Food',
        wallet: 'UPI',
        note: 'Coffee in Jan 2025',
        date: '2025-01-14',
        timestamp: new Date('2025-01-14T10:00:00').getTime(),
        icon: 'restaurant',
        color: '#FF8A65',
      },
      {
        id: 'ym-2',
        type: 'expense',
        amount: 1200,
        title: 'Mar25Travel',
        category: 'Transport',
        wallet: 'UPI',
        note: 'Cab in Mar 2025',
        date: '2025-03-19',
        timestamp: new Date('2025-03-19T12:00:00').getTime(),
        icon: 'car',
        color: '#60A5FA',
      },
      {
        id: 'ym-3',
        type: 'income',
        amount: 60000,
        title: 'Dec26Salary',
        category: 'Salary',
        wallet: 'HDFC Bank',
        note: 'Salary Dec 2026',
        date: '2026-12-01',
        timestamp: new Date('2026-12-01T09:00:00').getTime(),
        icon: 'wallet',
        color: '#34D399',
      },
    ];

    await seedAppState({ transactions: dated });
    const screen = await renderWithProviders(<HistoryScreen />);

    expect(await screen.findByText('Dec26Salary')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Filters'));
    expect(await screen.findByText('Year')).toBeTruthy();

    await fireEvent.press(screen.getByText('2025'));
    await fireEvent.press(screen.getByText('Mar'));
    await fireEvent.press(screen.getByText('Apply'));

    expect(await screen.findByText('Mar25Travel')).toBeTruthy();
    expect(screen.queryByText('Jan25Coffee')).toBeNull();
    expect(screen.queryByText('Dec26Salary')).toBeNull();
    expect(screen.getByText('Year: 2025')).toBeTruthy();
    expect(screen.getByText('Month: Mar')).toBeTruthy();

    await fireEvent.press(screen.getByText('Clear all'));
    expect(await screen.findByText('Dec26Salary')).toBeTruthy();
    expect(screen.getByText('Jan25Coffee')).toBeTruthy();
  });

  test('sorts transactions ASC and DESC by Date, Month, Day, Time, and Amount', async () => {
    const items: Transaction[] = [
      {
        id: 'sort-1',
        type: 'expense',
        amount: 300,
        title: 'LateNightSnack',
        category: 'Food',
        wallet: 'UPI',
        note: '20 Jan night snack',
        date: '2025-01-20',
        timestamp: new Date('2025-01-20T21:30:00').getTime(),
        icon: 'restaurant',
        color: '#FF8A65',
      },
      {
        id: 'sort-2',
        type: 'expense',
        amount: 1500,
        title: 'EarlyMorningCab',
        category: 'Transport',
        wallet: 'UPI',
        note: '05 Mar morning cab',
        date: '2025-03-05',
        timestamp: new Date('2025-03-05T08:15:00').getTime(),
        icon: 'car',
        color: '#60A5FA',
      },
      {
        id: 'sort-3',
        type: 'expense',
        amount: 800,
        title: 'AfternoonGroceries',
        category: 'Groceries',
        wallet: 'UPI',
        note: '10 Dec afternoon groceries',
        date: '2026-12-10',
        timestamp: new Date('2026-12-10T14:00:00').getTime(),
        icon: 'cart',
        color: '#34D399',
      },
    ];

    await seedAppState({ transactions: items });
    const screen = await renderWithProviders(<HistoryScreen />);

    expect(await screen.findByText('AfternoonGroceries')).toBeTruthy();

    const getOrder = () =>
      screen
        .getAllByLabelText(/View .* transaction/)
        .map(el => String(el.props.accessibilityLabel));

    // 1. Date + ASC -> 2025-01-20 first
    await fireEvent.press(screen.getByLabelText('Filters'));
    await fireEvent.press(await screen.findByText('Date'));
    await fireEvent.press(screen.getByText('ASC ↑'));
    await fireEvent.press(screen.getByText('Apply'));

    expect(await screen.findByText('Sort: Date (ASC ↑)')).toBeTruthy();
    expect(getOrder()).toEqual([
      'View LateNightSnack transaction',
      'View EarlyMorningCab transaction',
      'View AfternoonGroceries transaction',
    ]);

    // 2. Month + ASC -> month headers Jan 2025, Mar 2025, Dec 2026
    await fireEvent.press(screen.getByLabelText('Filters'));
    const monthMatches = await screen.findAllByText('Month');
    await fireEvent.press(monthMatches[monthMatches.length - 1]);
    await fireEvent.press(screen.getByText('Apply'));

    expect(await screen.findByText('Sort: Month (ASC ↑)')).toBeTruthy();
    expect(screen.getByText('Jan 2025')).toBeTruthy();
    expect(screen.getByText('Mar 2025')).toBeTruthy();
    expect(screen.getByText('Dec 2026')).toBeTruthy();

    // 3. Time + ASC -> 08:15 < 14:00 < 21:30
    await fireEvent.press(screen.getByLabelText('Filters'));
    await fireEvent.press(await screen.findByText('Time'));
    await fireEvent.press(screen.getByText('Apply'));

    expect(await screen.findByText('Sort: Time (ASC ↑)')).toBeTruthy();
    expect(getOrder()).toEqual([
      'View EarlyMorningCab transaction',
      'View AfternoonGroceries transaction',
      'View LateNightSnack transaction',
    ]);

    // 4. Day + ASC -> 05 < 10 < 20
    await fireEvent.press(screen.getByLabelText('Filters'));
    await fireEvent.press(await screen.findByText('Day'));
    await fireEvent.press(screen.getByText('Apply'));

    expect(await screen.findByText('Sort: Day (ASC ↑)')).toBeTruthy();
    expect(getOrder()).toEqual([
      'View EarlyMorningCab transaction',
      'View AfternoonGroceries transaction',
      'View LateNightSnack transaction',
    ]);

    // 5. Amount + DESC -> 1500 > 800 > 300
    await fireEvent.press(screen.getByLabelText('Filters'));
    await fireEvent.press(await screen.findByText('Amount'));
    await fireEvent.press(screen.getByText('DESC ↓'));
    await fireEvent.press(screen.getByText('Apply'));

    expect(await screen.findByText('Sort: Amount (DESC ↓)')).toBeTruthy();
    expect(getOrder()).toEqual([
      'View EarlyMorningCab transaction',
      'View AfternoonGroceries transaction',
      'View LateNightSnack transaction',
    ]);
  });
});
