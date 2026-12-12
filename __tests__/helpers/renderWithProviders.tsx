import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../../src/providers/AppPreferencesProvider';
import { TransactionProvider } from '../../src/providers/TransactionProvider';
import { Transaction } from '../../src/types/transaction';

export async function seedAppState(options: {
  transactions?: Transaction[];
  prefs?: Record<string, string>;
} = {}) {
  if (options.transactions) {
    await AsyncStorage.setItem(
      'hisabbook.transactions',
      JSON.stringify(options.transactions),
    );
  }
  if (options.prefs) {
    for (const [k, v] of Object.entries(options.prefs)) {
      await AsyncStorage.setItem(k, v);
    }
  }
}

export async function renderWithProviders(ui: React.ReactElement) {
  return await render(
    <SafeAreaProvider>
      <AppPreferencesProvider>
        <TransactionProvider>{ui}</TransactionProvider>
      </AppPreferencesProvider>
    </SafeAreaProvider>,
  );
}
