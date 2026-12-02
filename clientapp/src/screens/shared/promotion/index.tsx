import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, StatusBar, TextInput, FlatList, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQuery } from '@apollo/client/react';
import { useSelector } from 'react-redux';
import { FONTS, useTheme } from '../../../config';
import { BackHeader } from '../../../components';
import { GET_ACCOUNTS, GET_ADMIN_SETTINGS } from '../../../apollo/queries/accounts';
import { GET_MY_PROMOTIONS, ADD_PROMOTION, GET_PROMOTION_PRODUCTS } from '../../../apollo/queries/promotion';
import { offline } from '../../../apollo/client';
import { localYMD } from '../../../utils/geo';
import type { RootState } from '../../../store/rootreducer';

const inr = (n: number) => `₹${(Math.round((n || 0) * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
  return m ? `${m[3]}-${m[2]}-${m[1]}` : d || '';
};
const rateOf = (v: any) => Number(v?.unitprices?.[0]?.salesrate) || 0;

/** Drawer → Promotions (salesman / staff): products given to a store to try. */
export default function Promotions() {
  const { colors, isDark } = useTheme();
  const adminid = useSelector((s: RootState) => s.tenant.adminId) ?? '';
  const user = useSelector((s: RootState) => s.auth.user);
  const [tab, setTab] = useState<'mine' | 'new'>('mine');
  const [partySearch, setPartySearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [party, setParty] = useState<any>(null);
  const [storename, setStorename] = useState('');
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});

  const mine = useQuery(GET_MY_PROMOTIONS, { skip: !adminid, fetchPolicy: 'cache-and-network' });
  useFocusEffect(useCallback(() => { mine.refetch?.(); }, [mine.refetch]));
  const { data: settingsData } = useQuery(GET_ADMIN_SETTINGS, { variables: { adminid }, skip: !adminid, fetchPolicy: 'cache-and-network' });
  const st = (settingsData as any)?.getAdminSettings;
  const salesman = (user?.role || '').toLowerCase() === 'salesman';
  const { data: partyData } = useQuery(GET_ACCOUNTS, {
    variables: { admin: adminid, ...(salesman ? { salesmanid: user?.id } : {}) },
    skip: !adminid || tab !== 'new',
    fetchPolicy: 'cache-and-network',
  });
  const { data: prodData, loading: prodLoading } = useQuery(GET_PROMOTION_PRODUCTS, {
    variables: { filter: { adminid, status: true, allMyBranches: true } },
    skip: !adminid || tab !== 'new',
    fetchPolicy: 'cache-and-network',
  });
  const [addPromotion, { loading: saving }] = useMutation(ADD_PROMOTION);

  // One row per product variant, so a variant can be given on its own.
  const rows = useMemo(() => {
    const term = itemSearch.trim().toLowerCase();
    const out: any[] = [];
    for (const p of (prodData as any)?.getProductServices ?? []) {
      if (p.cansell === false) continue; // raw material is for production, not given out
      for (const v of p.productvariants ?? []) {
        const label = v.name && v.name !== p.name ? `${p.name} (${v.name})` : p.name;
        if (!term || label.toLowerCase().includes(term)) out.push({ key: `${p.id}_${v.id}`, productid: p.id, variantid: v.id, label, stock: Number(v.currentstock) || 0, rate: rateOf(v) });
      }
    }
    return out.slice(0, term ? 200 : 60);
  }, [prodData, itemSearch]);
  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);
  const parties = useMemo(() => {
    const term = partySearch.trim().toLowerCase();
    return ((partyData as any)?.getAccounts ?? []).filter((a: any) => !term || `${a.name} ${a.mobile} ${a.city}`.toLowerCase().includes(term)).slice(0, 30);
  }, [partyData, partySearch]);
  const picked = Object.entries(qty).filter(([, q]) => q > 0);
  const total = picked.reduce((t, [k, q]) => t + q * (byKey.get(k)?.rate || 0), 0);
  const deducts = st?.promotionDeductStock === true;

  const step = (key: string, d: number, max?: number) =>
    setQty((m) => {
      const next = Math.max(0, (m[key] || 0) + d);
      return { ...m, [key]: deducts && max !== undefined ? Math.min(next, max) : next };
    });

  const save = async () => {
    if (!offline.getState().online) return Alert.alert('No internet', 'Promotions need an internet connection. Please try again when you are online.');
    if (!party && !storename.trim()) return Alert.alert('Store', 'Pick the party or type the store name.');
    const items = picked.map(([k, q]) => {
      const [productid, variantid] = k.split('_');
      return { productid, variantid, quantity: q, rate: byKey.get(k)?.rate ?? null };
    });
    if (!items.length) return Alert.alert('Products', 'Add at least one product.');
    try {
      await addPromotion({
        variables: { input: { promotiondate: localYMD(), partyid: party?.id || null, storename: storename.trim(), notes: notes.trim(), items, clientRequestId: `promo-${user?.id}-${Date.now()}` } },
      });
      setQty({}); setParty(null); setStorename(''); setNotes('');
      setTab('mine');
      mine.refetch?.();
      Alert.alert('Saved', 'Promotion saved.');
    } catch (e: any) {
      Alert.alert('Could not save', e?.message || 'Please try again.');
    }
  };

  const Seg = ({ id, label }: { id: 'mine' | 'new'; label: string }) => (
    <Pressable style={[styles.segBtn, tab === id && { backgroundColor: colors.brand }]} onPress={() => setTab(id)}>
      <Text style={[styles.segText, { color: tab === id ? colors.onBrand : colors.text }]}>{label}</Text>
    </Pressable>
  );
  const list: any[] = (mine.data as any)?.getPromotionsPage?.items ?? [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />
      <BackHeader label="Promotions" />
      <View style={styles.body}>
        <View style={[styles.seg, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}>
          <Seg id="mine" label="My Promotions" />
          <Seg id="new" label="New Promotion" />
        </View>

        {tab === 'mine' ? (
          <FlatList
            data={list}
            keyExtractor={(p) => p.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={mine.loading ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.brand} /> : (
              <View style={styles.empty}>
                <Icon name="bullhorn-outline" size={36} color={colors.subText} />
                <Text style={[styles.muted, { color: colors.subText }]}>No promotions yet.</Text>
              </View>
            )}
            renderItem={({ item: p }) => (
              <View style={[styles.card, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.title, { color: colors.text }]}>{p.partyid?.name || p.storename || '-'}</Text>
                  <Text style={[styles.amount, { color: colors.text }]}>{inr(p.totalamount)}</Text>
                </View>
                <Text style={[styles.muted, { color: colors.subText }]}>
                  {fmtDate(p.promotiondate)} · {(p.items || []).map((l: any) => `${l.productid?.name || ''} × ${l.quantity}`).join(', ')}
                </Text>
              </View>
            )}
          />
        ) : (
          <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
            <Text style={[styles.label, { color: colors.text }]}>Store</Text>
            {party ? (
              <Pressable onPress={() => setParty(null)} style={[styles.card, styles.rowBetween, { backgroundColor: colors.cardGlass, borderColor: colors.brand }]}>
                <Text style={[styles.party, { color: colors.text }]}>{[party.name, party.mobile, party.city].filter(Boolean).join(' - ')}</Text>
                <Icon name="close" size={18} color={colors.subText} />
              </Pressable>
            ) : (
              <>
                <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.cardGlass }]}>
                  <Icon name="magnify" size={16} color={colors.subText} />
                  <TextInput value={partySearch} onChangeText={setPartySearch} placeholder="Search party" placeholderTextColor={colors.subText} style={[styles.searchInput, { color: colors.text }]} />
                </View>
                {!!partySearch.trim() && parties.map((a: any) => (
                  <Pressable key={a.id} onPress={() => { setParty(a); setPartySearch(''); }} style={[styles.pick, { borderColor: colors.border }]}>
                    <Text style={[styles.party, { color: colors.text }]}>{[a.name, a.mobile, a.city].filter(Boolean).join(' - ')}</Text>
                  </Pressable>
                ))}
                <TextInput value={storename} onChangeText={setStorename} placeholder="Or type the store name" placeholderTextColor={colors.subText}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardGlass }]} />
              </>
            )}

            <Text style={[styles.label, { color: colors.text }]}>Products Given</Text>
            <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.cardGlass }]}>
              <Icon name="magnify" size={16} color={colors.subText} />
              <TextInput value={itemSearch} onChangeText={setItemSearch} placeholder="Search product" placeholderTextColor={colors.subText} style={[styles.searchInput, { color: colors.text }]} />
            </View>
            {prodLoading && !rows.length ? <ActivityIndicator style={{ marginTop: 16 }} color={colors.brand} /> : rows.map((r) => (
              <View key={r.key} style={[styles.card, styles.rowBetween, { backgroundColor: colors.cardGlass, borderColor: (qty[r.key] || 0) > 0 ? colors.brand : colors.border }]}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.party, { color: colors.text }]}>{r.label}</Text>
                  <Text style={[styles.muted, { color: colors.subText }]}>{inr(r.rate)}{deducts ? ` · Stock ${r.stock}` : ''}</Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable onPress={() => step(r.key, -1)} hitSlop={8}><Icon name="minus-circle-outline" size={24} color={colors.brand} /></Pressable>
                  <Text style={[styles.qty, { color: colors.text }]}>{qty[r.key] || 0}</Text>
                  <Pressable onPress={() => step(r.key, 1, r.stock)} hitSlop={8}><Icon name="plus-circle-outline" size={24} color={colors.brand} /></Pressable>
                </View>
              </View>
            ))}

            <Text style={[styles.label, { color: colors.text }]}>Notes</Text>
            <TextInput value={notes} onChangeText={setNotes} placeholder="e.g. tasting at counter, feedback" placeholderTextColor={colors.subText} multiline
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.cardGlass, minHeight: 60 }]} />

            <Pressable onPress={save} disabled={saving} style={[styles.saveBtn, { backgroundColor: colors.brand, opacity: saving ? 0.6 : 1 }]}>
              <Text style={[styles.saveText, { color: colors.onBrand }]}>{saving ? 'Saving…' : `Save Promotion · ${inr(total)}`}</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 18 },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, marginTop: 10 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 9 },
  segText: { fontSize: 13, fontFamily: FONTS.semiBold },
  list: { paddingBottom: 40, paddingTop: 4 },
  label: { fontSize: 13, fontFamily: FONTS.semiBold, marginTop: 16, marginBottom: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, marginTop: 6 },
  searchInput: { flex: 1, paddingVertical: 7, fontSize: 13, fontFamily: FONTS.regular },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8, fontSize: 13, fontFamily: FONTS.regular },
  pick: { borderBottomWidth: 1, paddingVertical: 9, paddingHorizontal: 4 },
  card: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, marginTop: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 14, fontFamily: FONTS.bold },
  amount: { fontSize: 14, fontFamily: FONTS.bold },
  party: { fontSize: 13, fontFamily: FONTS.medium },
  muted: { fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 60 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qty: { fontSize: 15, fontFamily: FONTS.bold, minWidth: 22, textAlign: 'center' },
  saveBtn: { marginTop: 20, borderRadius: 12, alignItems: 'center', paddingVertical: 12 },
  saveText: { fontSize: 14, fontFamily: FONTS.bold },
});
