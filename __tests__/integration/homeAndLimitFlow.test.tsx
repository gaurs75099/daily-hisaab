import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, waitFor } from '@testing-library/react-native';
import HomeScreen from '../../src/features/dashboard/HomeScreen';
import { getLocalDateKey } from '../../src/utils/format';
import { Transaction } from '../../src/types/transaction';
import { renderWithProviders, seedAppState } from '../helpers/renderWithProviders';

describe('HomeScreen full E2E user flows', () => {
  const buildMonthTransactions = (): Transaction[] => {
    const today = getLocalDateKey(new Date());
    const monthPrefix = today.slice(0, 7);
    const items: Transaction[] = Array.from({ length: 12 }, (_, idx) => {
      const n = idx + 1;
      return {
        id: `tx-curr-${n}`,
        type: 'expense',
        amount: 100 * n,
        title: `SpendItem ${n}`,
        category: 'Food',
        wallet: 'UPI',
        note: `Meal ${n}`,
        date: `${monthPrefix}-01`,
        timestamp: new Date(`${monthPrefix}-01T10:00:00`).getTime() + n * 1000,
        icon: 'restaurant',
        color: '#FF8A65',
      };
    });

    items.push({
      id: 'tx-salary-curr',
      type: 'income',
      amount: 50000,
      title: 'Monthly Salary',
      category: 'Salary',
      wallet: 'HDFC Bank',
      note: 'Salary credit',
      date: `${monthPrefix}-01`,
      timestamp: new Date(`${monthPrefix}-01T09:00:00`).getTime(),
      icon: 'wallet',
      color: '#34D399',
    });

    items.push({
      id: 'tx-older-year',
      type: 'expense',
      amount: 9999,
      title: 'OldExpense',
      category: 'Shopping',
      wallet: 'UPI',
      note: 'Last year purchase',
      date: '2024-01-10',
      timestamp: new Date('2024-01-10T10:00:00').getTime(),
      icon: 'bag-handle',
      color: '#A78BFA',
    });

    return items;
  };

  test('displays current-month summary, greeting, and caps recent list at 10', async () => {
    await seedAppState({ transactions: buildMonthTransactions() });
    const screen = await renderWithProviders(<HomeScreen />);

    expect(await screen.findByText('Monthly Expense Limit')).toBeTruthy();
    // Greeting text should be rendered in header
    expect(
      screen.getByText(/Good (Morning|Afternoon|Evening|Night)/),
    ).toBeTruthy();

    // Current month income ₹50,000 and expense ₹7,800 (excludes 2024 OldExpense)
    expect(screen.getByText('₹50,000')).toBeTruthy();
    expect(screen.getAllByText('₹7,800').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('OldExpense')).toBeNull();

    // Latest 10 shown: SpendItem 12..3 visible, SpendItem 2..1 omitted
    expect(screen.getByText('SpendItem 12')).toBeTruthy();
    expect(screen.getByText('SpendItem 3')).toBeTruthy();
    expect(screen.queryByText('SpendItem 2')).toBeNull();
  });

  test('enforces locked-by-default monthly limit Add -> Save -> Edit -> Update flow', async () => {
    await seedAppState({ transactions: buildMonthTransactions() });
    const screen = await renderWithProviders(<HomeScreen />);

    await screen.findByText('Monthly Expense Limit');

    // Locked by default before Add is clicked
    const lockedInput = screen.getByPlaceholderText('No monthly limit set');
    expect(lockedInput.props.editable).toBe(false);

    // Tap Add to unlock & enter limit
    await fireEvent.press(screen.getByText('Add'));
    const editableInput = await screen.findByPlaceholderText('Example 25000');
    expect(editableInput.props.editable).toBe(true);

    await fireEvent.changeText(editableInput, '25000');
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'hisabbook.monthlyLimit',
        '25000',
      );
    });
    expect(await screen.findByText(/Limit: ₹25,000/)).toBeTruthy();
    expect(screen.getByText('Edit')).toBeTruthy();

    // Input must lock again after save
    const relockedInput = screen.getByDisplayValue('25000');
    expect(relockedInput.props.editable).toBe(false);

    // Tap Edit -> Update to 30000
    await fireEvent.press(screen.getByText('Edit'));
    const updatingInput = screen.getByDisplayValue('25000');
    expect(updatingInput.props.editable).toBe(true);

    await fireEvent.changeText(updatingInput, '30000');
    await fireEvent.press(screen.getByText('Update'));

    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'hisabbook.monthlyLimit',
        '30000',
      );
    });
    expect(await screen.findByText(/Limit: ₹30,000/)).toBeTruthy();
    expect(screen.getByDisplayValue('30000').props.editable).toBe(false);
  });

  test('validates TransactionModal and saves a new transaction', async () => {
    await seedAppState({ transactions: buildMonthTransactions() });
    const screen = await renderWithProviders(<HomeScreen />);

    await screen.findByText('Monthly Expense Limit');
    await fireEvent.press(screen.getByLabelText('Add transaction'));

    // Empty save shows validation errors
    const submitButtons = await screen.findAllByText('Add Transaction');
    await fireEvent.press(submitButtons[submitButtons.length - 1]);
    expect(
      await screen.findByText('Please enter an amount.'),
    ).toBeTruthy();

    // Fill valid fields
    await fireEvent.changeText(screen.getByPlaceholderText('0.00'), '450');
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Swiggy, Rahul, Electricity Bill'),
      'Swiggy Dinner',
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText(
        'Write details about this transaction (min 2 characters)...',
      ),
      'Ordered paneer bowl',
    );

    const updatedSubmitButtons = screen.getAllByText('Add Transaction');
    await fireEvent.press(updatedSubmitButtons[updatedSubmitButtons.length - 1]);

    expect(await screen.findByText('Swiggy Dinner')).toBeTruthy();
    expect(screen.getAllByText('₹8,250').length).toBeGreaterThanOrEqual(1);
  });
});
