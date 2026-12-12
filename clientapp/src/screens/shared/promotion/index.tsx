import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, StatusBar, TextInput, FlatList, ScrollView, ActivityIndicator, Alert, Modal,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery } from '@apollo/client/react';
import { useSelector } from 'react-redux';
import { FONTS, useTheme, stateOptions, TYPE_GROUP_MAP } from '../../../config';
import { BackHeader } from '../../../components';
import { GET_ACCOUNTS, GET_ADMIN_SETTINGS, GET_ACCOUNT_GROUPS } from '../../../apollo/queries/accounts';
import { ADD_ACCOUNT } from '../../../apollo/mutations/accounts';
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

const partyLine = (a: any) => [a.mobile, a.city].filter(Boolean).join(' · ');
const initialsOf = (n?: string) =>
  (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const Avatar = ({ name, size = 40 }: { name?: string; size?: number }) => {
  const { colors } = useTheme();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.brandSoft }]}>
      <Text style={[styles.avatarText, { color: colors.brand, fontSize: size * 0.36 }]}>{initialsOf(name)}</Text>
    </View>
  );
};

/** Party picker sheet: search the list, or add a new customer (name, mobile, email, state) as on the web. */
function PartyPicker({ visible, addFirst, selectedId, onClose, onPick, accounts, refetchVars }: {
  visible: boolean; addFirst?: boolean; selectedId?: string; onClose: () => void; onPick: (a: any) => void; accounts: any[]; refetchVars: any;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const adminid = useSelector((s: RootState) => s.tenant.adminId) ?? '';
  const branchid = useSelector((s: RootState) => s.tenant.branchId) ?? '';
  const user = useSelector((s: RootState) => s.auth.user);
  const [mode, setMode] = useState<'list' | 'add' | 'state'>('list');
  const [term, setTerm] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [stateV, setStateV] = useState('gujarat');
  const [stateTerm, setStateTerm] = useState('');
  const [errors, setErrors] = useState<{ name?: string; mobile?: string }>({});
  const { data: groupData } = useQuery(GET_ACCOUNT_GROUPS, { variables: { adminId: adminid }, skip: !adminid || !visible });
  const [addAccount, { loading: adding }] = useMutation(ADD_ACCOUNT);

  const list = useMemo(() => {
    const t = term.trim().toLowerCase();
    return accounts.filter((a: any) => !t || `${a.name} ${a.mobile} ${a.city}`.toLowerCase().includes(t));
  }, [accounts, term]);
  const states = useMemo(() => {
    const t = stateTerm.trim().toLowerCase();
    return stateOptions.filter((o) => !t || o.label.toLowerCase().includes(t));
  }, [stateTerm]);

  const resetForm = (seed = '') => {
    // Carry what was typed in search into the form.
    if (/^\d+$/.test(seed)) { setMobile(seed.slice(0, 10)); setName(''); } else { setName(seed); setMobile(''); }
    setEmail(''); setStateV('gujarat'); setErrors({});
  };
  const close = () => { setMode('list'); setTerm(''); setErrors({}); onClose(); };
  const back = () => setMode(mode === 'state' ? 'add' : 'list');
  const openAdd = () => { resetForm(term.trim()); setMode('add'); };
  // The "+" beside the field opens straight on the new-customer form.
  useEffect(() => {
    if (visible && addFirst) { resetForm(); setMode('add'); }
  }, [visible, addFirst]);

  const saveCustomer = async () => {
    const err: { name?: string; mobile?: string } = {};
    if (!name.trim()) err.name = 'Customer name is required';
    if (!/^\d{10}$/.test(mobile.trim())) err.mobile = 'Enter a valid 10-digit mobile number';
    setErrors(err);
    if (Object.keys(err).length) return;
    if (!offline.getState().online) return Alert.alert('No internet', 'Adding a customer needs an internet connection.');
    // Customer ledger group, matched the same way as Create Party.
    const groups: any[] = (groupData as any)?.getAccountGroups ?? [];
    const rule = TYPE_GROUP_MAP.customer;
    const group = groups.find((g: any) => rule.names.some((n) => g.accountgroupname.toLowerCase().includes(n)))
      || groups.find((g: any) => g.category === rule.category);
    if (!group) return Alert.alert('Account group missing', 'Create a Sundry Debtors account group in the admin panel first.');
    try {
      const res = await addAccount({
        variables: {
          input: {
            name: name.trim(), type: 'customer', accountgroupid: group.id, mobile: mobile.trim(),
            email: email.trim() || null, state: stateV, country: 'India', region: 'default',
            openingbalance: 0, openingbalancetype: 'debit', salesmanid: user?.id || null,
            admin: adminid, branchid: branchid || null, status: true,
          },
        },
        refetchQueries: [{ query: GET_ACCOUNTS, variables: refetchVars }],
      });
      const a = (res.data as any)?.addAccount;
      if (a) { onPick(a); close(); }
    } catch (e: any) {
      Alert.alert('Could not add customer', e?.message || 'Please try again.');
    }
  };

  const searchBox = (value: string, onChange: (v: string) => void, placeholder: string) => (
    <View style={[styles.sheetSearch, { backgroundColor: colors.softSurface }]}>
      <Icon name="magnify" size={20} color={colors.subText} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.subText}
        style={[styles.sheetSearchInput, { color: colors.text }]} returnKeyType="search" />
      {value ? <Pressable onPress={() => onChange('')} hitSlop={8}><Icon name="close-circle" size={18} color={colors.subText} /></Pressable> : null}
    </View>
  );

  const field = (label: string, icon: string, value: string, onChange: (v: string) => void, opts: any = {}) => (
    <View style={styles.formField}>
      <Text style={[styles.formLabel, { color: colors.text }]}>
        {label}{opts.required ? <Text style={{ color: colors.error }}> *</Text> : null}
      </Text>
      <View style={[styles.formInput, { backgroundColor: colors.raisedSurface, borderColor: opts.error ? colors.error : colors.border }]}>
        <Icon name={icon} size={18} color={colors.subText} />
        {opts.prefix ? <Text style={[styles.prefix, { color: colors.text, borderRightColor: colors.border }]}>{opts.prefix}</Text> : null}
        <TextInput value={value} onChangeText={onChange} placeholderTextColor={colors.subText}
          style={[styles.formText, { color: colors.text }]} {...opts.input} />
      </View>
      {opts.error ? <Text style={[styles.error, { color: colors.error }]}>{opts.error}</Text> : null}
    </View>
  );

  const title = mode === 'list' ? 'Select Party' : mode === 'add' ? 'New Customer' : 'Select State';
  const subtitle = mode === 'list' ? `${accounts.length} ${accounts.length === 1 ? 'party' : 'parties'}`
    : mode === 'add' ? 'Added to your parties and picked for this promotion' : 'Customer state';

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="slide" onRequestClose={mode === 'list' ? close : back}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.modalOverlay }]} onPress={close} />
        <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + 16 }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.sheetHead}>
            {mode !== 'list' ? (
              <Pressable onPress={back} hitSlop={8} style={[styles.iconBtn, { backgroundColor: colors.softSurface }]}>
                <Icon name="arrow-left" size={20} color={colors.text} />
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{title}</Text>
              <Text style={[styles.sheetSub, { color: colors.subText }]}>{subtitle}</Text>
            </View>
            <Pressable onPress={close} hitSlop={8} style={[styles.iconBtn, { backgroundColor: colors.softSurface }]}>
              <Icon name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          {mode === 'list' && (
            <>
              {searchBox(term, setTerm, 'Search name, mobile or city')}
              <FlatList
                data={list}
                keyExtractor={(a) => a.id}
                keyboardShouldPersistTaps="handled"
                style={styles.sheetList}
                ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
                ListEmptyComponent={(
                  <View style={styles.sheetEmpty}>
                    <Icon name="account-search-outline" size={36} color={colors.subText} />
                    <Text style={[styles.party, { color: colors.text }]}>No party found</Text>
                    <Text style={[styles.muted, { color: colors.subText }]}>Add it as a new customer below.</Text>
                  </View>
                )}
                renderItem={({ item: a }) => {
                  const on = a.id === selectedId;
                  return (
                    <Pressable onPress={() => { onPick(a); close(); }}
                      style={({ pressed }) => [styles.partyRow, (pressed || on) && { backgroundColor: colors.brandSoft }]}>
                      <Avatar name={a.name} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.partyName, { color: colors.text }]} numberOfLines={1}>{a.name}</Text>
                        {partyLine(a) ? <Text style={[styles.muted, { color: colors.subText }]} numberOfLines={1}>{partyLine(a)}</Text> : null}
                      </View>
                      {on ? <Icon name="check-circle" size={22} color={colors.brand} /> : <Icon name="chevron-right" size={20} color={colors.placeholder} />}
                    </Pressable>
                  );
                }}
              />
              <Pressable onPress={openAdd} style={[styles.primaryBtn, { backgroundColor: colors.brand }]}>
                <Icon name="account-plus-outline" size={20} color={colors.onBrand} />
                <Text style={[styles.primaryText, { color: colors.onBrand }]}>Add New Party</Text>
              </Pressable>
            </>
          )}

          {mode === 'add' && (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.sheetList} contentContainerStyle={{ paddingBottom: 8 }}>
              {field('Customer Name', 'account-outline', name, setName, { required: true, error: errors.name, input: { placeholder: 'Enter name', autoCapitalize: 'words' } })}
              {field('Mobile', 'phone-outline', mobile, (v) => setMobile(v.replace(/\D/g, '')), { required: true, prefix: '+91', error: errors.mobile, input: { placeholder: '10-digit number', keyboardType: 'phone-pad', maxLength: 10 } })}
              {field('Email', 'email-outline', email, setEmail, { input: { placeholder: 'Optional', keyboardType: 'email-address', autoCapitalize: 'none' } })}
              <View style={styles.formField}>
                <Text style={[styles.formLabel, { color: colors.text }]}>State</Text>
                <Pressable onPress={() => { setStateTerm(''); setMode('state'); }} style={[styles.formInput, { backgroundColor: colors.raisedSurface, borderColor: colors.border }]}>
                  <Icon name="map-marker-outline" size={18} color={colors.subText} />
                  <Text style={[styles.formText, { color: colors.text }]}>{stateOptions.find((o) => o.value === stateV)?.label || 'Select state'}</Text>
                  <Icon name="chevron-down" size={20} color={colors.subText} />
                </Pressable>
              </View>
            </ScrollView>
          )}
          {mode === 'add' && (
            <View style={styles.btnRow}>
              <Pressable onPress={() => setMode('list')} style={[styles.secondaryBtn, { borderColor: colors.border }]}>
                <Text style={[styles.primaryText, { color: colors.text }]}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveCustomer} disabled={adding} style={[styles.primaryBtn, styles.flexBtn, { backgroundColor: colors.brand, opacity: adding ? 0.6 : 1 }]}>
                {adding ? <ActivityIndicator color={colors.onBrand} /> : <Icon name="check" size={20} color={colors.onBrand} />}
                <Text style={[styles.primaryText, { color: colors.onBrand }]}>{adding ? 'Saving…' : 'Save Customer'}</Text>
              </Pressable>
            </View>
          )}

          {mode === 'state' && (
            <>
              {searchBox(stateTerm, setStateTerm, 'Search state')}
              <FlatList
                data={states}
                keyExtractor={(o) => o.value}
                keyboardShouldPersistTaps="handled"
                style={styles.sheetList}
                ItemSeparatorComponent={() => <View style={[styles.sep, styles.sepFull, { backgroundColor: colors.border }]} />}
                renderItem={({ item: o }) => (
                  <Pressable onPress={() => { setStateV(o.value); setMode('add'); }}
                    style={({ pressed }) => [styles.stateRow, (pressed || o.value === stateV) && { backgroundColor: colors.brandSoft }]}>
                    <Text style={[styles.partyName, { color: colors.text, fontFamily: o.value === stateV ? FONTS.semiBold : FONTS.regular }]}>{o.label}</Text>
                    {o.value === stateV ? <Icon name="check" size={20} color={colors.brand} /> : null}
                  </Pressable>
                )}
              />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Drawer → Promotions (salesman / staff): products given to a store to try. */
export default function Promotions() {
  const { colors, isDark } = useTheme();
  const adminid = useSelector((s: RootState) => s.tenant.adminId) ?? '';
  const user = useSelector((s: RootState) => s.auth.user);
  const [tab, setTab] = useState<'mine' | 'new'>('mine');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addFirst, setAddFirst] = useState(false);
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
  const partyVars = { admin: adminid, ...(salesman ? { salesmanid: user?.id } : {}) };
  const { data: partyData } = useQuery(GET_ACCOUNTS, {
    variables: partyVars,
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
  const parties: any[] = (partyData as any)?.getAccounts ?? [];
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
            <Text style={[styles.label, { color: colors.text }]}>Party (Store)</Text>
            <View style={styles.selectRow}>
              <Pressable onPress={() => { setAddFirst(false); setPickerOpen(true); }}
                style={[styles.select, { backgroundColor: colors.raisedSurface, borderColor: party ? colors.brand : colors.border }]}>
                {party ? <Avatar name={party.name} size={36} /> : (
                  <View style={[styles.selectIcon, { backgroundColor: colors.softSurface }]}>
                    <Icon name="account-search-outline" size={20} color={colors.subText} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.partyName, { color: party ? colors.text : colors.subText }]} numberOfLines={1}>{party ? party.name : 'Select party'}</Text>
                  {party && partyLine(party) ? <Text style={[styles.muted, { color: colors.subText }]} numberOfLines={1}>{partyLine(party)}</Text> : null}
                </View>
                {party ? (
                  <Pressable onPress={() => setParty(null)} hitSlop={10}><Icon name="close-circle" size={20} color={colors.subText} /></Pressable>
                ) : <Icon name="chevron-down" size={22} color={colors.subText} />}
              </Pressable>
              <Pressable onPress={() => { setAddFirst(true); setPickerOpen(true); }} accessibilityLabel="Add new party"
                style={[styles.addBtn, { backgroundColor: colors.brandSoft, borderColor: colors.brand }]}>
                <Icon name="account-plus-outline" size={22} color={colors.brand} />
              </Pressable>
            </View>
            {!party && (
              <>
                <View style={styles.orRow}>
                  <View style={[styles.orLine, { backgroundColor: colors.border }]} />
                  <Text style={[styles.orText, { color: colors.subText }]}>OR</Text>
                  <View style={[styles.orLine, { backgroundColor: colors.border }]} />
                </View>
                <View style={[styles.formInput, { backgroundColor: colors.raisedSurface, borderColor: colors.border }]}>
                  <Icon name="storefront-outline" size={18} color={colors.subText} />
                  <TextInput value={storename} onChangeText={setStorename} placeholder="Store name (if not a party)" placeholderTextColor={colors.subText}
                    style={[styles.formText, { color: colors.text }]} />
                </View>
              </>
            )}
            <PartyPicker visible={pickerOpen} addFirst={addFirst} selectedId={party?.id} onClose={() => setPickerOpen(false)} onPick={(a) => { setParty(a); setStorename(''); }} accounts={parties} refetchVars={partyVars} />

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
  selectRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  select: { flex: 1, height: 56, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10 },
  selectIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  addBtn: { width: 56, height: 56, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, marginBottom: 4 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  orText: { fontSize: 11, fontFamily: FONTS.semiBold, letterSpacing: 1 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: FONTS.bold },
  partyName: { fontSize: 14, fontFamily: FONTS.semiBold },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontFamily: FONTS.bold },
  sheetSub: { fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sheetSearch: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 12, paddingHorizontal: 12 },
  sheetSearchInput: { flex: 1, fontSize: 14, fontFamily: FONTS.regular, paddingVertical: 0 },
  sheetList: { flexGrow: 0, flexShrink: 1, marginTop: 8 },
  sheetEmpty: { alignItems: 'center', gap: 6, paddingVertical: 36 },
  partyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12 },
  stateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, paddingHorizontal: 8, borderRadius: 10 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 60 },
  sepFull: { marginLeft: 8 },
  primaryBtn: { height: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12 },
  primaryText: { fontSize: 15, fontFamily: FONTS.semiBold },
  secondaryBtn: { flex: 1, height: 50, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  flexBtn: { flex: 1.4 },
  btnRow: { flexDirection: 'row', gap: 10 },
  formField: { marginTop: 14 },
  formLabel: { fontSize: 13, fontFamily: FONTS.semiBold, marginBottom: 6 },
  formInput: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  formText: { flex: 1, fontSize: 14, fontFamily: FONTS.regular, paddingVertical: 0 },
  prefix: { fontSize: 14, fontFamily: FONTS.medium, paddingRight: 10, borderRightWidth: 1 },
  error: { fontSize: 11, marginTop: 4, fontFamily: FONTS.regular },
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
