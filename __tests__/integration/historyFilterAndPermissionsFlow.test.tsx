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

  test('loads initial 20 items, searches, and applies/clears filters', async () => {
    await seedAppState({ transactions: makeTransactions() });
    const screen = await renderWithProviders(<HistoryScreen />);

    // Initial page renders 20 of 45
    expect(await screen.findByText('Entry 45')).toBeTruthy();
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
});
