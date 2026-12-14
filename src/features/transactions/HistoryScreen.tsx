import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  ListRenderItem,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TransactionRow from '../../components/common/TransactionRow';
import TransactionModal from '../../components/forms/TransactionModal';
import TransactionDetailModal from '../../components/common/TransactionDetailModal';
import SafeAreaScreen from '../../components/SafeAreaScreen';
import {
  FocusedThemeProps,
  withFocusedTheme,
} from '../../components/common/FocusedTabGate';
import { categories } from '../../constants/categories';
import { useTransactions } from '../../providers/TransactionProvider';
import { usePermissionPreferences } from '../../providers/AppPreferencesProvider';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { scaleFont } from '../../theme/colors';
import { formatMoney, getLocalDateKey } from '../../utils/format';
import { translate, translateCategory } from '../../utils/translations';
import { showInfoToast, showSuccessToast } from '../../utils/toast';
import { Transaction } from '../../types/transaction';

const PAGE_SIZE = 10;
const HEADER_HEIGHT = 38;
const ROW_TOTAL_HEIGHT = 88;

export type SortField = 'date' | 'month' | 'day' | 'time' | 'amount';
export type SortOrder = 'desc' | 'asc';

export type TransactionFilterState = {
  type: 'all' | 'income' | 'expense';
  category: string | null;
  wallet: string | null;
  source: 'all' | 'manual' | 'sms';
  dateRange: 'all' | 'today' | 'last7' | 'thisMonth' | 'lastMonth';
  year: number | null;
  month: number | null;
  sortBy: SortField;
  sortOrder: SortOrder;
};

const DEFAULT_FILTER: TransactionFilterState = {
  type: 'all',
  category: null,
  wallet: null,
  source: 'all',
  dateRange: 'all',
  year: null,
  month: null,
  sortBy: 'date',
  sortOrder: 'desc',
};

const SORT_LABELS: Record<SortField, string> = {
  date: 'Date',
  month: 'Month',
  day: 'Day',
  time: 'Time',
  amount: 'Amount',
};

function getTimeOfDayMs(timestamp: number): number {
  const d = new Date(timestamp);
  return (
    d.getHours() * 3_600_000 +
    d.getMinutes() * 60_000 +
    d.getSeconds() * 1_000 +
    d.getMilliseconds()
  );
}

function formatMonthHeaderLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const monthIdx = Number(m) - 1;
  if (!y || !SHORT_MONTHS[monthIdx]) return monthKey;
  return `${SHORT_MONTHS[monthIdx]} ${y}`;
}

type HistoryRowItem =
  | { kind: 'header'; id: string; label: string; netTotal: number }
  | { kind: 'item'; id: string; transaction: Transaction };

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

function formatDateHeaderLabel(
  dateKey: string,
  todayKey: string,
  yesterdayKey: string,
  todayLabel: string,
  yesterdayLabel: string,
): string {
  if (dateKey === todayKey) return todayLabel;
  if (dateKey === yesterdayKey) return yesterdayLabel;
  const [y, m, d] = dateKey.split('-');
  const monthIdx = Number(m) - 1;
  const dayNum = Number(d);
  if (!y || Number.isNaN(monthIdx) || Number.isNaN(dayNum) || !SHORT_MONTHS[monthIdx]) {
    return dateKey;
  }
  return `${dayNum} ${SHORT_MONTHS[monthIdx]}, ${y}`;
}

const DateHeaderRow = React.memo(function DateHeaderRow({
  label,
  netTotal,
  mutedColor,
  incomeColor,
  expenseColor,
  fontSize,
}: {
  label: string;
  netTotal: number;
  mutedColor: string;
  incomeColor: string;
  expenseColor: string;
  fontSize: number;
}) {
  const isPositive = netTotal >= 0;
  return (
    <View style={styles.dateHeader}>
      <Text
        style={[
          styles.dateHeaderLabel,
          { color: mutedColor, fontSize },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.dateHeaderTotal,
          {
            fontSize,
            color: isPositive ? incomeColor : expenseColor,
          },
        ]}
      >
        {isPositive ? '+' : '-'}
        {formatMoney(Math.abs(netTotal))}
      </Text>
    </View>
  );
});

