import { Ionicons } from '@expo/vector-icons';
import { categories } from '../constants/categories';
import { Transaction } from '../types/transaction';
import { getLocalDateKey } from './format';

export type TimePeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type TrendBucket = {
  key: string;
  label: string;
  fullLabel: string;
  income: number;
  expense: number;
  count: number;
};

export type CategorySlice = {
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  total: number;
  count: number;
  percentage: number;
};

export type PeriodAnalytics = {
  period: TimePeriod;
  rangeLabel: string;
  income: number;
  expense: number;
  balance: number;
  count: number;
  avgExpense: number;
  savingsRate: number;
  buckets: TrendBucket[];
  categoryBreakdown: CategorySlice[];
  peakExpenseBucket: TrendBucket | null;
  peakIncomeBucket: TrendBucket | null;
};

export type CurrentMonthSummary = {
  monthKey: string;
  monthName: string;
  year: number;
  income: number;
  expense: number;
  balance: number;
  prevMonthBalance: number;
  balanceDeltaPct: number | null;
  count: number;
  recentTransactions: Transaction[];
  expenseCategories: CategorySlice[];
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatCompactMoney(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '₹0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs < 1000) {
    return `${sign}₹${Math.round(abs)}`;
  }
  if (abs < 100_000) {
    return `${sign}₹${Number((abs / 1000).toFixed(1))}k`;
  }
  if (abs < 10_000_000) {
    return `${sign}₹${Number((abs / 100_000).toFixed(1))}L`;
  }
  return `${sign}₹${Number((abs / 10_000_000).toFixed(1))}Cr`;
}

