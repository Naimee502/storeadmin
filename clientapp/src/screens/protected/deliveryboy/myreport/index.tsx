import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, StatusBar, RefreshControl, useWindowDimensions } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@apollo/client/react';
import { COLORS, FONTS, useTheme } from '../../../../config';
import { BackHeader, DateRangeSheet, presetRange, rangeLabel, type DateRange } from '../../../../components';
import { GET_DELIVERY_REPORT } from '../../../../apollo/queries/salesmanreport';
import { localYMD } from '../../../../utils/geo';
import { SalesTrendChart, Ring, inr0, PLACE_COLORS } from '../../salesman/myreport/charts';

// Delivery boy's own report: same server figures as the admin Delivery Boy Report.

const FROM_LINK: Record<string, DateRange['preset']> = { today: 'today', week: 'last7', month: 'thisMonth' };
const STATUS: Record<string, { label: string; color: string }> = {
  delivered: { label: 'Delivered', color: '#16a34a' },
  out:       { label: 'Out for delivery', color: '#0ea5e9' },
  pending:   { label: 'Pending', color: '#f59e0b' },
};
const PLACE: Record<string, { label: string; color: string; icon: string }> = {
  atshop: { label: 'Delivered at shop', color: PLACE_COLORS.atshop, icon: 'storefront-check-outline' },
  away:   { label: 'Away from shop', color: PLACE_COLORS.away, icon: 'map-marker-alert-outline' },
  noshop: { label: 'Shop location not saved', color: '#f59e0b', icon: 'map-marker-question-outline' },
  nogps:  { label: 'No GPS', color: PLACE_COLORS.nogps, icon: 'crosshairs-off' },
};
const dist = (m?: number | null) => (m == null ? '' : m >= 1000 ? ` · ${(m / 1000).toFixed(1)} km` : ` · ${Math.round(m)} m`);
const duration = (min?: number | null) => min == null ? '—' : min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h`;

export default function DeliveryMyReport() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { width } = useWindowDimensions();
  const [range, setRange] = useState<DateRange>(() => presetRange(FROM_LINK[route.params?.period] || 'thisMonth'));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const r = { from: range.from || localYMD(), to: range.to || localYMD() };

  const { data, loading, refetch } = useQuery(GET_DELIVERY_REPORT, {
    variables: { dateFrom: r.from, dateTo: r.to },
    fetchPolicy: 'cache-and-network',
  });
  useFocusEffect(useCallback(() => { refetch?.(); }, [refetch]));

  const rep: any = (data as any)?.getDeliveryReport;
  const me: any = rep?.rows?.[0];
  const entries: any[] = rep?.entries ?? [];
  const daily: any[] = useMemo(() => (rep?.daily ?? []).map((d: any) => ({ date: d.date, orderValue: d.deliveredValue, collections: d.collections })), [rep]);
  const lines: any[] = rep?.lines ?? [];
  const productsOf = useMemo(() => {
    const m = new Map<string, string[]>();
    lines.forEach((l) => m.set(l.orderid, [...(m.get(l.orderid) || []), `${l.productname} × ${+Number(l.qty).toFixed(2)} ${l.unitname || l.baseunitname || ''}`.trim()]));
    return m;
  }, [lines]);

  const card = [styles.card, { backgroundColor: colors.cardGlass, borderColor: colors.border }];
  const open = (me?.out ?? 0) + (me?.pending ?? 0);
  const kpis = [
    { l: 'Delivered', v: String(me?.delivered ?? 0), s: 'Bills', c: '#16a34a' },
    { l: 'Delivered Value', v: inr0(me?.deliveredValue ?? 0), s: 'With GST', c: colors.brand },
    { l: 'Not Delivered', v: String(open), s: `${inr0(me?.openValue ?? 0)} pending`, c: open ? '#f59e0b' : colors.text },
    { l: 'Collection', v: inr0(me?.collections ?? 0), s: 'Received', c: '#16a34a' },
    { l: 'Avg Time', v: me?.delivered ? duration(me.avgMinutes) : '—', s: 'Hand-over to delivered', c: colors.text },
    { l: 'Distance', v: `${(me?.km ?? 0).toFixed(1)} km`, s: `${me?.workingDays ?? 0} working days`, c: colors.text },
  ];
  const list = showAll ? entries : entries.slice(0, 15);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />
      <BackHeader label="My Report" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!rep} onRefresh={() => refetch?.()} />}>

        <View style={styles.periodRow}>
          <Text style={[styles.periodCaption, { color: colors.subText }]}>Period</Text>
          <Pressable onPress={() => setSheetOpen(true)} style={[styles.dateBtn, { backgroundColor: colors.brandSoft, borderColor: colors.brand }]}>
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

        {daily.length > 1 && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Daily Deliveries</Text>
            <View style={card}><SalesTrendChart daily={daily} width={width - 36 - 24} barLabel="Delivered value" /></View>
          </>
        )}

        <Text style={[styles.title, { color: colors.text }]}>Bills</Text>
        <View style={card}>
          <Ring center={String((me?.delivered ?? 0) + open)} sub="bills"
            items={[
              { label: 'Delivered', value: me?.delivered ?? 0, color: STATUS.delivered.color },
              { label: 'Out for delivery', value: me?.out ?? 0, color: STATUS.out.color },
              { label: 'Pending', value: me?.pending ?? 0, color: STATUS.pending.color },
            ]} />
        </View>

        <Text style={[styles.title, { color: colors.text }]}>Where Bills Were Delivered</Text>
        <View style={card}>
          <Ring center={String(me?.delivered ?? 0)} sub="delivered"
            items={[
              { label: 'At shop', value: me?.atShop ?? 0, color: PLACE_COLORS.atshop },
              { label: 'Away from shop', value: me?.away ?? 0, color: PLACE_COLORS.away },
              { label: 'No GPS', value: Math.max(0, (me?.delivered ?? 0) - (me?.atShop ?? 0) - (me?.away ?? 0)), color: PLACE_COLORS.nogps },
            ]} />
        </View>

        <Text style={[styles.title, { color: colors.text }]}>My Deliveries</Text>
        {list.length === 0 && (
          <View style={card}><Text style={[styles.empty, { color: colors.subText }]}>{loading ? 'Loading…' : 'No deliveries in this period.'}</Text></View>
        )}
        {list.map((e) => {
          const st = STATUS[e.status];
          const pl = PLACE[e.location];
          return (
            <Pressable key={e.key} onPress={() => navigation.navigate('OrderDetail', { invoiceId: e.invoiceid })} style={[card, styles.entry]}>
              <View style={[styles.bar, { backgroundColor: st?.color }]} />
              <View style={{ flex: 1 }}>
                <View style={styles.entryTop}>
                  <Text style={[styles.party, { color: colors.text }]} numberOfLines={1}>{e.partyname}</Text>
                  <Text style={[styles.amount, { color: colors.text }]}>{inr0(e.amount)}</Text>
                </View>
                <Text style={[styles.meta, { color: colors.subText }]} numberOfLines={1}>
                  {`${e.invoiceNo || ''}${e.partycity ? ` · ${e.partycity}` : ''}${e.paymenttype ? ` · ${String(e.paymenttype).toUpperCase()}` : ''}`}
                </Text>
                {(productsOf.get(e.invoiceid) || []).map((t) => (
                  <Text key={t} style={[styles.product, { color: colors.text }]} numberOfLines={1}>{`• ${t}`}</Text>
                ))}
                <View style={styles.place}>
                  <Text style={[styles.status, { color: st?.color }]}>{st?.label}</Text>
                  {e.status === 'delivered' && (
                    <Text style={[styles.meta, { color: colors.subText, marginTop: 0 }]}>
                      {` · ${new Date(e.deliveredAt).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · took ${duration(e.minutes)}`}
                    </Text>
                  )}
                </View>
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
        {entries.length > list.length && (
          <Pressable onPress={() => setShowAll(true)} style={styles.more}>
            <Text style={[styles.moreText, { color: colors.brand }]}>{`Show all ${entries.length}`}</Text>
          </Pressable>
        )}
      </ScrollView>
      <DateRangeSheet visible={sheetOpen} value={range} noAllTime onClose={() => setSheetOpen(false)}
        onApply={(v) => { if (v.from && v.to) { setRange(v); setShowAll(false); } }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1 },
  scroll:        { paddingHorizontal: 18, paddingBottom: 60 },
  periodRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  periodCaption: { fontSize: 13, fontFamily: FONTS.regular },
  dateBtn:       { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  dateBtnText:   { fontSize: 13, fontFamily: FONTS.semiBold },
  grid:          { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  kpi:           { width: '31%', flexGrow: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 10 },
  kpiLabel:      { fontSize: 10.5, fontFamily: FONTS.regular },
  kpiValue:      { fontSize: 16, fontFamily: FONTS.bold, marginTop: 3 },
  kpiSub:        { fontSize: 9.5, fontFamily: FONTS.regular, marginTop: 2 },
  title:         { fontSize: 15, fontFamily: FONTS.bold, marginTop: 20, marginBottom: 10 },
  card: {
    borderRadius: 16, borderWidth: 1, padding: 12,
    shadowColor: COLORS.light.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  empty:     { fontSize: 13, fontFamily: FONTS.regular, textAlign: 'center', paddingVertical: 10, flex: 1 },
  entry:     { flexDirection: 'row', gap: 10, marginBottom: 10, paddingLeft: 0, overflow: 'hidden' },
  bar:       { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  entryTop:  { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  party:     { flex: 1, fontSize: 13.5, fontFamily: FONTS.bold },
  amount:    { fontSize: 13.5, fontFamily: FONTS.bold },
  meta:      { fontSize: 11.5, fontFamily: FONTS.regular, marginTop: 3 },
  product:   { fontSize: 12, fontFamily: FONTS.regular, marginTop: 3 },
  status:    { fontSize: 11.5, fontFamily: FONTS.semiBold },
  place:     { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5, flexWrap: 'wrap' },
  placeText: { fontSize: 11.5, fontFamily: FONTS.semiBold },
  more:      { alignItems: 'center', paddingVertical: 10 },
  moreText:  { fontSize: 13, fontFamily: FONTS.semiBold },
});
