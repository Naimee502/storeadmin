import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import { FONTS, useTheme } from '../../../../config';

// Salesman report charts, shared by the dashboard and My Report.

export const COLLECTION = '#10b981';
export const RESULT_COLORS = { order: '#16a34a', noorder: '#f59e0b', missed: '#ef4444' };
export const PLACE_COLORS = { atshop: '#16a34a', away: '#ef4444', phone: '#0ea5e9', nogps: '#94a3b8' };

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const short = (n: number) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`);
export const inr0 = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

/** Order value bars with the money collected as a line, one point per day. */
export function SalesTrendChart({ daily, width, barLabel = 'Order value' }: { daily: any[]; width: number; barLabel?: string }) {
  const { colors } = useTheme();
  const n = Math.max(daily.length, 1);
  const every = n <= 7 ? 1 : Math.ceil(n / 7);
  const label = (d: string, i: number) =>
    i % every ? '' : n <= 7 ? DOW[new Date(`${d}T00:00:00`).getDay()] : `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const max = Math.max(1, ...daily.map((d) => Math.max(d.orderValue || 0, d.collections || 0)));
  const plot = width - 48;
  const spacing = Math.max(4, Math.min(18, (plot / n) * 0.35));
  const barWidth = Math.max(4, Math.min(26, plot / n - spacing));
  const bars = daily.map((d, i) => ({ value: d.orderValue || 0, label: label(d.date, i), frontColor: colors.brand, date: d.date, collections: d.collections || 0 }));
  const line = daily.map((d) => ({ value: d.collections || 0 }));
  return (
    <View>
      <BarChart
        data={bars}
        width={plot}
        height={150}
        barWidth={barWidth}
        spacing={spacing}
        initialSpacing={spacing}
        endSpacing={spacing}
        roundedTop
        maxValue={max * 1.15}
        noOfSections={4}
        formatYLabel={(v: string) => short(Number(v))}
        yAxisLabelWidth={38}
        yAxisThickness={0}
        xAxisThickness={1}
        xAxisColor={colors.border}
        rulesType="dashed"
        rulesColor={colors.border}
        yAxisTextStyle={[styles.axis, { color: colors.subText }]}
        xAxisLabelTextStyle={[styles.axis, { color: colors.subText, width: 40, marginLeft: -10, textAlign: 'center' }]}
        showLine
        lineData={line}
        lineConfig={{ color: COLLECTION, thickness: 2, curved: true, dataPointsColor: COLLECTION, dataPointsRadius: 3, shiftY: 0, initialSpacing: spacing + barWidth / 2 }}
        isAnimated
        renderTooltip={(item: any) => (
          <View style={[styles.tip, { backgroundColor: colors.text }]}>
            <Text style={[styles.tipText, { color: colors.background }]}>{`${item.date?.slice(8, 10)}/${item.date?.slice(5, 7)}`}</Text>
            <Text style={[styles.tipText, { color: colors.background }]}>{`${barLabel} ${inr0(item.value)}`}</Text>
            <Text style={[styles.tipText, { color: colors.background }]}>{`Collected ${inr0(item.collections)}`}</Text>
          </View>
        )}
      />
      <View style={styles.legend}>
        <Legend color={colors.brand} label={barLabel} />
        <Legend color={COLLECTION} label="Collection" line />
      </View>
    </View>
  );
}

/** Donut with the total in the middle and a legend with counts. */
export function Ring({ items, center, sub }: { items: { label: string; value: number; color: string }[]; center: string; sub: string }) {
  const { colors } = useTheme();
  const total = items.reduce((a, x) => a + x.value, 0);
  const data = total ? items.filter((x) => x.value > 0).map((x) => ({ value: x.value, color: x.color })) : [{ value: 1, color: colors.border }];
  return (
    <View style={styles.ringRow}>
      <PieChart
        data={data}
        donut
        radius={48}
        innerRadius={34}
        innerCircleColor={colors.cardGlass}
        centerLabelComponent={() => (
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.ringValue, { color: colors.text }]}>{center}</Text>
            <Text style={[styles.ringSub, { color: colors.subText }]}>{sub}</Text>
          </View>
        )}
      />
      <View style={{ flex: 1, gap: 6 }}>
        {items.map((x) => (
          <View key={x.label} style={styles.ringLegend}>
            <View style={[styles.dot, { backgroundColor: x.color }]} />
            <Text style={[styles.ringLabel, { color: colors.subText }]} numberOfLines={1}>{x.label}</Text>
            <Text style={[styles.ringCount, { color: colors.text }]}>{x.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Target progress as a ring (0-100%, green past the target). */
export function TargetRing({ pct, color }: { pct: number; color: string }) {
  const { colors } = useTheme();
  const p = Math.max(0, Math.min(100, pct));
  return (
    <PieChart
      data={[{ value: p || 0.001, color }, { value: 100 - p, color: colors.border }]}
      donut
      radius={44}
      innerRadius={33}
      innerCircleColor={colors.cardGlass}
      centerLabelComponent={() => <Text style={[styles.ringValue, { color }]}>{`${Math.round(pct)}%`}</Text>}
    />
  );
}

/** Horizontal share bar, used for top products and parties. */
export function ShareBar({ label, sub, value, max, color }: { label: string; sub?: string; value: number; max: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.share}>
      <View style={styles.shareTop}>
        <Text style={[styles.shareLabel, { color: colors.text }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.shareValue, { color: colors.text }]}>{inr0(value)}</Text>
      </View>
      <View style={[styles.shareTrack, { backgroundColor: colors.border }]}>
        <View style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%`, backgroundColor: color, height: '100%', borderRadius: 3 }} />
      </View>
      {!!sub && <Text style={[styles.shareSub, { color: colors.subText }]} numberOfLines={1}>{sub}</Text>}
    </View>
  );
}

function Legend({ color, label, line }: { color: string; label: string; line?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.legendItem}>
      <View style={line ? [styles.legendLine, { backgroundColor: color }] : [styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: colors.subText }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  axis:       { fontSize: 9.5, fontFamily: FONTS.regular },
  tip:        { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, marginBottom: 6, marginLeft: -30 },
  tipText:    { fontSize: 10.5, fontFamily: FONTS.semiBold },
  legend:     { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendLine: { width: 14, height: 3, borderRadius: 2 },
  legendText: { fontSize: 11, fontFamily: FONTS.regular },
  dot:        { width: 9, height: 9, borderRadius: 3 },
  ringRow:    { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringValue:  { fontSize: 15, fontFamily: FONTS.bold },
  ringSub:    { fontSize: 9.5, fontFamily: FONTS.regular },
  ringLegend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ringLabel:  { flex: 1, fontSize: 12, fontFamily: FONTS.regular },
  ringCount:  { fontSize: 13, fontFamily: FONTS.bold },
  share:      { marginBottom: 12 },
  shareTop:   { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  shareLabel: { flex: 1, fontSize: 12.5, fontFamily: FONTS.semiBold },
  shareValue: { fontSize: 12.5, fontFamily: FONTS.bold },
  shareTrack: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 5 },
  shareSub:   { fontSize: 10.5, fontFamily: FONTS.regular, marginTop: 3 },
});
