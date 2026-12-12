import {
  formatCompactMoney,
  getAvailableYears,
  getCurrentMonthSummary,
  getPeriodAnalytics,
} from '../../src/utils/analytics';
import { formatMoney } from '../../src/utils/format';
import { Transaction } from '../../src/types/transaction';

describe('formatMoney & analytics', () => {
  const now = new Date('2026-12-12T12:00:00+05:30');

  const sampleTransactions: Transaction[] = [
    ...Array.from({ length: 12 }, (_, idx) => {
      const n = idx + 1;
      const day = String(n).padStart(2, '0');
      return {
        id: `dec-exp-${n}`,
        type: 'expense' as const,
        amount: 100 * n,
        title: `Merchant ${n}`,
        category: n % 2 === 0 ? 'Food' : 'Transport',
        wallet: 'UPI',
        note: `Dec expense ${n}`,
        date: `2026-12-${day}`,
        timestamp: new Date(`2026-12-${day}T10:00:00+05:30`).getTime(),
        icon: (n % 2 === 0 ? 'restaurant' : 'car') as Transaction['icon'],
        color: n % 2 === 0 ? '#FF8A65' : '#60A5FA',
      };
    }),
    {
      id: 'dec-inc-1',
      type: 'income',
      amount: 50000,
      title: 'Salary',
      category: 'Salary',
      wallet: 'HDFC Bank',
      note: 'December Salary',
      date: '2026-12-01',
      timestamp: new Date('2026-12-01T09:00:00+05:30').getTime(),
      icon: 'wallet',
      color: '#34D399',
    },
    {
      id: 'nov-inc-1',
      type: 'income',
      amount: 40000,
      title: 'Salary',
      category: 'Salary',
      wallet: 'HDFC Bank',
      note: 'November Salary',
      date: '2026-11-05',
      timestamp: new Date('2026-11-05T09:00:00+05:30').getTime(),
      icon: 'wallet',
      color: '#34D399',
    },
    {
      id: 'nov-exp-1',
      type: 'expense',
      amount: 10000,
      title: 'Rent',
      category: 'Bills',
      wallet: 'HDFC Bank',
      note: 'November Rent',
      date: '2026-11-10',
      timestamp: new Date('2026-11-10T11:00:00+05:30').getTime(),
      icon: 'receipt',
      color: '#F87171',
    },
    {
      id: 'oct-exp-1',
      type: 'expense',
      amount: 2000,
      title: 'Amazon',
      category: 'Shopping',
      wallet: 'Axis Bank',
      note: 'October shopping',
      date: '2026-10-15',
      timestamp: new Date('2026-10-15T14:00:00+05:30').getTime(),
      icon: 'bag-handle',
      color: '#A78BFA',
    },
    {
      id: 'prev-year-exp',
      type: 'expense',
      amount: 5000,
      title: 'Flight',
      category: 'Transport',
      wallet: 'ICICI Bank',
      note: '2025 trip',
      date: '2025-08-20',
      timestamp: new Date('2025-08-20T14:00:00+05:30').getTime(),
      icon: 'car',
      color: '#60A5FA',
    },
  ];

  test('formats Indian currency values and compact amounts properly', () => {
    expect(formatMoney(0)).toBe('₹0');
    expect(formatMoney(500)).toBe('₹500');
    expect(formatMoney(1234)).toBe('₹1,234');
    expect(formatMoney(123456)).toBe('₹1,23,456');
    expect(formatMoney(1234567)).toBe('₹12,34,567');
    expect(formatMoney(-50000)).toBe('-₹50,000');
    expect(formatMoney(1250.5)).toBe('₹1,250.5');
    expect(formatMoney(Number.NaN)).toBe('₹0');

    expect(formatCompactMoney(0)).toBe('₹0');
    expect(formatCompactMoney(12500)).toBe('₹12.5k');
    expect(formatCompactMoney(150000)).toBe('₹1.5L');
    expect(formatCompactMoney(12000000)).toBe('₹1.2Cr');
    expect(formatCompactMoney(-2500)).toBe('-₹2.5k');
  });

  test('computes current month summary with latest 10 transactions cap', () => {
    const summary = getCurrentMonthSummary(sampleTransactions, now);
    expect(summary.monthKey).toBe('2026-12');
    expect(summary.monthName).toBe('December');
    expect(summary.year).toBe(2026);
    expect(summary.income).toBe(50000);
    expect(summary.expense).toBe(7800);
    expect(summary.balance).toBe(42200);
    expect(summary.balanceDeltaPct).toBe(41);
    expect(summary.count).toBe(13);
    expect(summary.recentTransactions).toHaveLength(10);
    expect(summary.recentTransactions[0].id).toBe('dec-exp-12');
  });

  test('computes daily, weekly, monthly, and 12-month yearly analytics', () => {
    const daily = getPeriodAnalytics(sampleTransactions, 'daily', now);
    expect(daily.buckets).toHaveLength(7);
    expect(daily.expense).toBe(6300);

    const weekly = getPeriodAnalytics(sampleTransactions, 'weekly', now);
    expect(weekly.buckets).toHaveLength(6);
    expect(weekly.income).toBe(90000);
    expect(weekly.expense).toBe(17800);

    const monthly = getPeriodAnalytics(sampleTransactions, 'monthly', now);
    expect(monthly.buckets).toHaveLength(6);
    expect(monthly.expense).toBe(19800);
    expect(monthly.peakExpenseBucket?.key).toBe('2026-11');

    expect(getAvailableYears(sampleTransactions, now)).toEqual([2025, 2026]);

    const yearly2026 = getPeriodAnalytics(
      sampleTransactions,
      'yearly',
      now,
      2026,
    );
    expect(yearly2026.buckets).toHaveLength(12);
    expect(yearly2026.buckets[0].label).toBe('Jan');
    expect(yearly2026.buckets[11].label).toBe('Dec');
    expect(yearly2026.income).toBe(90000);
    expect(yearly2026.expense).toBe(19800);

    const yearly2025 = getPeriodAnalytics(
      sampleTransactions,
      'yearly',
      now,
      2025,
    );
    expect(yearly2025.buckets).toHaveLength(12);
    expect(yearly2025.buckets[7].label).toBe('Aug');
    expect(yearly2025.buckets[7].expense).toBe(5000);
  });
});
