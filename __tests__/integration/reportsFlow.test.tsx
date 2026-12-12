import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import ReportsScreen from '../../src/features/reports/ReportsScreen';
import { Transaction } from '../../src/types/transaction';
import { renderWithProviders, seedAppState } from '../helpers/renderWithProviders';

describe('ReportsScreen period & graph switching E2E flow', () => {
  const currentYear = new Date().getFullYear();
  const prevYear = currentYear - 1;

  const seededTransactions: Transaction[] = [
    {
      id: 'rep-curr-1',
      type: 'income',
      amount: 60000,
      title: 'Salary',
      category: 'Salary',
      wallet: 'HDFC Bank',
      note: 'Salary',
      date: `${currentYear}-12-01`,
      timestamp: new Date(`${currentYear}-12-01T09:00:00`).getTime(),
      icon: 'wallet',
      color: '#34D399',
    },
    {
      id: 'rep-curr-2',
      type: 'expense',
      amount: 4200,
      title: 'Groceries',
      category: 'Groceries',
      wallet: 'UPI',
      note: 'Supermarket',
      date: `${currentYear}-12-10`,
      timestamp: new Date(`${currentYear}-12-10T12:00:00`).getTime(),
      icon: 'cart',
      color: '#34D399',
    },
    {
      id: 'rep-prev-1',
      type: 'expense',
      amount: 5500,
      title: 'Flight Ticket',
      category: 'Transport',
      wallet: 'ICICI Bank',
      note: 'Trip last year',
      date: `${prevYear}-08-15`,
      timestamp: new Date(`${prevYear}-08-15T14:00:00`).getTime(),
      icon: 'car',
      color: '#60A5FA',
    },
  ];

  test('renders 12-month Yearly view with year stepper and all 4 chart modes', async () => {
    await seedAppState({ transactions: seededTransactions });
    const screen = await renderWithProviders(<ReportsScreen />);

    expect(await screen.findByText('Statistics')).toBeTruthy();

    // Switch to Yearly and verify 12 months & year stepper
    await fireEvent.press(screen.getByText('Yearly'));
    expect(await screen.findByText(`${currentYear} · Jan – Dec`)).toBeTruthy();
    expect(screen.getByText('Jan')).toBeTruthy();
    expect(screen.getByText('Dec')).toBeTruthy();

    // Step back to previous year
    await fireEvent.press(screen.getByLabelText('Previous year'));
    expect(await screen.findByText(`${prevYear} · Jan – Dec`)).toBeTruthy();

    // Switch across Bar, Donut, Horizontal Bars, and Daily
    await fireEvent.press(screen.getByText('Bar'));
    expect(await screen.findByText('Income vs Expense Bars')).toBeTruthy();

    await fireEvent.press(screen.getByText('Donut'));
    expect(await screen.findByText('Transport')).toBeTruthy();

    await fireEvent.press(screen.getByText('Bars'));
    expect(await screen.findByText('Categories')).toBeTruthy();

    await fireEvent.press(screen.getByText('Daily'));
    await fireEvent.press(screen.getByText('Line'));
    expect(await screen.findByText('Income vs Expense Trend')).toBeTruthy();
  });
});