function getSortTime(item: Transaction): number {
  if (typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)) {
    return item.timestamp;
  }
  const parsed = Date.parse(`${item.date}T00:00:00`);
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildExpenseCategoryBreakdown(
  items: Transaction[],
  totalExpense: number,
): CategorySlice[] {
  const grouped = new Map<
    string,
    {
      total: number;
      count: number;
      icon: keyof typeof Ionicons.glyphMap;
      color: string;
    }
  >();

  for (const item of items) {
    if (item.type !== 'expense') continue;
    const meta = categories.find(cat => cat.name === item.category);
    const existing = grouped.get(item.category);
    if (existing) {
      existing.total += item.amount;
      existing.count += 1;
    } else {
      grouped.set(item.category, {
        total: item.amount,
        count: 1,
        icon: meta?.icon ?? item.icon ?? 'ellipsis-horizontal-circle',
        color: meta?.color ?? item.color ?? '#64748B',
      });
    }
  }

  return Array.from(grouped.entries())
    .filter(([, entry]) => entry.total > 0)
    .map(([name, entry]) => ({
      name,
      icon: entry.icon,
      color: entry.color,
      total: entry.total,
      count: entry.count,
      percentage:
        totalExpense > 0
          ? Math.round((entry.total / totalExpense) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

export function getCurrentMonthSummary(
  transactions: Transaction[],
  now = new Date(),
): CurrentMonthSummary {
  const monthKey = getLocalDateKey(now).slice(0, 7);
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = getLocalDateKey(prevDate).slice(0, 7);

  const monthItems = transactions
    .filter(item => item.date.startsWith(monthKey))
    .sort((a, b) => getSortTime(b) - getSortTime(a));

  let income = 0;
  let expense = 0;
  for (const item of monthItems) {
    if (item.type === 'income') income += item.amount;
    else expense += item.amount;
  }
  const balance = income - expense;

  let prevIncome = 0;
  let prevExpense = 0;
  for (const item of transactions) {
    if (!item.date.startsWith(prevMonthKey)) continue;
    if (item.type === 'income') prevIncome += item.amount;
    else prevExpense += item.amount;
  }
  const prevMonthBalance = prevIncome - prevExpense;
  const balanceDeltaPct =
    prevMonthBalance > 0
      ? Math.round(((balance - prevMonthBalance) / prevMonthBalance) * 100)
      : null;

  return {
    monthKey,
    monthName: FULL_MONTHS[now.getMonth()],
    year: now.getFullYear(),
    income,
    expense,
    balance,
    prevMonthBalance,
    balanceDeltaPct,
    count: monthItems.length,
    recentTransactions: monthItems.slice(0, 10),
    expenseCategories: buildExpenseCategoryBreakdown(monthItems, expense),
  };
}

export function getAvailableYears(
  transactions: Transaction[],
  now = new Date(),
): number[] {
  const years = new Set<number>([now.getFullYear()]);
  for (const item of transactions) {
    const y = Number(item.date.slice(0, 4));
    if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
      years.add(y);
    }
  }
  return Array.from(years).sort((a, b) => a - b);
}

export function getPeriodAnalytics(
  transactions: Transaction[],
  period: TimePeriod,
  now = new Date(),
  selectedYear?: number,
): PeriodAnalytics {
  const buckets: TrendBucket[] = [];
  const periodItems: Transaction[] = [];
  let rangeLabel = '';

  if (period === 'daily') {
    rangeLabel = 'Last 7 days';
    const dayMap = new Map<string, TrendBucket>();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = getLocalDateKey(d);
      const bucket: TrendBucket = {
        key,
        label: SHORT_WEEKDAYS[d.getDay()],
        fullLabel: `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`,
        income: 0,
        expense: 0,
        count: 0,
      };
      buckets.push(bucket);
      dayMap.set(key, bucket);
    }

    for (const item of transactions) {
      const bucket = dayMap.get(item.date);
      if (!bucket) continue;
      periodItems.push(item);
      bucket.count += 1;
      if (item.type === 'income') bucket.income += item.amount;
      else bucket.expense += item.amount;
    }
  } else if (period === 'weekly') {
    rangeLabel = 'Last 6 weeks';
    const weekRanges: { startKey: string; endKey: string; bucket: TrendBucket }[] = [];
    for (let w = 5; w >= 0; w -= 1) {
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - w * 7,
      );
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - w * 7 - 6,
      );
      const startKey = getLocalDateKey(start);
      const endKey = getLocalDateKey(end);
      const bucket: TrendBucket = {
        key: `${startKey}_${endKey}`,
        label: `W${6 - w}`,
        fullLabel: `${start.getDate()} ${SHORT_MONTHS[start.getMonth()]} – ${end.getDate()} ${SHORT_MONTHS[end.getMonth()]}`,
        income: 0,
        expense: 0,
        count: 0,
      };
      buckets.push(bucket);
      weekRanges.push({ startKey, endKey, bucket });
    }

    for (const item of transactions) {
      for (const range of weekRanges) {
        if (item.date >= range.startKey && item.date <= range.endKey) {
          periodItems.push(item);
          range.bucket.count += 1;
          if (item.type === 'income') range.bucket.income += item.amount;
          else range.bucket.expense += item.amount;
          break;
        }
      }
    }
  } else if (period === 'monthly') {
    rangeLabel = 'Last 6 months';
    const monthMap = new Map<string, TrendBucket>();
    for (let m = 5; m >= 0; m -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const key = getLocalDateKey(d).slice(0, 7);
      const bucket: TrendBucket = {
        key,
        label: SHORT_MONTHS[d.getMonth()],
        fullLabel: `${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`,
        income: 0,
        expense: 0,
        count: 0,
      };
      buckets.push(bucket);
      monthMap.set(key, bucket);
    }

    for (const item of transactions) {
      const bucket = monthMap.get(item.date.slice(0, 7));
      if (!bucket) continue;
      periodItems.push(item);
      bucket.count += 1;
      if (item.type === 'income') bucket.income += item.amount;
      else bucket.expense += item.amount;
    }
  } else {
    const year = selectedYear ?? now.getFullYear();
    rangeLabel = `Year ${year} (Jan–Dec)`;
    const monthMap = new Map<string, TrendBucket>();
    for (let m = 0; m < 12; m += 1) {
      const monthStr = String(m + 1).padStart(2, '0');
      const key = `${year}-${monthStr}`;
      const bucket: TrendBucket = {
        key,
        label: SHORT_MONTHS[m],
        fullLabel: `${FULL_MONTHS[m]} ${year}`,
        income: 0,
        expense: 0,
        count: 0,
      };
      buckets.push(bucket);
      monthMap.set(key, bucket);
    }

    for (const item of transactions) {
      const bucket = monthMap.get(item.date.slice(0, 7));
      if (!bucket) continue;
      periodItems.push(item);
      bucket.count += 1;
      if (item.type === 'income') bucket.income += item.amount;
      else bucket.expense += item.amount;
    }
  }

  let income = 0;
  let expense = 0;
  for (const bucket of buckets) {
    income += bucket.income;
    expense += bucket.expense;
  }

  const balance = income - expense;
  const avgExpense = buckets.length > 0 ? Math.round(expense / buckets.length) : 0;
  const savingsRate = income > 0 ? Math.round((balance / income) * 100) : 0;

  let peakExpenseBucket: TrendBucket | null = null;
  let peakIncomeBucket: TrendBucket | null = null;
  for (const bucket of buckets) {
    if (
      bucket.expense > 0 &&
      (!peakExpenseBucket || bucket.expense > peakExpenseBucket.expense)
    ) {
      peakExpenseBucket = bucket;
    }
    if (
      bucket.income > 0 &&
      (!peakIncomeBucket || bucket.income > peakIncomeBucket.income)
    ) {
      peakIncomeBucket = bucket;
    }
  }

  return {
    period,
    rangeLabel,
    income,
    expense,
    balance,
    count: periodItems.length,
    avgExpense,
    savingsRate,
    buckets,
    categoryBreakdown: buildExpenseCategoryBreakdown(periodItems, expense),
    peakExpenseBucket,
    peakIncomeBucket,
  };
}
