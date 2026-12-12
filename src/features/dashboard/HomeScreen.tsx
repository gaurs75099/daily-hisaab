import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import TransactionModal from "../../components/forms/TransactionModal";
import TransactionRow from "../../components/common/TransactionRow";
import TransactionDetailModal from "../../components/common/TransactionDetailModal";
import DonutChart from "../../components/charts/DonutChart";
import SafeAreaScreen from "../../components/SafeAreaScreen";
import TabSkeleton from "../../components/common/TabSkeleton";
import {
  FocusedThemeProps,
  withFocusedTheme,
} from "../../components/common/FocusedTabGate";
import { useTransactions } from "../../providers/TransactionProvider";
import { usePermissionPreferences } from "../../providers/AppPreferencesProvider";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import { scaleFont } from "../../theme/colors";
import { formatMoney } from "../../utils/format";
import { getCurrentMonthSummary } from "../../utils/analytics";
import { translate, translateCategory } from "../../utils/translations";
import { Transaction } from "../../types/transaction";
import { sendLocalNotification } from "../../services/notificationService";
import {
  hasSmsPermission,
  smsScanningAvailable,
  SmsPermissionDeniedError,
} from "../../services/smsTransactionService";
import {
  showErrorToast,
  showInfoToast,
  showSuccessToast,
} from "../../utils/toast";

type GreetingMeta = {
  key: "goodMorning" | "goodAfternoon" | "goodEvening" | "goodNight";
  icon: keyof typeof Ionicons.glyphMap;
};

function getGreetingMeta(hour: number): GreetingMeta {
  if (hour >= 5 && hour < 12) {
    return { key: "goodMorning", icon: "sunny-outline" };
  }
  if (hour >= 12 && hour < 16) {
    return { key: "goodAfternoon", icon: "partly-sunny-outline" };
  }
  if (hour >= 16 && hour < 21) {
    return { key: "goodEvening", icon: "cloudy-night-outline" };
  }
  return { key: "goodNight", icon: "moon-outline" };
}

