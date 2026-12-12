import { Ionicons } from '@expo/vector-icons';

export type TransactionType = 'income' | 'expense';

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: number;
  title?: string;
  category: string;
  wallet: string;
  note: string;
  date: string;
  timestamp?: number;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  source?: 'manual' | 'sms';
  userEdited?: boolean;
  attachments?: string[];
};