const HistoryScreenInner = React.memo(function HistoryScreenInner({
  themeColors,
  language,
  fontScale,
}: FocusedThemeProps) {
  const insets = useSafeAreaInsets();
  const { contentPadding, isTablet, modalMaxWidth } = useResponsiveLayout();
  const { transactions, smsSyncing, upsert, remove, syncSms } = useTransactions();
  const { canViewTransactions, canEditTransactions, canDeleteTransactions } =
    usePermissionPreferences();

  const [filters, setFilters] = useState<TransactionFilterState>(DEFAULT_FILTER);
  const [draftFilters, setDraftFilters] =
    useState<TransactionFilterState>(DEFAULT_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [viewing, setViewing] = useState<Transaction | null>(null);
  const [visible, setVisible] = useState(false);

  const visibleCountRef = useRef(visibleCount);
  visibleCountRef.current = visibleCount;
  const loadMoreLockRef = useRef(false);
  const loadMoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (loadMoreTimerRef.current) {
        clearTimeout(loadMoreTimerRef.current);
        loadMoreTimerRef.current = null;
      }
      loadMoreLockRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!filterOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setFilterOpen(false);
      return true;
    });
    return () => {
      sub.remove();
    };
  }, [filterOpen]);

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setVisibleCount(PAGE_SIZE);
  }, []);

  const openFilterSheet = useCallback(() => {
    setDraftFilters(filters);
    setFilterOpen(true);
  }, [filters]);

  const applyFilters = useCallback((next: TransactionFilterState) => {
    setFilters(next);
    setVisibleCount(PAGE_SIZE);
    setFilterOpen(false);
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilters(DEFAULT_FILTER);
    setDraftFilters(DEFAULT_FILTER);
    setVisibleCount(PAGE_SIZE);
  }, []);

  const availableWallets = useMemo(() => {
    const set = new Set<string>(['UPI', 'Cash', 'Bank', 'Debit Card']);
    transactions.forEach(item => {
      if (item.wallet) set.add(item.wallet);
    });
    return Array.from(set).slice(0, 12);
  }, [transactions]);

  const availableYears = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    transactions.forEach(item => {
      const y = Number(item.date.slice(0, 4));
      if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
        set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [transactions]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.type !== 'all') count += 1;
    if (filters.category) count += 1;
    if (filters.wallet) count += 1;
    if (filters.source !== 'all') count += 1;
    if (filters.dateRange !== 'all') count += 1;
    if (filters.year !== null) count += 1;
    if (filters.month !== null) count += 1;
    if (filters.sortBy !== 'date' || filters.sortOrder !== 'desc') count += 1;
    return count;
  }, [filters]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const last7Key = getLocalDateKey(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6),
    );
    const thisMonthKey = todayKey.slice(0, 7);
    const lastMonthKey = getLocalDateKey(
      new Date(now.getFullYear(), now.getMonth() - 1, 1),
    ).slice(0, 7);

    const list = transactions.filter(item => {
      if (filters.type !== 'all' && item.type !== filters.type) return false;
      if (filters.category && item.category !== filters.category) return false;
      if (filters.wallet && item.wallet !== filters.wallet) return false;
      if (filters.source !== 'all' && (item.source || 'manual') !== filters.source) {
        return false;
      }
      if (filters.dateRange === 'today' && item.date !== todayKey) return false;
      if (filters.dateRange === 'last7' && item.date < last7Key) return false;
      if (filters.dateRange === 'thisMonth' && !item.date.startsWith(thisMonthKey)) {
        return false;
      }
      if (filters.dateRange === 'lastMonth' && !item.date.startsWith(lastMonthKey)) {
        return false;
      }
      if (filters.year !== null && Number(item.date.slice(0, 4)) !== filters.year) {
        return false;
      }
      if (filters.month !== null && Number(item.date.slice(5, 7)) !== filters.month) {
        return false;
      }
      if (!query) return true;
      return `${item.title || ''} ${item.category} ${item.note} ${item.wallet}`
        .toLowerCase()
        .includes(query);
    });

    const dir = filters.sortOrder === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const tsA = a.timestamp ?? 0;
      const tsB = b.timestamp ?? 0;
      let cmp = 0;
      if (filters.sortBy === 'date') {
        cmp = a.date.localeCompare(b.date) || tsA - tsB;
      } else if (filters.sortBy === 'month') {
        cmp = a.date.slice(0, 7).localeCompare(b.date.slice(0, 7)) || tsA - tsB;
      } else if (filters.sortBy === 'day') {
        cmp = Number(a.date.slice(8, 10)) - Number(b.date.slice(8, 10)) || tsA - tsB;
      } else if (filters.sortBy === 'time') {
        cmp = getTimeOfDayMs(tsA) - getTimeOfDayMs(tsB) || tsA - tsB;
      } else if (filters.sortBy === 'amount') {
        cmp = a.amount - b.amount || tsA - tsB;
      }
      return cmp * dir;
    });
  }, [transactions, filters, search]);

  const visibleTransactions = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );

  const groupedRows = useMemo<HistoryRowItem[]>(() => {
    if (visibleTransactions.length === 0) return [];
    if (filters.sortBy !== 'date' && filters.sortBy !== 'month') {
      return visibleTransactions.map(tx => ({
        kind: 'item',
        id: tx.id,
        transaction: tx,
      }));
    }

    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const yesterdayKey = getLocalDateKey(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
    );
    const todayLabel = translate('today', language);
    const yesterdayLabel = translate('yesterday', language);
    const byMonth = filters.sortBy === 'month';

    const groups = new Map<string, Transaction[]>();
    for (const item of visibleTransactions) {
      const groupKey = byMonth ? item.date.slice(0, 7) : item.date;
      const list = groups.get(groupKey);
      if (list) list.push(item);
      else groups.set(groupKey, [item]);
    }

    const rows: HistoryRowItem[] = [];
    groups.forEach((items, groupKey) => {
      const netTotal = items.reduce(
        (sum, tx) => sum + (tx.type === 'income' ? tx.amount : -tx.amount),
        0,
      );
      rows.push({
        kind: 'header',
        id: `header-${groupKey}`,
        label: byMonth
          ? formatMonthHeaderLabel(groupKey)
          : formatDateHeaderLabel(
              groupKey,
              todayKey,
              yesterdayKey,
              todayLabel,
              yesterdayLabel,
            ),
        netTotal,
      });
      for (const tx of items) {
        rows.push({
          kind: 'item',
          id: tx.id,
          transaction: tx,
        });
      }
    });

    return rows;
  }, [visibleTransactions, filters.sortBy, language]);

  const rowLayouts = useMemo(() => {
    let offset = 0;
    return groupedRows.map(row => {
      const length = row.kind === 'header' ? HEADER_HEIGHT : ROW_TOTAL_HEIGHT;
      const entry = { length, offset };
      offset += length;
      return entry;
    });
  }, [groupedRows]);

  const rowLayoutsRef = useRef(rowLayouts);
  rowLayoutsRef.current = rowLayouts;

  const getItemLayout = useCallback(
    (_data: ArrayLike<HistoryRowItem> | null | undefined, index: number) => {
      const layout = rowLayoutsRef.current[index];
      if (layout) {
        return { length: layout.length, offset: layout.offset, index };
      }
      return { length: ROW_TOTAL_HEIGHT, offset: index * ROW_TOTAL_HEIGHT, index };
    },
    [],
  );

  const loadMore = useCallback(() => {
    if (loadMoreLockRef.current) return;
    if (visibleCountRef.current >= filtered.length) return;
    loadMoreLockRef.current = true;
    if (loadMoreTimerRef.current) {
      clearTimeout(loadMoreTimerRef.current);
    }
    loadMoreTimerRef.current = setTimeout(() => {
      loadMoreTimerRef.current = null;
      loadMoreLockRef.current = false;
    }, 120);
    setVisibleCount(current =>
      Math.min(current + PAGE_SIZE, filtered.length),
    );
  }, [filtered.length]);

  const handleView = useCallback(
    (item: Transaction) => {
      if (!canViewTransactions) {
        showInfoToast(
          'View permission disabled',
          'Enable "View Transaction Details" in Settings → Permissions.',
        );
        return;
      }
      setViewing(item);
    },
    [canViewTransactions],
  );

  const handleEdit = useCallback(
    (item: Transaction) => {
      if (!canEditTransactions) {
        showInfoToast(
          'Edit permission disabled',
          'Enable "Edit Transactions" in Settings → Permissions.',
        );
        return;
      }
      setEditing(item);
      setVisible(true);
    },
    [canEditTransactions],
  );

  const handleDelete = useCallback(
    (item: Transaction) => {
      if (!canDeleteTransactions) {
        showInfoToast(
          'Delete permission disabled',
          'Enable "Delete Transactions" in Settings → Permissions.',
        );
        return;
      }
      remove(item);
    },
    [canDeleteTransactions, remove],
  );

  const handleRefresh = useCallback(() => {
    void syncSms({ requestPermission: false }).catch(() => {});
  }, [syncSms]);

  const keyExtractor = useCallback((item: HistoryRowItem) => item.id, []);

  const renderItem: ListRenderItem<HistoryRowItem> = useCallback(
    ({ item }) => {
      if (item.kind === 'header') {
        return (
          <DateHeaderRow
            label={item.label}
            netTotal={item.netTotal}
            mutedColor={themeColors.muted}
            incomeColor={themeColors.income}
            expenseColor={themeColors.expense}
            fontSize={scaleFont(12, fontScale)}
          />
        );
      }
      return (
        <TransactionRow
          item={item.transaction}
          themeColors={themeColors}
          language={language}
          fontScale={fontScale}
          canEdit={canEditTransactions}
          canDelete={canDeleteTransactions}
          onView={handleView}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      );
    },
    [
      canDeleteTransactions,
      canEditTransactions,
      fontScale,
      handleDelete,
      handleEdit,
      handleView,
      language,
      themeColors,
    ],
  );

  const hasMore = visibleTransactions.length < filtered.length;

  const listContentStyle = useMemo(
    () => [styles.content, { paddingHorizontal: contentPadding }],
    [contentPadding],
  );

  const footerComponent = useMemo(() => {
    if (filtered.length === 0) return undefined;
    if (hasMore) {
      return (
        <Pressable
          style={styles.footer}
          onPress={loadMore}
          accessibilityLabel="Load more transactions"
        >
          <ActivityIndicator size="small" color={themeColors.accent} />
          <Text style={[styles.footerText, { color: themeColors.muted }]}>
            Loading more... ({visibleTransactions.length} of {filtered.length})
          </Text>
        </Pressable>
      );
    }
    return (
      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: themeColors.muted }]}>
          Showing all {filtered.length} transaction
          {filtered.length === 1 ? '' : 's'}
        </Text>
      </View>
    );
  }, [
    filtered.length,
    hasMore,
    loadMore,
    themeColors.accent,
    themeColors.muted,
    visibleTransactions.length,
  ]);

  const emptyComponent = useMemo(
    () => (
      <Text style={[styles.empty, { color: themeColors.muted }]}>
        {translate('noMatchingTransactions', language)}
      </Text>
    ),
    [language, themeColors.muted],
  );

  const activeChips: { label: string; onClear: () => void }[] = [];
  if (filters.type !== 'all') {
    activeChips.push({
      label:
        filters.type === 'income'
          ? translate('income', language)
          : translate('expense', language),
      onClear: () => setFilters(prev => ({ ...prev, type: 'all' })),
    });
  }
  if (filters.dateRange !== 'all') {
    const rangeMap = {
      today: translate('today', language),
      last7: translate('last7Days', language),
      thisMonth: translate('thisMonth', language),
      lastMonth: translate('lastMonth', language),
    };
    activeChips.push({
      label: rangeMap[filters.dateRange],
      onClear: () => setFilters(prev => ({ ...prev, dateRange: 'all' })),
    });
  }
  if (filters.year !== null) {
    activeChips.push({
      label: `Year: ${filters.year}`,
      onClear: () => setFilters(prev => ({ ...prev, year: null })),
    });
  }
  if (filters.month !== null) {
    activeChips.push({
      label: `Month: ${SHORT_MONTHS[filters.month - 1] ?? filters.month}`,
      onClear: () => setFilters(prev => ({ ...prev, month: null })),
    });
  }
  if (filters.category) {
    activeChips.push({
      label: translateCategory(filters.category, language),
      onClear: () => setFilters(prev => ({ ...prev, category: null })),
    });
  }
  if (filters.wallet) {
    activeChips.push({
      label: filters.wallet,
      onClear: () => setFilters(prev => ({ ...prev, wallet: null })),
    });
  }
  if (filters.source !== 'all') {
    activeChips.push({
      label:
        filters.source === 'sms'
          ? translate('bankSms', language)
          : translate('manual', language),
      onClear: () => setFilters(prev => ({ ...prev, source: 'all' })),
    });
  }
  if (filters.sortBy !== 'date' || filters.sortOrder !== 'desc') {
    const orderTag = filters.sortOrder === 'asc' ? 'ASC ↑' : 'DESC ↓';
    activeChips.push({
      label: `Sort: ${SORT_LABELS[filters.sortBy]} (${orderTag})`,
      onClear: () =>
        setFilters(prev => ({ ...prev, sortBy: 'date', sortOrder: 'desc' })),
    });
  }

  return (
    <SafeAreaScreen style={{ backgroundColor: themeColors.bg }}>
      <View style={[styles.header, { paddingHorizontal: contentPadding }]}>
        <View style={styles.headerTop}>
          <Text
            style={[
              styles.title,
              { color: themeColors.text, fontSize: scaleFont(24, fontScale) },
            ]}
          >
            {translate('transactions', language)}
          </Text>
          <Text
            style={[
              styles.countBadge,
              { color: themeColors.muted, fontSize: scaleFont(12, fontScale) },
            ]}
          >
            {filtered.length}
          </Text>
        </View>

        <View style={styles.searchRow}>
          <View
            style={[
              styles.search,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Ionicons name="search" size={18} color={themeColors.muted} />
            <TextInput
              value={search}
              onChangeText={handleSearchChange}
              placeholder={translate('searchPlaceholder', language)}
              placeholderTextColor={themeColors.muted}
              style={[
                styles.input,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            />
            {search.length > 0 && (
              <Pressable onPress={() => handleSearchChange('')}>
                <Ionicons name="close-circle" size={18} color={themeColors.muted} />
              </Pressable>
            )}
          </View>

          <Pressable
            style={[
              styles.filterBtn,
              {
                backgroundColor:
                  activeFilterCount > 0
                    ? themeColors.accentSoft
                    : themeColors.surface,
                borderColor:
                  activeFilterCount > 0
                    ? themeColors.accent
                    : themeColors.border,
              },
            ]}
            onPress={openFilterSheet}
            accessibilityLabel={translate('filters', language)}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={
                activeFilterCount > 0 ? themeColors.accent : themeColors.text
              }
            />
            {activeFilterCount > 0 && (
              <View
                style={[
                  styles.filterCountBadge,
                  { backgroundColor: themeColors.accent },
                ]}
              >
                <Text
                  style={[
                    styles.filterCountText,
                    { color: themeColors.accentText },
                  ]}
                >
                  {activeFilterCount}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        {activeChips.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeChipsRow}
          >
            {activeChips.map(chip => (
              <Pressable
                key={chip.label}
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: themeColors.accentSoft,
                    borderColor: `${themeColors.accent}44`,
                  },
                ]}
                onPress={chip.onClear}
              >
                <Text
                  style={[styles.activeChipText, { color: themeColors.accent }]}
                >
                  {chip.label}
                </Text>
                <Ionicons name="close" size={13} color={themeColors.accent} />
              </Pressable>
            ))}
            <Pressable
              style={[
                styles.clearAllChip,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
              onPress={clearAllFilters}
            >
              <Text style={[styles.clearAllText, { color: themeColors.muted }]}>
                {translate('clearAll', language)}
              </Text>
            </Pressable>
          </ScrollView>
        )}
      </View>

      <FlatList
        testID="history-transaction-list"
        data={groupedRows}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        contentContainerStyle={listContentStyle}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={16}
        windowSize={11}
        removeClippedSubviews={false}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        refreshing={smsSyncing}
        onRefresh={handleRefresh}
        ListEmptyComponent={emptyComponent}
        ListFooterComponent={footerComponent}
      />

      <View
        style={[
          styles.bottomCtaWrap,
          { left: contentPadding, right: contentPadding },
        ]}
        pointerEvents="box-none"
      >
        <Pressable
          style={[
            styles.bottomCta,
            { backgroundColor: themeColors.accent },
            isTablet && styles.bottomCtaTablet,
          ]}
          onPress={() => {
            setEditing(null);
            setVisible(true);
          }}
        >
          <Ionicons name="add" size={20} color={themeColors.accentText} />
          <Text
            style={[
              styles.bottomCtaText,
              {
                color: themeColors.accentText,
                fontSize: scaleFont(15, fontScale),
              },
            ]}
          >
            {translate('addTransaction', language)}
          </Text>
        </Pressable>
      </View>

      {viewing !== null && (
        <TransactionDetailModal
          visible
          item={viewing}
          onClose={() => setViewing(null)}
        />
      )}

      {visible && (
        <TransactionModal
          key={editing?.id || 'new'}
          visible
          editing={editing}
          onClose={() => setVisible(false)}
          onSave={item => {
            upsert(item);
            setVisible(false);
            showSuccessToast(
              editing ? 'Transaction updated' : 'Transaction added',
            );
          }}
        />
      )}

      {/* Optional Filter Sheet Overlay */}
      {filterOpen && (
        <View style={styles.sheetOverlay} pointerEvents="auto">
          <Pressable
            style={styles.sheetBackdropTap}
            onPress={() => setFilterOpen(false)}
          />
          <View
            style={[
              styles.sheetCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
                paddingBottom: Math.max(20, 12 + insets.bottom),
              },
              modalMaxWidth !== undefined && {
                maxWidth: modalMaxWidth,
                width: '100%',
                alignSelf: 'center',
              },
            ]}
          >
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: themeColors.border },
              ]}
            />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: themeColors.text }]}>
                {translate('filters', language)}
              </Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <Ionicons name="close" size={22} color={themeColors.text} />
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: 420 }}
              showsVerticalScrollIndicator={false}
            >
              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                {translate('typeLabel', language)}
              </Text>
              <View style={styles.chipWrap}>
                {([
                  ['all', translate('all', language)],
                  ['income', translate('income', language)],
                  ['expense', translate('expense', language)],
                ] as const).map(([val, label]) => {
                  const selected = draftFilters.type === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() =>
                        setDraftFilters(prev => ({ ...prev, type: val }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                {translate('dateRange', language)}
              </Text>
              <View style={styles.chipWrap}>
                {([
                  ['all', translate('allTime', language)],
                  ['today', translate('today', language)],
                  ['last7', translate('last7Days', language)],
                  ['thisMonth', translate('thisMonth', language)],
                  ['lastMonth', translate('lastMonth', language)],
                ] as const).map(([val, label]) => {
                  const selected = draftFilters.dateRange === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() =>
                        setDraftFilters(prev => ({
                          ...prev,
                          dateRange: val,
                          ...(val !== 'all' ? { year: null, month: null } : {}),
                        }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                Year
              </Text>
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() =>
                    setDraftFilters(prev => ({ ...prev, year: null }))
                  }
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        draftFilters.year === null
                          ? themeColors.accentSoft
                          : themeColors.surfaceElevated,
                      borderColor:
                        draftFilters.year === null
                          ? themeColors.accent
                          : themeColors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color:
                          draftFilters.year === null
                            ? themeColors.accent
                            : themeColors.text,
                      },
                    ]}
                  >
                    {translate('all', language)}
                  </Text>
                </Pressable>
                {availableYears.map(yr => {
                  const selected = draftFilters.year === yr;
                  return (
                    <Pressable
                      key={`year-${yr}`}
                      onPress={() =>
                        setDraftFilters(prev => ({
                          ...prev,
                          year: selected ? null : yr,
                          dateRange: 'all',
                        }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {String(yr)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                Month
              </Text>
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() =>
                    setDraftFilters(prev => ({ ...prev, month: null }))
                  }
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        draftFilters.month === null
                          ? themeColors.accentSoft
                          : themeColors.surfaceElevated,
                      borderColor:
                        draftFilters.month === null
                          ? themeColors.accent
                          : themeColors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color:
                          draftFilters.month === null
                            ? themeColors.accent
                            : themeColors.text,
                      },
                    ]}
                  >
                    {translate('all', language)}
                  </Text>
                </Pressable>
                {SHORT_MONTHS.map((label, idx) => {
                  const monthNum = idx + 1;
                  const selected = draftFilters.month === monthNum;
                  return (
                    <Pressable
                      key={`month-${label}`}
                      onPress={() =>
                        setDraftFilters(prev => ({
                          ...prev,
                          month: selected ? null : monthNum,
                          dateRange: 'all',
                        }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                {translate('category', language)}
              </Text>
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() =>
                    setDraftFilters(prev => ({ ...prev, category: null }))
                  }
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        draftFilters.category === null
                          ? themeColors.accentSoft
                          : themeColors.surfaceElevated,
                      borderColor:
                        draftFilters.category === null
                          ? themeColors.accent
                          : themeColors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color:
                          draftFilters.category === null
                            ? themeColors.accent
                            : themeColors.text,
                      },
                    ]}
                  >
                    {translate('all', language)}
                  </Text>
                </Pressable>
                {categories.map(cat => {
                  const selected = draftFilters.category === cat.name;
                  return (
                    <Pressable
                      key={cat.name}
                      onPress={() =>
                        setDraftFilters(prev => ({
                          ...prev,
                          category: selected ? null : cat.name,
                        }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {translateCategory(cat.name, language)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                {translate('wallet', language)}
              </Text>
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() =>
                    setDraftFilters(prev => ({ ...prev, wallet: null }))
                  }
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        draftFilters.wallet === null
                          ? themeColors.accentSoft
                          : themeColors.surfaceElevated,
                      borderColor:
                        draftFilters.wallet === null
                          ? themeColors.accent
                          : themeColors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color:
                          draftFilters.wallet === null
                            ? themeColors.accent
                            : themeColors.text,
                      },
                    ]}
                  >
                    {translate('all', language)}
                  </Text>
                </Pressable>
                {availableWallets.map(w => {
                  const selected = draftFilters.wallet === w;
                  return (
                    <Pressable
                      key={w}
                      onPress={() =>
                        setDraftFilters(prev => ({
                          ...prev,
                          wallet: selected ? null : w,
                        }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {w}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                {translate('source', language)}
              </Text>
              <View style={styles.chipWrap}>
                {([
                  ['all', translate('all', language)],
                  ['manual', translate('manual', language)],
                  ['sms', translate('bankSms', language)],
                ] as const).map(([val, label]) => {
                  const selected = draftFilters.source === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() =>
                        setDraftFilters(prev => ({ ...prev, source: val }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                {translate('sortBy', language)}
              </Text>
              <View style={styles.chipWrap}>
                {([
                  ['date', SORT_LABELS.date],
                  ['month', SORT_LABELS.month],
                  ['day', SORT_LABELS.day],
                  ['time', SORT_LABELS.time],
                  ['amount', SORT_LABELS.amount],
                ] as const).map(([val, label]) => {
                  const selected = draftFilters.sortBy === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() =>
                        setDraftFilters(prev => ({ ...prev, sortBy: val }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: themeColors.muted }]}>
                Order
              </Text>
              <View style={styles.chipWrap}>
                {([
                  ['desc', 'DESC ↓'],
                  ['asc', 'ASC ↑'],
                ] as const).map(([val, label]) => {
                  const selected = draftFilters.sortOrder === val;
                  return (
                    <Pressable
                      key={val}
                      onPress={() =>
                        setDraftFilters(prev => ({ ...prev, sortOrder: val }))
                      }
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? themeColors.accentSoft
                            : themeColors.surfaceElevated,
                          borderColor: selected
                            ? themeColors.accent
                            : themeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? themeColors.accent
                              : themeColors.text,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.sheetFooter}>
              <Pressable
                style={[
                  styles.sheetBtn,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                    borderWidth: 1,
                  },
                ]}
                onPress={() => {
                  setDraftFilters(DEFAULT_FILTER);
                  applyFilters(DEFAULT_FILTER);
                }}
              >
                <Text style={[styles.sheetBtnText, { color: themeColors.text }]}>
                  {translate('reset', language)}
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.sheetBtn,
                  { backgroundColor: themeColors.accent, flex: 1.4 },
                ]}
                onPress={() => applyFilters(draftFilters)}
              >
                <Text
                  style={[
                    styles.sheetBtnText,
                    { color: themeColors.accentText },
                  ]}
                >
                  {translate('apply', language)}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </SafeAreaScreen>
  );
});

export default withFocusedTheme(HistoryScreenInner, 'history');

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 8 },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 12,
  },
  title: { fontSize: 24, fontWeight: '900' },
  countBadge: { fontSize: 12, fontWeight: '700' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  search: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  input: { flex: 1, fontSize: 14 },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterCountBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterCountText: { fontSize: 10, fontWeight: '900' },
  activeChipsRow: {
    gap: 8,
    paddingTop: 10,
    paddingBottom: 2,
  },
  activeChip: {
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  activeChipText: { fontSize: 12, fontWeight: '800' },
  clearAllChip: {
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  clearAllText: { fontSize: 12, fontWeight: '700' },
  content: { paddingHorizontal: 16, paddingBottom: 108 },
  dateHeader: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
  dateHeaderLabel: { fontSize: 12, fontWeight: '700' },
  dateHeaderTotal: { fontSize: 12, fontWeight: '800' },
  empty: { textAlign: 'center', marginTop: 72, fontSize: 14, fontWeight: '600' },
  footer: {
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerText: { fontSize: 12, fontWeight: '600' },
  bottomCtaWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
  },
  bottomCta: {
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    elevation: 6,
  },
  bottomCtaTablet: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  bottomCtaText: { fontSize: 15, fontWeight: '900' },
  sheetOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#00000088',
    justifyContent: 'flex-end',
    zIndex: 900,
    elevation: 20,
  },
  sheetBackdropTap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    height: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sheetTitle: { fontSize: 19, fontWeight: '900' },
  filterLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  filterChipText: { fontSize: 12, fontWeight: '700' },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  sheetBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBtnText: { fontSize: 14, fontWeight: '800' },
});
