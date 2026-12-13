import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { showSuccessToast } from '../utils/toast';
import {
  loadTransactions,
  saveTransactions,
} from '../database/repositories/transactionRepository';
import {
  hasSmsPermission,
  scanSmsForTransactions,
} from '../services/smsTransactionService';
import { deletePersistedAttachments } from '../services/attachmentService';
import { shouldIgnoreSmsBody } from '../utils/smsParser';
import { Transaction } from '../types/transaction';

const DELETED_SMS_IDS_KEY = 'hisabbook.deletedSmsIds';
const SMS_LAST_SYNC_KEY = 'hisabbook.smsLastSyncedAt';
const SMS_FULL_HISTORY_KEY = 'hisabbook.smsFullHistoryV2';
const SMS_INCREMENTAL_OVERLAP_MS = 3 * 86_400_000;

export type SmsSyncResult = {
  importedCount: number;
  totalDetected: number;
};

type TransactionContextValue = {
  transactions: Transaction[];
  totals: { income: number; expense: number; balance: number };
  loaded: boolean;
  smsSyncing: boolean;
  upsert: (transaction: Transaction) => void;
  upsertMany: (items: Transaction[]) => void;
  remove: (transaction: Transaction) => void;
  restoreTransactions: (items: Transaction[], mode: 'merge' | 'replace') => void;
  syncSms: (options?: { requestPermission?: boolean }) => Promise<SmsSyncResult>;
};

const TransactionContext = createContext<TransactionContextValue | null>(null);

function getTransactionSortTime(item: Transaction): number {
  if (typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)) {
    return item.timestamp;
  }
  const parsed = Date.parse(`${item.date}T00:00:00`);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortTransactions(items: Transaction[]): Transaction[] {
  return [...items].sort(
    (a, b) => getTransactionSortTime(b) - getTransactionSortTime(a),
  );
}