const HomeScreenInner = React.memo(function HomeScreenInner({
  themeColors,
  language,
  fontScale,
}: FocusedThemeProps) {
  const { transactions, loaded, smsSyncing, upsert, remove, syncSms } =
    useTransactions();
  const {
    smsEnabled,
    canViewTransactions,
    canEditTransactions,
    canDeleteTransactions,
  } = usePermissionPreferences();
  const { width, contentPadding, homeDonutSize, isCompact, isTablet } =
    useResponsiveLayout();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [viewing, setViewing] = useState<Transaction | null>(null);
  const [limit, setLimit] = useState(0);
  const [limitInput, setLimitInput] = useState("");
  const [editingLimit, setEditingLimit] = useState(false);
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());
  const limitInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const lastSmsSyncAt = useRef(0);

  const greeting = getGreetingMeta(currentHour);

  const summary = useMemo(
    () => getCurrentMonthSummary(transactions),
    [transactions],
  );

  const donutData = useMemo(
    () =>
      summary.expenseCategories.map((item) => ({
        name: item.name,
        value: item.total,
        color: item.color,
      })),
    [summary.expenseCategories],
  );

  useFocusEffect(
    useCallback(() => {
      setCurrentHour(new Date().getHours());
      if (!loaded || !smsEnabled) return;
      const now = Date.now();
      if (now - lastSmsSyncAt.current < 30_000) return;

      let active = true;
      void hasSmsPermission()
        .then((granted) => {
          if (!active || !granted) return;
          return syncSms({ requestPermission: false }).then(() => {
            if (active) {
              lastSmsSyncAt.current = Date.now();
            }
          });
        })
        .catch(() => {
          lastSmsSyncAt.current = 0;
        });

      return () => {
        active = false;
      };
    }, [loaded, smsEnabled, syncSms]),
  );

  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem("hisabbook.monthlyLimit").then((value) => {
      if (!active) return;
      if (value) {
        const parsed = Number(value);
        setLimit(parsed);
        setLimitInput(String(parsed));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, []);

  const startEditingLimit = () => {
    setEditingLimit(true);
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = setTimeout(() => {
      focusTimerRef.current = null;
      limitInputRef.current?.focus();
    }, 60);
  };

  const cancelEditingLimit = () => {
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    setLimitInput(limit > 0 ? String(limit) : "");
    setEditingLimit(false);
  };

  const saveLimit = () => {
    const value = Number(limitInput);
    if (!Number.isFinite(value) || value <= 0) {
      showErrorToast(
        "Invalid limit",
        "Please enter a valid positive monthly limit.",
      );
      return;
    }
    const wasSet = limit > 0;
    setLimit(value);
    setLimitInput(String(value));
    setEditingLimit(false);
    void AsyncStorage.setItem("hisabbook.monthlyLimit", String(value));
    showSuccessToast(
      wasSet ? "Monthly limit updated" : "Monthly limit added",
      `${formatMoney(value)} set for ${summary.monthName}.`,
    );
    if (summary.expense >= value) {
      sendLocalNotification(
        "Monthly expense limit reached",
        `Your ${summary.monthName} expenses reached ${formatMoney(summary.expense)}.`,
      ).catch(() => {});
    }
  };

  const handleSyncSms = async () => {
    if (!(await smsScanningAvailable())) {
      showInfoToast(
        "Android build needed",
        "SMS reading works in the Daily Hisaab Android build.",
      );
      return;
    }

    try {
      const { importedCount, totalDetected } = await syncSms({
        requestPermission: true,
      });
      lastSmsSyncAt.current = Date.now();

      if (importedCount > 0) {
        showSuccessToast(
          "SMS sync complete",
          `${importedCount} new transaction(s) synced.`,
        );
      } else if (totalDetected > 0) {
        showInfoToast(
          "Already up to date",
          `All ${totalDetected} detected SMS transaction(s) are synced.`,
        );
      } else {
        showInfoToast(
          "No new transactions",
          "No bank or UPI transaction SMS found.",
        );
      }
    } catch (error) {
      if (error instanceof SmsPermissionDeniedError) {
        if (error.neverAskAgain) {
          showErrorToast(
            "SMS permission blocked",
            "Enable SMS permission in Settings → Permissions.",
          );
        } else {
          showErrorToast(
            "SMS permission required",
            "Please allow SMS permission to sync bank transactions.",
          );
        }
        return;
      }

      showErrorToast(
        "SMS sync failed",
        error instanceof Error
          ? error.message
          : "Please check SMS permission and try again.",
      );
    }
  };

  const openView = useCallback(
    (item: Transaction) => {
      if (!canViewTransactions) {
        showInfoToast(
          "View permission disabled",
          'Enable "View Transaction Details" in Settings → Permissions.',
        );
        return;
      }
      setViewing(item);
    },
    [canViewTransactions],
  );

  const openEdit = useCallback(
    (item: Transaction) => {
      if (!canEditTransactions) {
        showInfoToast(
          "Edit permission disabled",
          'Enable "Edit Transactions" in Settings → Permissions.',
        );
        return;
      }
      setEditing(item);
      setModalOpen(true);
    },
    [canEditTransactions],
  );

  const handleDelete = useCallback(
    (item: Transaction) => {
      if (!canDeleteTransactions) {
        showInfoToast(
          "Delete permission disabled",
          'Enable "Delete Transactions" in Settings → Permissions.',
        );
        return;
      }
      remove(item);
    },
    [canDeleteTransactions, remove],
  );

  const limitUsagePct =
    limit > 0
      ? Math.min(999, Math.round((summary.expense / limit) * 100))
      : null;
  const stackOverview = width < 340;
  const balanceFontSize = scaleFont(
    isCompact ? 28 : isTablet ? 38 : 34,
    fontScale,
  );

  if (!loaded) {
    return <TabSkeleton variant="home" themeColors={themeColors} />;
  }

  return (
    <SafeAreaScreen style={{ backgroundColor: themeColors.bg }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: contentPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text
              style={[
                styles.brandTitle,
                { color: themeColors.text, fontSize: scaleFont(28, fontScale) },
              ]}
            >
              Daily <Text style={{ color: themeColors.accent }}>Hisaab</Text>
            </Text>
            <View style={styles.greetingRow}>
              <Ionicons
                name={greeting.icon}
                size={scaleFont(13, fontScale)}
                color={themeColors.accent}
              />
              <Text
                style={[
                  styles.subtitle,
                  {
                    color: themeColors.muted,
                    fontSize: scaleFont(12, fontScale),
                  },
                ]}
              >
                {translate(greeting.key, language)} · {summary.monthName}{" "}
                {summary.year}
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={[
                styles.iconBtn,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}
              onPress={() => void handleSyncSms()}
              disabled={smsSyncing}
              accessibilityLabel="Sync SMS"
            >
              {smsSyncing ? (
                <ActivityIndicator size="small" color={themeColors.accent} />
              ) : (
                <Ionicons
                  name="sync-outline"
                  size={19}
                  color={themeColors.accent}
                />
              )}
            </Pressable>
            <Pressable
              style={[
                styles.iconBtn,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}
              onPress={() => router.push("/(tabs)/reports")}
              accessibilityLabel="Open Statistics"
            >
              <Ionicons name="stats-chart" size={18} color={themeColors.text} />
            </Pressable>
          </View>
        </View>

        <View
          style={[
            styles.balanceCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <Text style={[styles.cardLabel, { color: themeColors.muted }]}>
              {translate("totalBalance", language)}
            </Text>
            <View
              style={[
                styles.monthPill,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <Text style={[styles.monthPillText, { color: themeColors.text }]}>
                {translate("thisMonth", language)} (
                {summary.monthName.slice(0, 3)})
              </Text>
            </View>
          </View>

          <View style={styles.balanceHeroRow}>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.balanceAmount,
                  { color: themeColors.text, fontSize: balanceFontSize },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatMoney(summary.balance)}
              </Text>
              <View style={styles.deltaRow}>
                <Ionicons
                  name={
                    summary.balanceDeltaPct !== null &&
                    summary.balanceDeltaPct < 0
                      ? "trending-down"
                      : "trending-up"
                  }
                  size={14}
                  color={
                    summary.balanceDeltaPct !== null &&
                    summary.balanceDeltaPct < 0
                      ? themeColors.expense
                      : themeColors.income
                  }
                />
                <Text
                  style={[
                    styles.deltaText,
                    {
                      color:
                        summary.balanceDeltaPct !== null &&
                        summary.balanceDeltaPct < 0
                          ? themeColors.expense
                          : themeColors.income,
                    },
                  ]}
                >
                  {summary.balanceDeltaPct !== null
                    ? `${summary.balanceDeltaPct >= 0 ? "+" : ""}${summary.balanceDeltaPct}% from last month`
                    : `${summary.count} transaction${summary.count === 1 ? "" : "s"} this month`}
                </Text>
              </View>
            </View>
            <Pressable
              style={[
                styles.heroChartBadge,
                { backgroundColor: themeColors.accent },
              ]}
              onPress={() => router.push("/(tabs)/reports")}
              accessibilityLabel="View graphs"
            >
              <Ionicons
                name="trending-up"
                size={22}
                color={themeColors.accentText}
              />
            </Pressable>
          </View>

          <View style={styles.splitTiles}>
            <View
              style={[
                styles.splitTile,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.splitIcon,
                  { backgroundColor: themeColors.incomeSoft },
                ]}
              >
                <Ionicons
                  name="arrow-down"
                  size={16}
                  color={themeColors.income}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.splitLabel,
                    {
                      color: themeColors.muted,
                      fontSize: scaleFont(11, fontScale),
                    },
                  ]}
                >
                  {translate("totalIncome", language)}
                </Text>
                <Text
                  style={[
                    styles.splitValue,
                    {
                      color: themeColors.income,
                      fontSize: scaleFont(15, fontScale),
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatMoney(summary.income)}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.splitTile,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.splitIcon,
                  { backgroundColor: themeColors.expenseSoft },
                ]}
              >
                <Ionicons
                  name="arrow-up"
                  size={16}
                  color={themeColors.expense}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.splitLabel,
                    {
                      color: themeColors.muted,
                      fontSize: scaleFont(11, fontScale),
                    },
                  ]}
                >
                  {translate("totalExpense", language)}
                </Text>
                <Text
                  style={[
                    styles.splitValue,
                    {
                      color: themeColors.expense,
                      fontSize: scaleFont(15, fontScale),
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatMoney(summary.expense)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.overviewCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <Text
              style={[
                styles.sectionTitle,
                { color: themeColors.text, fontSize: scaleFont(16, fontScale) },
              ]}
            >
              {translate("expenseOverview", language)}
            </Text>
            <Text style={[styles.mutedCaption, { color: themeColors.muted }]}>
              {translate("thisMonth", language)}
            </Text>
          </View>

          <View
            style={[
              styles.overviewBody,
              stackOverview && styles.overviewBodyStacked,
            ]}
          >
            <DonutChart
              data={donutData}
              total={summary.expense}
              centerLabel="TOTAL"
              size={homeDonutSize}
              thickness={16}
              centerTextColor={themeColors.text}
              centerSubColor={themeColors.muted}
              emptyColor={themeColors.surfaceElevated}
            />

            <View style={styles.legendList}>
              {summary.expenseCategories.length === 0 ? (
                <Text
                  style={[styles.emptyOverview, { color: themeColors.muted }]}
                >
                  {translate("noTransactionsInMonth", language)}
                </Text>
              ) : (
                summary.expenseCategories.slice(0, 5).map((cat) => (
                  <View key={cat.name} style={styles.legendRow}>
                    <View
                      style={[styles.legendDot, { backgroundColor: cat.color }]}
                    />
                    <Text
                      style={[
                        styles.legendName,
                        {
                          color: themeColors.text,
                          fontSize: scaleFont(12, fontScale),
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {translateCategory(cat.name, language)}
                    </Text>
                    <Text
                      style={[
                        styles.legendAmount,
                        {
                          color: themeColors.text,
                          fontSize: scaleFont(12, fontScale),
                        },
                      ]}
                    >
                      {formatMoney(cat.total)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </View>

        <View
          style={[
            styles.limitCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <Text
              style={[
                styles.limitTitle,
                { color: themeColors.text, fontSize: scaleFont(15, fontScale) },
              ]}
            >
              {translate("monthlyExpenseLimit", language)}
            </Text>
            <Text
              style={[
                styles.limitBadge,
                {
                  color:
                    limitUsagePct !== null && limitUsagePct >= 100
                      ? themeColors.expense
                      : themeColors.accent,
                },
              ]}
            >
              {limitUsagePct !== null
                ? `${limitUsagePct}% ${translate("used", language)}`
                : translate("notSet", language)}
            </Text>
          </View>
          <Text style={[styles.limitHint, { color: themeColors.muted }]}>
            {limit > 0
              ? `Limit: ${formatMoney(limit)} · Tap Edit to update`
              : "Tap Add to set a monthly budget for local alerts."}
          </Text>
          <View style={styles.limitForm}>
            <TextInput
              ref={limitInputRef}
              value={limitInput}
              onChangeText={setLimitInput}
              editable={editingLimit}
              keyboardType="numeric"
              placeholder={
                editingLimit ? "Example 25000" : "No monthly limit set"
              }
              placeholderTextColor={themeColors.muted}
              style={[
                styles.limitInput,
                {
                  backgroundColor: editingLimit
                    ? themeColors.inputBg
                    : themeColors.surfaceElevated,
                  borderColor: editingLimit
                    ? themeColors.accent
                    : themeColors.border,
                  color: themeColors.text,
                  opacity: editingLimit ? 1 : 0.78,
                },
              ]}
            />
            {editingLimit ? (
              <>
                <Pressable
                  style={[
                    styles.saveLimit,
                    { backgroundColor: themeColors.accent },
                  ]}
                  onPress={saveLimit}
                >
                  <Text
                    style={[
                      styles.saveLimitText,
                      { color: themeColors.accentText },
                    ]}
                  >
                    {limit > 0
                      ? translate("update", language)
                      : translate("save", language)}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.cancelLimitBtn,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                    },
                  ]}
                  onPress={cancelEditingLimit}
                  accessibilityLabel={translate("cancel", language)}
                >
                  <Ionicons name="close" size={18} color={themeColors.muted} />
                </Pressable>
              </>
            ) : (
              <Pressable
                style={[
                  styles.saveLimit,
                  {
                    backgroundColor:
                      limit > 0 ? themeColors.accentSoft : themeColors.accent,
                    borderColor:
                      limit > 0 ? `${themeColors.accent}44` : "transparent",
                    borderWidth: limit > 0 ? 1 : 0,
                  },
                ]}
                onPress={startEditingLimit}
              >
                <Ionicons
                  name={limit > 0 ? "create-outline" : "add"}
                  size={16}
                  color={
                    limit > 0 ? themeColors.accent : themeColors.accentText
                  }
                />
                <Text
                  style={[
                    styles.saveLimitText,
                    {
                      color:
                        limit > 0 ? themeColors.accent : themeColors.accentText,
                    },
                  ]}
                >
                  {limit > 0
                    ? translate("edit", language)
                    : translate("add", language)}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.sectionRow}>
          <Text
            style={[
              styles.sectionTitle,
              { color: themeColors.text, fontSize: scaleFont(16, fontScale) },
            ]}
          >
            {translate("recentTransactions", language)}
          </Text>
          <Pressable onPress={() => router.push("/(tabs)/history")}>
            <Text style={[styles.seeAll, { color: themeColors.accent }]}>
              {translate("viewAll", language)}
            </Text>
          </Pressable>
        </View>

        {summary.recentTransactions.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: themeColors.text }]}>
              {translate("noTransactionsInMonth", language)}
            </Text>
            <Text style={[styles.emptyText, { color: themeColors.muted }]}>
              Tap “{translate("syncBankSms", language)}” or press + to add one.
            </Text>
            {transactions.length > 0 && (
              <Pressable
                style={[
                  styles.olderLinkBtn,
                  { backgroundColor: themeColors.accentSoft },
                ]}
                onPress={() => router.push("/(tabs)/history")}
              >
                <Text
                  style={[styles.olderLinkText, { color: themeColors.accent }]}
                >
                  {translate("viewAll", language)} ({transactions.length})
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          summary.recentTransactions.map((item) => (
            <TransactionRow
              key={item.id}
              item={item}
              themeColors={themeColors}
              language={language}
              fontScale={fontScale}
              canEdit={canEditTransactions}
              canDelete={canDeleteTransactions}
              onView={openView}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ))
        )}
      </ScrollView>

      <Pressable
        style={[styles.fab, { backgroundColor: themeColors.accent }]}
        onPress={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        accessibilityLabel="Add transaction"
      >
        <Ionicons name="add" size={28} color={themeColors.accentText} />
      </Pressable>

      {viewing !== null && (
        <TransactionDetailModal
          visible
          item={viewing}
          onClose={() => setViewing(null)}
        />
      )}

      {modalOpen && (
        <TransactionModal
          key={editing?.id || "new"}
          visible
          editing={editing}
          onClose={() => setModalOpen(false)}
          onSave={(item) => {
            upsert(item);
            setModalOpen(false);
            showSuccessToast(
              editing ? "Transaction updated" : "Transaction added",
            );
          }}
        />
      )}
    </SafeAreaScreen>
  );
});

export default withFocusedTheme(HomeScreenInner, "home");

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 112 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.6,
  },
  greetingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "600",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  balanceCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
  },
  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  monthPill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  monthPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  balanceHeroRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  balanceAmount: {
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -0.8,
  },
  deltaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  deltaText: {
    fontSize: 12,
    fontWeight: "700",
  },
  heroChartBadge: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  splitTiles: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  splitTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  splitIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  splitLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  splitValue: {
    fontSize: 15,
    fontWeight: "800",
    marginTop: 2,
  },
  overviewCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    marginTop: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  mutedCaption: {
    fontSize: 12,
    fontWeight: "600",
  },
  overviewBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 14,
  },
  overviewBodyStacked: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  legendList: {
    flex: 1,
    gap: 9,
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendName: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  legendAmount: {
    fontSize: 12,
    fontWeight: "800",
  },
  emptyOverview: {
    fontSize: 13,
    lineHeight: 19,
  },
  smsSyncButton: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  smsSyncText: {
    fontSize: 14,
    fontWeight: "800",
  },
  limitCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginTop: 14,
  },
  limitTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  limitBadge: {
    fontSize: 12,
    fontWeight: "800",
  },
  limitHint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  limitForm: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  limitInput: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: "600",
  },
  saveLimit: {
    minWidth: 88,
    height: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelLimitBtn: {
    width: 44,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  saveLimitText: {
    fontSize: 14,
    fontWeight: "900",
  },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 18,
    marginBottom: 10,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: "800",
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  olderLinkBtn: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  olderLinkText: {
    fontSize: 13,
    fontWeight: "800",
  },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 28,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
  },
});
