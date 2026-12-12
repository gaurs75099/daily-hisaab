import { Ionicons } from '@expo/vector-icons';

export type CategoryItem = {
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  kind: 'expense' | 'income';
};

export const categories: CategoryItem[] = [
  { name: 'Food', icon: 'restaurant', color: '#FF8A65', kind: 'expense' },
  { name: 'Groceries', icon: 'cart', color: '#FBBF24', kind: 'expense' },
  { name: 'Shopping', icon: 'bag-handle', color: '#A78BFA', kind: 'expense' },
  { name: 'Transport', icon: 'car', color: '#60A5FA', kind: 'expense' },
  { name: 'Bills', icon: 'receipt', color: '#F87171', kind: 'expense' },
  { name: 'Health', icon: 'medkit', color: '#EC4899', kind: 'expense' },
  { name: 'Transfer', icon: 'swap-horizontal', color: '#14B8A6', kind: 'expense' },
  { name: 'Cash', icon: 'cash', color: '#F59E0B', kind: 'expense' },
  { name: 'Other', icon: 'ellipsis-horizontal-circle', color: '#64748B', kind: 'expense' },
  { name: 'Salary', icon: 'wallet', color: '#34D399', kind: 'income' },
  { name: 'Received', icon: 'arrow-down-circle', color: '#06B6D4', kind: 'income' },
  { name: 'Refund', icon: 'return-down-back', color: '#22C55E', kind: 'income' },
  { name: 'Cashback', icon: 'gift', color: '#10B981', kind: 'income' },
];