export function TransactionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [smsSyncing, setSmsSyncing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);

  const transactionsRef = useRef<Transaction[]>([]);
  const deletedSmsIdsRef = useRef<Set<string>>(new Set());
  const syncInFlightRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);
  const dirtyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const updateTransactionsState = useCallback(
    (updater: (current: Transaction[]) => Transaction[]) => {
      setTransactions(current => {
        const next = sortTransactions(updater(current));
        transactionsRef.current = next;
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      loadTransactions(),
      AsyncStorage.getItem(DELETED_SMS_IDS_KEY).catch(() => null),
    ]).then(([savedItems, savedDeletedIds]) => {
      if (!active) return;

      if (savedDeletedIds) {
        try {
          const parsedIds = JSON.parse(savedDeletedIds) as string[];
          if (Array.isArray(parsedIds)) {
            deletedSmsIdsRef.current = new Set(parsedIds);
          }
        } catch {
          deletedSmsIdsRef.current = new Set();
        }
      }

      const cleanedItems = savedItems.filter(
        item =>
          !(
            item.source === 'sms' &&
            !item.userEdited &&
            shouldIgnoreSmsBody(item.note)
          ),
      );
      if (cleanedItems.length !== savedItems.length) {
        dirtyRef.current = true;
      }

      updateTransactionsState(current => {
        const mergedMap = new Map<string, Transaction>();
        cleanedItems.forEach(item => mergedMap.set(item.id, item));
        current.forEach(item => mergedMap.set(item.id, item));
        return Array.from(mergedMap.values());
      });
      setLoaded(true);
    });

    return () => {
      active = false;
    };
  }, [updateTransactionsState]);

  useEffect(() => {
    if (!loaded || !dirtyRef.current) return;
    const timer = setTimeout(() => {
      dirtyRef.current = false;
      void saveTransactions(transactions);
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, [transactions, loaded]);

  const totals = useMemo(() => {
    const income = transactions
      .filter(item => item.type === 'income')
      .reduce((sum, item) => sum + item.amount, 0);
    const expense = transactions
      .filter(item => item.type === 'expense')
      .reduce((sum, item) => sum + item.amount, 0);
    return { income, expense, balance: income - expense };
  }, [transactions]);

  const upsertMany = useCallback(
    (items: Transaction[]) => {
      if (items.length === 0) return;
      dirtyRef.current = true;
      updateTransactionsState(current => {
        const map = new Map<string, Transaction>();
        current.forEach(item => map.set(item.id, item));
        items.forEach(item => {
          const existing = map.get(item.id);
          map.set(item.id, {
            ...item,
            timestamp: item.timestamp ?? existing?.timestamp ?? Date.now(),
          });
        });
        return Array.from(map.values());
      });
    },
    [updateTransactionsState],
  );

  const upsert = useCallback(
    (transaction: Transaction) => {
      upsertMany([transaction]);
    },
    [upsertMany],
  );

  const remove = useCallback((transaction: Transaction) => {
    setPendingDelete(transaction);
  }, []);

  const confirmDelete = useCallback(() => {
    if (!pendingDelete) return;
    const transaction = pendingDelete;
    setPendingDelete(null);

    if (transaction.source === 'sms') {
      deletedSmsIdsRef.current.add(transaction.id);
      void AsyncStorage.setItem(
        DELETED_SMS_IDS_KEY,
        JSON.stringify(Array.from(deletedSmsIdsRef.current)),
      );
    }
    if (transaction.attachments?.length) {
      void deletePersistedAttachments(transaction.attachments);
    }
    dirtyRef.current = true;
    updateTransactionsState(current =>
      current.filter(item => item.id !== transaction.id),
    );
    showSuccessToast('Transaction deleted');
  }, [pendingDelete, updateTransactionsState]);

  const restoreTransactions = useCallback(
    (items: Transaction[], mode: 'merge' | 'replace') => {
      dirtyRef.current = true;
      if (mode === 'replace') {
        deletedSmsIdsRef.current = new Set();
        void AsyncStorage.multiRemove([
          DELETED_SMS_IDS_KEY,
          SMS_LAST_SYNC_KEY,
          SMS_FULL_HISTORY_KEY,
        ]);
        updateTransactionsState(() => items);
        return;
      }

      updateTransactionsState(current => {
        const merged = new Map<string, Transaction>();
        current.forEach(item => merged.set(item.id, item));
        items.forEach(item => merged.set(item.id, item));
        return Array.from(merged.values());
      });
    },
    [updateTransactionsState],
  );

  const syncSms = useCallback(
    async (
      options: { requestPermission?: boolean } = {},
    ): Promise<SmsSyncResult> => {
      if (syncInFlightRef.current) {
        return { importedCount: 0, totalDetected: 0 };
      }

      syncInFlightRef.current = true;
      setSmsSyncing(true);

      try {
        const [fullHistoryDone, lastSyncedAtRaw] = await Promise.all([
          AsyncStorage.getItem(SMS_FULL_HISTORY_KEY).catch(() => null),
          AsyncStorage.getItem(SMS_LAST_SYNC_KEY).catch(() => null),
        ]);
        const parsedLastSync = Number(lastSyncedAtRaw);
        const minDate =
          fullHistoryDone === 'true' &&
          Number.isFinite(parsedLastSync) &&
          parsedLastSync > 0
            ? Math.max(0, parsedLastSync - SMS_INCREMENTAL_OVERLAP_MS)
            : undefined;

        const suggestions = await scanSmsForTransactions({
          requestPermission: options.requestPermission ?? false,
          minDate,
        });

        const ignoredExistingIds = new Set(
          transactionsRef.current
            .filter(
              item =>
                item.source === 'sms' &&
                !item.userEdited &&
                shouldIgnoreSmsBody(item.note),
            )
            .map(item => item.id),
        );
        if (ignoredExistingIds.size > 0) {
          dirtyRef.current = true;
          updateTransactionsState(current =>
            current.filter(item => !ignoredExistingIds.has(item.id)),
          );
        }

        const existingById = new Map(
          transactionsRef.current.map(item => [item.id, item]),
        );
        const toUpsert: Transaction[] = [];
        let importedCount = 0;

        for (const item of suggestions) {
          const id = `sms-${item.smsId}`;
          if (deletedSmsIdsRef.current.has(id)) {
            continue;
          }

          const existing = existingById.get(id);
          const nextTransaction: Transaction = {
            id,
            type: item.type,
            amount: item.amount,
            title: item.title,
            category: item.category,
            wallet: item.wallet,
            note: item.note,
            date: item.date,
            timestamp: item.timestamp,
            icon: item.icon,
            color: item.color,
            source: 'sms',
          };

          if (!existing) {
            existingById.set(id, nextTransaction);
            toUpsert.push(nextTransaction);
            importedCount += 1;
          } else if (
            existing.source === 'sms' &&
            !existing.userEdited &&
            !existing.title
          ) {
            existingById.set(id, nextTransaction);
            toUpsert.push(nextTransaction);
          }
        }

        if (toUpsert.length > 0) {
          upsertMany(toUpsert);
        }

        const syncedAt = Date.now();
        lastAutoSyncAtRef.current = syncedAt;
        await AsyncStorage.multiSet([
          [SMS_LAST_SYNC_KEY, String(syncedAt)],
          [SMS_FULL_HISTORY_KEY, 'true'],
        ]).catch(() => {});
        return {
          importedCount,
          totalDetected: suggestions.length,
        };
      } finally {
        syncInFlightRef.current = false;
        if (mountedRef.current) {
          setSmsSyncing(false);
        }
      }
    },
    [updateTransactionsState, upsertMany],
  );

  useEffect(() => {
    if (!loaded) return;
    let active = true;

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') return;
      const now = Date.now();
      if (now - lastAutoSyncAtRef.current < 30_000) return;

      void Promise.all([
        hasSmsPermission(),
        AsyncStorage.getItem('hisabbook.smsEnabled'),
      ]).then(([granted, smsEnabledPref]) => {
        if (!active || !granted || smsEnabledPref === 'false') return;
        lastAutoSyncAtRef.current = Date.now();
        return syncSms({ requestPermission: false }).catch(() => {
          lastAutoSyncAtRef.current = 0;
        });
      });
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [loaded, syncSms]);

  const contextValue = useMemo<TransactionContextValue>(
    () => ({
      transactions,
      totals,
      loaded,
      smsSyncing,
      upsert,
      upsertMany,
      remove,
      restoreTransactions,
      syncSms,
    }),
    [
      transactions,
      totals,
      loaded,
      smsSyncing,
      upsert,
      upsertMany,
      remove,
      restoreTransactions,
      syncSms,
    ],
  );

  return (
    <TransactionContext.Provider value={contextValue}>
      {children}
      {pendingDelete !== null && (
        <ConfirmDialog
          visible
          title="Delete transaction?"
          message="This record will be removed from your offline ledger."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          destructive
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </TransactionContext.Provider>
  );
}

export const useTransactions = () => {
  const context = useContext(TransactionContext);
  if (!context) {
    throw new Error(
      'useTransactions must be used inside TransactionProvider',
    );
  }
  return context;
};
