import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, StatusBar, RefreshControl, useWindowDimensions } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@apollo/client/react';
import { COLORS, FONTS, useTheme } from '../../../../config';
import { BackHeader, DateRangeSheet, presetRange, rangeLabel, type DateRange } from '../../../../components';
import { GET_SALESMAN_REPORT } from '../../../../apollo/queries/salesmanreport';
import { localYMD } from '../../../../utils/geo';
import { SalesTrendChart, Ring, TargetRing, ShareBar, inr0, RESULT_COLORS, PLACE_COLORS } from './charts';

// Salesman's own report: same server figures as the admin Salesman Report.

// Dashboard links open the report on a preset.
const FROM_LINK: Record<string, DateRange['preset']> = { today: 'today', week: 'last7', month: 'thisMonth' };

const PLACE: Record<string, { label: string; color: string; icon: string }> = {
  atshop: { label: 'At shop', color: PLACE_COLORS.atshop, icon: 'storefront-check-outline' },
  away:   { label: 'Away from shop', color: PLACE_COLORS.away, icon: 'map-marker-alert-outline' },
  phone:  { label: 'Phone order', color: PLACE_COLORS.phone, icon: 'phone-in-talk' },
  noshop: { label: 'Shop location not saved', color: '#f59e0b', icon: 'map-marker-question-outline' },
  nogps:  { label: 'No GPS', color: PLACE_COLORS.nogps, icon: 'crosshairs-off' },
};
const dist = (m?: number | null) => (m == null ? '' : m >= 1000 ? ` · ${(m / 1000).toFixed(1)} km` : ` · ${Math.round(m)} m`);

