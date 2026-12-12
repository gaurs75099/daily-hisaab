import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SafeAreaScreen from "../../components/SafeAreaScreen";
import {
  FocusedThemeProps,
  withFocusedTheme,
} from "../../components/common/FocusedTabGate";
import DonutChart from "../../components/charts/DonutChart";
import TrendChart from "../../components/charts/TrendChart";
import BarChart from "../../components/charts/BarChart";
import HorizontalBarChart from "../../components/charts/HorizontalBarChart";
import { useTransactions } from "../../providers/TransactionProvider";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import { scaleFont } from "../../theme/colors";
import { formatMoney } from "../../utils/format";
import {
  formatCompactMoney,
  getAvailableYears,
  getPeriodAnalytics,
  TimePeriod,
} from "../../utils/analytics";
import { translate, translateCategory } from "../../utils/translations";

type GraphType = "line" | "bar" | "donut" | "horizontal";

const ReportsScreenInner = React.memo(function ReportsScreenInner({
  themeColors,
  language,
  fontScale,
}: FocusedThemeProps) {
  const { transactions } = useTransactions();
  const {
    contentPadding,
    isCompact,
    categoryColumns,
    reportDonutSize,
    chartHeight,
  } = useResponsiveLayout();

  const periods: { key: TimePeriod; label: string }[] = [
    { key: "daily", label: translate("daily", language) },
    { key: "weekly", label: translate("weekly", language) },
    { key: "monthly", label: translate("monthly", language) },
    { key: "yearly", label: translate("yearly", language) },
  ];

  const graphTypes: {
    key: GraphType;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      key: "line",
      label: translate("lineGraph", language),
      icon: "trending-up",
    },
    { key: "bar", label: translate("barGraph", language), icon: "bar-chart" },
    {
      key: "donut",
      label: translate("donutGraph", language),
      icon: "pie-chart",
    },
    {
      key: "horizontal",
      label: translate("categoryBars", language),
      icon: "list",
    },
  ];

  const currentYear = new Date().getFullYear();
  const [period, setPeriod] = useState<TimePeriod>("daily");
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [graphType, setGraphType] = useState<GraphType>("line");
  const [selectedIndex, setSelectedIndex] = useState(5);

  const availableYears = useMemo(
    () => getAvailableYears(transactions),
    [transactions],
  );

  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : (availableYears[availableYears.length - 1] ?? currentYear);

  const yearIdx = availableYears.indexOf(activeYear);
  const canGoPrevYear = yearIdx > 0;
  const canGoNextYear = yearIdx >= 0 && yearIdx < availableYears.length - 1;

  const analytics = useMemo(
    () => getPeriodAnalytics(transactions, period, undefined, activeYear),
    [transactions, period, activeYear],
  );

  const handlePeriodChange = (nextPeriod: TimePeriod) => {
    setPeriod(nextPeriod);
    if (nextPeriod === "daily") {
      setSelectedIndex(6);
    } else if (nextPeriod === "weekly" || nextPeriod === "monthly") {
      setSelectedIndex(5);
    } else {
      setSelectedIndex(activeYear === currentYear ? new Date().getMonth() : 11);
    }
  };

  const handleStepYear = (delta: -1 | 1) => {
    const nextIdx = yearIdx + delta;
    if (nextIdx < 0 || nextIdx >= availableYears.length) return;
    const nextYear = availableYears[nextIdx];
    setSelectedYear(nextYear);
    setSelectedIndex(nextYear === currentYear ? new Date().getMonth() : 11);
  };

  const donutData = useMemo(
    () =>
      analytics.categoryBreakdown.map((item) => ({
        name: item.name,
        value: item.total,
        color: item.color,
      })),
    [analytics.categoryBreakdown],
  );

  const avgLabel =
    period === "daily"
      ? translate("avgPerDay", language)
      : period === "weekly"
        ? translate("avgPerWeek", language)
        : translate("avgPerMonth", language);

  const categoryCardWidth =
    categoryColumns === 4 ? "23.6%" : categoryColumns === 3 ? "31.8%" : "48.4%";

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
                styles.title,
                { color: themeColors.text, fontSize: scaleFont(26, fontScale) },
              ]}
            >
              {translate("statistics", language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                {
                  color: themeColors.muted,
                  fontSize: scaleFont(12, fontScale),
                },
              ]}
            >
              {analytics.rangeLabel} · {analytics.count}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.periodBar,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          {periods.map((item) => {
            const active = period === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => handlePeriodChange(item.key)}
                style={[
                  styles.periodChip,
                  active && { backgroundColor: themeColors.accent },
                ]}
              >
                <Text
                  style={[
                    styles.periodText,
                    isCompact && styles.compactChipText,
                    {
                      color: active
                        ? themeColors.accentText
                        : themeColors.muted,
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {period === "yearly" && (
          <View
            style={[
              styles.yearSelectorBar,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Pressable
              style={[
                styles.yearStepBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  opacity: canGoPrevYear ? 1 : 0.35,
                },
              ]}
              onPress={() => handleStepYear(-1)}
              disabled={!canGoPrevYear}
              accessibilityLabel="Previous year"
            >
              <Ionicons
                name="chevron-back"
                size={18}
                color={themeColors.text}
              />
            </Pressable>
            <View style={styles.yearCenter}>
              <Ionicons
                name="calendar-outline"
                size={15}
                color={themeColors.accent}
              />
              <Text style={[styles.yearLabel, { color: themeColors.text }]}>
                {activeYear} · Jan – Dec
              </Text>
            </View>
            <Pressable
              style={[
                styles.yearStepBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  opacity: canGoNextYear ? 1 : 0.35,
                },
              ]}
              onPress={() => handleStepYear(1)}
              disabled={!canGoNextYear}
              accessibilityLabel="Next year"
            >
              <Ionicons
                name="chevron-forward"
                size={18}
                color={themeColors.text}
              />
            </Pressable>
          </View>
        )}

        <View
          style={[
            styles.graphSwitch,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          {graphTypes.map((item) => {
            const active = graphType === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setGraphType(item.key)}
                style={[
                  styles.graphTab,
                  active && { backgroundColor: themeColors.surfaceElevated },
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={15}
                  color={active ? themeColors.accent : themeColors.muted}
                />
                <Text
                  style={[
                    styles.graphTabText,
                    isCompact && styles.compactChipText,
                    {
                      color: active ? themeColors.text : themeColors.muted,
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.summaryStrip}>
          <View
            style={[
              styles.summaryBox,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.summaryLabel,
                {
                  color: themeColors.muted,
                  fontSize: scaleFont(11, fontScale),
                },
              ]}
            >
              {translate("income", language)}
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color: themeColors.income,
                  fontSize: scaleFont(16, fontScale),
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCompactMoney(analytics.income)}
            </Text>
          </View>
          <View
            style={[
              styles.summaryBox,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.summaryLabel,
                {
                  color: themeColors.muted,
                  fontSize: scaleFont(11, fontScale),
                },
              ]}
            >
              {translate("expense", language)}
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color: themeColors.expense,
                  fontSize: scaleFont(16, fontScale),
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCompactMoney(analytics.expense)}
            </Text>
          </View>
          <View
            style={[
              styles.summaryBox,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.summaryLabel,
                {
                  color: themeColors.muted,
                  fontSize: scaleFont(11, fontScale),
                },
              ]}
            >
              {translate("net", language)}
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  fontSize: scaleFont(16, fontScale),
                  color:
                    analytics.balance >= 0
                      ? themeColors.income
                      : themeColors.expense,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCompactMoney(analytics.balance)}
            </Text>
          </View>
        </View>

        {(graphType === "line" || graphType === "bar") && (
          <>
            <View
              style={[
                styles.chartCard,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <View style={styles.chartHeader}>
                <Text
                  style={[
                    styles.chartTitle,
                    {
                      color: themeColors.text,
                      fontSize: scaleFont(15, fontScale),
                    },
                  ]}
                >
                  {graphType === "line"
                    ? "Income vs Expense Trend"
                    : "Income vs Expense Bars"}
                </Text>
                <Text style={[styles.chartSub, { color: themeColors.muted }]}>
                  {analytics.rangeLabel}
                </Text>
              </View>
              {graphType === "line" ? (
                <TrendChart
                  buckets={analytics.buckets}
                  colors={themeColors}
                  selectedIndex={selectedIndex}
                  onSelectIndex={setSelectedIndex}
                  chartHeight={chartHeight}
                />
              ) : (
                <BarChart
                  buckets={analytics.buckets}
                  colors={themeColors}
                  selectedIndex={selectedIndex}
                  onSelectIndex={setSelectedIndex}
                  chartHeight={chartHeight}
                />
              )}
            </View>

            <View style={styles.insightsGrid}>
              <View
                style={[
                  styles.insightCard,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.insightIcon,
                    { backgroundColor: themeColors.expenseSoft },
                  ]}
                >
                  <Ionicons
                    name="flame"
                    size={18}
                    color={themeColors.expense}
                  />
                </View>
                <Text
                  style={[
                    styles.insightLabel,
                    {
                      color: themeColors.muted,
                      fontSize: scaleFont(11, fontScale),
                    },
                  ]}
                >
                  {translate("highestExpense", language)}
                </Text>
                <Text
                  style={[
                    styles.insightValue,
                    {
                      color: themeColors.text,
                      fontSize: scaleFont(18, fontScale),
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {analytics.peakExpenseBucket
                    ? formatMoney(analytics.peakExpenseBucket.expense)
                    : "₹0"}
                </Text>
                <Text
                  style={[styles.insightSub, { color: themeColors.muted }]}
                  numberOfLines={1}
                >
                  {analytics.peakExpenseBucket
                    ? analytics.peakExpenseBucket.fullLabel
                    : "No expenses yet"}
                </Text>
              </View>

              <View
                style={[
                  styles.insightCard,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.insightIcon,
                    { backgroundColor: themeColors.incomeSoft },
                  ]}
                >
                  <Ionicons
                    name="analytics"
                    size={18}
                    color={themeColors.income}
                  />
                </View>
                <Text
                  style={[
                    styles.insightLabel,
                    {
                      color: themeColors.muted,
                      fontSize: scaleFont(11, fontScale),
                    },
                  ]}
                >
                  {avgLabel}
                </Text>
                <Text
                  style={[
                    styles.insightValue,
                    {
                      color: themeColors.text,
                      fontSize: scaleFont(18, fontScale),
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatMoney(analytics.avgExpense)}
                </Text>
                <Text
                  style={[styles.insightSub, { color: themeColors.muted }]}
                  numberOfLines={1}
                >
                  {translate("savingsRate", language)}: {analytics.savingsRate}%
                </Text>
              </View>
            </View>
          </>
        )}

        {graphType === "donut" && (
          <>
            <View
              style={[
                styles.donutCard,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <DonutChart
                data={donutData}
                total={analytics.expense}
                centerLabel={analytics.rangeLabel.toUpperCase()}
                size={reportDonutSize}
                thickness={20}
                centerTextColor={themeColors.text}
                centerSubColor={themeColors.muted}
                emptyColor={themeColors.surfaceElevated}
              />
            </View>

            {analytics.categoryBreakdown.length === 0 ? (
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
                  No expenses in {analytics.rangeLabel.toLowerCase()}
                </Text>
                <Text style={[styles.emptySub, { color: themeColors.muted }]}>
                  Switch to a wider period or add transactions to view category
                  splits.
                </Text>
              </View>
            ) : (
              <View style={styles.categoryGrid}>
                {analytics.categoryBreakdown.map((item) => (
                  <View
                    key={item.name}
                    style={[
                      styles.categoryCard,
                      {
                        width: categoryCardWidth,
                        backgroundColor: themeColors.surface,
                        borderColor: themeColors.border,
                      },
                    ]}
                  >
                    <View style={styles.catTop}>
                      <View
                        style={[
                          styles.catIcon,
                          { backgroundColor: `${item.color}20` },
                        ]}
                      >
                        <Ionicons
                          name={item.icon}
                          size={18}
                          color={item.color}
                        />
                      </View>
                      <View
                        style={[
                          styles.pctPill,
                          { backgroundColor: themeColors.surfaceElevated },
                        ]}
                      >
                        <Text
                          style={[styles.pctText, { color: themeColors.text }]}
                        >
                          {item.percentage}%
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.catName,
                        {
                          color: themeColors.text,
                          fontSize: scaleFont(14, fontScale),
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {translateCategory(item.name, language)}
                    </Text>
                    <Text
                      style={[styles.catCount, { color: themeColors.muted }]}
                    >
                      {item.count} transaction{item.count === 1 ? "" : "s"}
                    </Text>
                    <Text
                      style={[
                        styles.catAmount,
                        {
                          color: themeColors.expense,
                          fontSize: scaleFont(16, fontScale),
                        },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      -{formatMoney(item.total)}
                    </Text>
                    <View
                      style={[
                        styles.progressTrack,
                        { backgroundColor: themeColors.surfaceElevated },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.min(100, Math.max(4, item.percentage))}%`,
                            backgroundColor: item.color,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {graphType === "horizontal" && (
          <View
            style={[
              styles.chartCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <View style={styles.chartHeader}>
              <Text style={[styles.chartTitle, { color: themeColors.text }]}>
                {translate("categories", language)}
              </Text>
              <Text style={[styles.chartSub, { color: themeColors.muted }]}>
                {analytics.rangeLabel}
              </Text>
            </View>
            {analytics.categoryBreakdown.length === 0 ? (
              <Text style={[styles.emptySub, { color: themeColors.muted }]}>
                No expenses in {analytics.rangeLabel.toLowerCase()} yet.
              </Text>
            ) : (
              <HorizontalBarChart
                items={analytics.categoryBreakdown}
                colors={themeColors}
                language={language}
              />
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaScreen>
  );
});

export default withFocusedTheme(ReportsScreenInner, "reports");

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 100 },
  header: { marginTop: 10, marginBottom: 14 },
  title: { fontSize: 26, fontWeight: "900" },
  subtitle: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  periodBar: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    flexDirection: "row",
    marginBottom: 10,
  },
  periodChip: {
    flex: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  periodText: { fontSize: 12, fontWeight: "800" },
  compactChipText: { fontSize: 10 },
  yearSelectorBar: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  yearStepBtn: {
    width: 34,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  yearCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  yearLabel: { fontSize: 13, fontWeight: "800" },
  graphSwitch: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    flexDirection: "row",
    marginBottom: 12,
  },
  graphTab: {
    flex: 1,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  graphTabText: { fontSize: 12, fontWeight: "800" },
  summaryStrip: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  summaryBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  summaryLabel: { fontSize: 11, fontWeight: "700" },
  summaryValue: { fontSize: 16, fontWeight: "900", marginTop: 4 },
  chartCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  chartHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  chartTitle: { fontSize: 15, fontWeight: "800" },
  chartSub: { fontSize: 11, fontWeight: "600" },
  insightsGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  insightCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  insightIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  insightLabel: { fontSize: 11, fontWeight: "700" },
  insightValue: { fontSize: 18, fontWeight: "900", marginTop: 3 },
  insightSub: { fontSize: 11, fontWeight: "600", marginTop: 4 },
  donutCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  categoryCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  catTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  catIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  pctPill: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pctText: { fontSize: 11, fontWeight: "800" },
  catName: { fontSize: 14, fontWeight: "800" },
  catCount: { fontSize: 11, fontWeight: "600", marginTop: 2 },
  catAmount: { fontSize: 16, fontWeight: "900", marginTop: 8, marginBottom: 8 },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 15, fontWeight: "800" },
  emptySub: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
});
