import AsyncStorage from '@react-native-async-storage/async-storage';
import { Transaction } from '../../types/transaction';

const STORAGE_KEY = 'hisabbook.transactions';

export const initialTransactions: Transaction[] = [];

export const loadTransactions = async (): Promise<Transaction[]> => {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : initialTransactions;
  } catch {
    return initialTransactions;
  }
};

export const saveTransactions = (transactions: Transaction[]) =>
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