export default function SalesmanMyReport() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { width } = useWindowDimensions();
  const [range, setRange] = useState<DateRange>(() => presetRange(FROM_LINK[route.params?.period] || 'thisMonth'));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const r = { from: range.from || localYMD(), to: range.to || localYMD() };

  const { data, loading, refetch } = useQuery(GET_SALESMAN_REPORT, {
    variables: { dateFrom: r.from, dateTo: r.to },
    fetchPolicy: 'cache-and-network',
  });
  useFocusEffect(useCallback(() => { refetch?.(); }, [refetch]));

  const rep: any = (data as any)?.getSalesmanReport;
  const me: any = rep?.rows?.[0];
  const entries: any[] = rep?.entries ?? [];
  const daily: any[] = rep?.daily ?? [];
  const lines: any[] = rep?.lines ?? [];

  const activity = useMemo(() => entries.filter((e) => e.result === 'order' || e.result === 'noorder' || e.result === 'partyorder'), [entries]);
  const orders = useMemo(() => entries.filter((e) => e.result === 'order'), [entries]);

  const topProducts = useMemo(() => {
    // Each order's final amount shared over its lines, so totals match the order value.
    const orderAmt = new Map<string, number>(orders.map((e) => [e.orderid, e.amount]));
    const base = new Map<string, number>();
    lines.forEach((l) => base.set(l.orderid, (base.get(l.orderid) || 0) + (l.amount || 0)));
    const m = new Map<string, any>();
    lines.forEach((l) => {
      const x = m.get(l.productid) || { name: l.productname, unit: l.baseunitname || l.unitname || '', qty: 0, value: 0 };
      const b = base.get(l.orderid) || 0;
      x.qty += l.baseqty || l.qty; x.value += b ? ((orderAmt.get(l.orderid) ?? b) * (l.amount || 0)) / b : 0;
      m.set(l.productid, x);
    });
    return Array.from(m.values()).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [lines, orders]);
  const topParties = useMemo(() => {
    const m = new Map<string, any>();
    orders.forEach((e) => {
      const x = m.get(e.partyid) || { name: e.partyname, city: e.partycity, value: 0, orders: 0 };
      x.value += e.amount; x.orders++;
      m.set(e.partyid, x);
    });
    return Array.from(m.values()).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [orders]);

  // Month target: how far along, and what is needed per day for the rest of the month.
  const isMonth = range.preset === 'thisMonth';
  const monthTarget = me?.monthTarget ?? 0;
  const achieved = me?.netSales ?? 0;
  const targetPct = isMonth ? (monthTarget ? (achieved / monthTarget) * 100 : 0) : me?.targetPct ?? 0;
  const targetFor = isMonth ? monthTarget : me?.target ?? 0;
  const today = localYMD();
  const daysLeft = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate() - Number(today.slice(8, 10)) + 1;
  const perDay = Math.max(0, monthTarget - achieved) / Math.max(1, daysLeft);
  const tColor = targetPct >= 100 ? '#16a34a' : targetPct >= 60 ? colors.brand : targetPct >= 30 ? '#f59e0b' : '#ef4444';

  const card = [styles.card, { backgroundColor: colors.cardGlass, borderColor: colors.border }];
  const kpis = [
    { l: 'Orders', v: String(me?.orders ?? 0), s: me?.phoneOrders ? `${me.phoneOrders} by phone` : `Avg ${inr0(me?.avgOrder ?? 0)}`, c: colors.text },
    { l: 'Order Value', v: inr0(me?.orderValue ?? 0), s: 'With GST', c: colors.brand },
    { l: 'Net Sales', v: inr0(achieved), s: me?.returns ? `${inr0(me.returns)} returns` : 'After returns', c: colors.text },
    { l: 'Collection', v: inr0(me?.collections ?? 0), s: 'Received', c: '#16a34a' },
    { l: 'Visits', v: `${me?.visitsDone ?? 0}/${me?.plannedVisits ?? 0}`, s: `${me?.missed ?? 0} missed`, c: colors.text },
    { l: 'Working Days', v: String(me?.workingDays ?? 0), s: `${me?.noOrder ?? 0} no-order visits`, c: colors.text },
    { l: 'Distance', v: `${(me?.km ?? 0).toFixed(1)} km`, s: 'Travelled (GPS)', c: colors.text },
    { l: 'Party Orders', v: String(me?.partyOrders ?? 0), s: `${inr0(me?.partyOrderValue ?? 0)} · not in sales`, c: '#0ea5e9' },
  ];
  const list = showAll ? activity : activity.slice(0, 15);
  const productsOf = useMemo(() => {
    const m = new Map<string, string[]>();
    lines.forEach((l) => m.set(l.orderid, [...(m.get(l.orderid) || []), `${l.productname} × ${+Number(l.qty).toFixed(2)} ${l.unitname || l.baseunitname || ''}`.trim()]));
    return m;
  }, [lines]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />
      <BackHeader label="My Report" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!rep} onRefresh={() => refetch?.()} />}>

        <View style={styles.periodRow}>
          <Text style={[styles.periodCaption, { color: colors.subText }]}>Period</Text>
          <Pressable onPress={() => setSheetOpen(true)}
            style={[styles.dateBtn, { backgroundColor: colors.brandSoft, borderColor: colors.brand }]}>
            <Icon name="calendar-range" size={15} color={colors.brand} />
            <Text style={[styles.dateBtnText, { color: colors.brand }]} numberOfLines={1}>{rangeLabel(range)}</Text>
            <Icon name="chevron-down" size={16} color={colors.brand} />
          </Pressable>
        </View>

        <View style={styles.grid}>
          {kpis.map((k) => (
            <View key={k.l} style={[styles.kpi, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}>
              <Text style={[styles.kpiLabel, { color: colors.subText }]}>{k.l}</Text>
              <Text style={[styles.kpiValue, { color: k.c }]} numberOfLines={1} adjustsFontSizeToFit>{k.v}</Text>
              <Text style={[styles.kpiSub, { color: colors.subText }]} numberOfLines={1}>{k.s}</Text>
            </View>
          ))}
        </View>

        <Text style={[styles.title, { color: colors.text }]}>{isMonth ? 'Monthly Target' : 'Target for this period'}</Text>
        <View style={[card, styles.targetRow]}>
          {targetFor ? (
            <>
              <TargetRing pct={targetPct} color={tColor} />
              <View style={{ flex: 1, gap: 6 }}>
                <Row label="Target" value={inr0(targetFor)} color={colors.text} />
                <Row label="Achieved" value={inr0(achieved)} color={tColor} />
                <Row label={achieved >= targetFor ? 'Extra' : 'To go'} value={inr0(Math.abs(targetFor - achieved))} color={achieved >= targetFor ? '#16a34a' : '#ef4444'} />
                {isMonth && achieved < monthTarget && <Row label={`Needed per day (${daysLeft} days left)`} value={inr0(perDay)} color={colors.brand} />}
              </View>
            </>
          ) : (
            <Text style={[styles.empty, { color: colors.subText }]}>No target set for you yet.</Text>
          )}
        </View>

        {daily.length > 1 && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Daily Sales</Text>
            <View style={card}><SalesTrendChart daily={daily} width={width - 36 - 24} /></View>
          </>
        )}

        <Text style={[styles.title, { color: colors.text }]}>Visits</Text>
        <View style={card}>
          <Ring center={String((me?.productive ?? 0) + (me?.noOrder ?? 0) + (me?.missed ?? 0))} sub="calls"
            items={[
              { label: 'Order taken', value: me?.productive ?? 0, color: RESULT_COLORS.order },
              { label: 'No order', value: me?.noOrder ?? 0, color: RESULT_COLORS.noorder },
              { label: 'Missed', value: me?.missed ?? 0, color: RESULT_COLORS.missed },
            ]} />
        </View>

        <Text style={[styles.title, { color: colors.text }]}>Where Orders Were Taken</Text>
        <View style={card}>
          <Ring center={String(me?.orders ?? 0)} sub="orders"
            items={[
              { label: 'At shop', value: me?.atShopOrders ?? 0, color: PLACE_COLORS.atshop },
              { label: 'Away from shop', value: me?.awayOrders ?? 0, color: PLACE_COLORS.away },
              { label: 'Phone order', value: me?.phoneOrders ?? 0, color: PLACE_COLORS.phone },
              { label: 'No GPS', value: Math.max(0, (me?.orders ?? 0) - (me?.atShopOrders ?? 0) - (me?.awayOrders ?? 0) - (me?.phoneOrders ?? 0)), color: PLACE_COLORS.nogps },
            ]} />
        </View>

        {topProducts.length > 0 && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Top Products</Text>
            <View style={card}>
              {topProducts.map((p) => (
                <ShareBar key={p.name} label={p.name} sub={`${+p.qty.toFixed(2)} ${p.unit}`.trim()} value={p.value} max={topProducts[0].value} color={colors.brand} />
              ))}
            </View>
          </>
        )}

        {topParties.length > 0 && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Top Parties</Text>
            <View style={card}>
              {topParties.map((p) => (
                <ShareBar key={p.name} label={p.name} sub={`${p.orders} order${p.orders > 1 ? 's' : ''}${p.city ? ` · ${p.city}` : ''}`} value={p.value} max={topParties[0].value} color="#0ea5e9" />
              ))}
            </View>
          </>
        )}

        <Text style={[styles.title, { color: colors.text }]}>Orders & Visits</Text>
        {list.length === 0 && (
          <View style={card}><Text style={[styles.empty, { color: colors.subText }]}>{loading ? 'Loading…' : 'No orders or visits in this period.'}</Text></View>
        )}
        {list.map((e) => {
          const pl = PLACE[e.location];
          const isOrder = e.result === 'order';
          const isParty = e.result === 'partyorder';
          return (
            <Pressable key={e.key} disabled={!e.orderid} onPress={() => navigation.navigate('OrderDetail', { orderId: e.orderid })}
              style={[card, styles.entry]}>
              <View style={[styles.bar, { backgroundColor: isOrder ? RESULT_COLORS.order : isParty ? '#0ea5e9' : RESULT_COLORS.noorder }]} />
              <View style={{ flex: 1 }}>
                <View style={styles.entryTop}>
                  <Text style={[styles.party, { color: colors.text }]} numberOfLines={1}>{e.partyname}</Text>
                  <Text style={[styles.amount, { color: isOrder ? colors.text : isParty ? '#0ea5e9' : RESULT_COLORS.noorder }]}>{isOrder || isParty ? inr0(e.amount) : 'No order'}</Text>
                </View>
                <Text style={[styles.meta, { color: colors.subText }]} numberOfLines={1}>
                  {`${e.date.slice(8, 10)}/${e.date.slice(5, 7)}${e.time ? ' ' + new Date(e.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}${e.orderNo ? ` · ${e.orderNo}` : ''}${isOrder ? ` · ${e.items} item${e.items > 1 ? 's' : ''}` : e.reason ? ` · ${e.reason}${isParty ? ' (not in your sales)' : ''}` : ''}`}
                </Text>
                {isOrder && (productsOf.get(e.orderid) || []).map((t) => (
                  <Text key={t} style={[styles.product, { color: colors.text }]} numberOfLines={1}>{`• ${t}`}</Text>
                ))}
                {!!pl && (
                  <View style={styles.place}>
                    <Icon name={pl.icon} size={12} color={pl.color} />
                    <Text style={[styles.placeText, { color: pl.color }]}>{pl.label + dist(e.distanceM)}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
        {activity.length > list.length && (
          <Pressable onPress={() => setShowAll(true)} style={styles.more}>
            <Text style={[styles.moreText, { color: colors.brand }]}>{`Show all ${activity.length}`}</Text>
          </Pressable>
        )}
      </ScrollView>
      <DateRangeSheet visible={sheetOpen} value={range} noAllTime onClose={() => setSheetOpen(false)}
        onApply={(v) => { if (v.from && v.to) { setRange(v); setShowAll(false); } }} />
    </View>
  );
}

function Row({ label, value, color }: { label: string; value: string; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: colors.subText }]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.rowValue, { color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll:    { paddingHorizontal: 18, paddingBottom: 60 },
  periodRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  periodCaption: { fontSize: 13, fontFamily: FONTS.regular },
  dateBtn:       { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  dateBtnText:   { fontSize: 13, fontFamily: FONTS.semiBold },
  grid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  kpi:       { width: '31%', flexGrow: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 10 },
  kpiLabel:  { fontSize: 10.5, fontFamily: FONTS.regular },
  kpiValue:  { fontSize: 16, fontFamily: FONTS.bold, marginTop: 3 },
  kpiSub:    { fontSize: 9.5, fontFamily: FONTS.regular, marginTop: 2 },
  title:     { fontSize: 15, fontFamily: FONTS.bold, marginTop: 20, marginBottom: 10 },
  card: {
    borderRadius: 16, borderWidth: 1, padding: 12,
    shadowColor: COLORS.light.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  row:       { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  rowLabel:  { flex: 1, fontSize: 12, fontFamily: FONTS.regular },
  rowValue:  { fontSize: 13, fontFamily: FONTS.bold },
  empty:     { fontSize: 13, fontFamily: FONTS.regular, textAlign: 'center', paddingVertical: 10, flex: 1 },
  entry:     { flexDirection: 'row', gap: 10, marginBottom: 10, paddingLeft: 0, overflow: 'hidden' },
  bar:       { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  entryTop:  { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  party:     { flex: 1, fontSize: 13.5, fontFamily: FONTS.bold },
  amount:    { fontSize: 13.5, fontFamily: FONTS.bold },
  meta:      { fontSize: 11.5, fontFamily: FONTS.regular, marginTop: 3 },
  product:   { fontSize: 12, fontFamily: FONTS.regular, marginTop: 3 },
  place:     { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  placeText: { fontSize: 11.5, fontFamily: FONTS.semiBold },
  more:      { alignItems: 'center', paddingVertical: 10 },
  moreText:  { fontSize: 13, fontFamily: FONTS.semiBold },
});
