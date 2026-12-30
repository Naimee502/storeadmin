import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, StatusBar, Alert, TextInput } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useQuery, useMutation } from '@apollo/client/react';
import { useSelector } from 'react-redux';
import { FONTS, useTheme } from '../../../../config';
import { AppButton, AppTextInput, BackHeader, DynamicFlashList } from '../../../../components';
import { GET_ACCOUNTS } from '../../../../apollo/queries/accounts';
import { useSalesmanAllParties } from '../../../../apollo/hooks/adminsettings';
import { CREATE_SALES_ROUTE } from '../../../../apollo/mutations/staffaccounts';
import type { RootState } from '../../../../store/rootreducer';
import { isNamedEndUserChannel } from '../../../../utils';

// Same day keys the admin panel saves.
const DAYS = [
  { key: 'mon', label: 'Monday' }, { key: 'tue', label: 'Tuesday' }, { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' }, { key: 'fri', label: 'Friday' }, { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

export default function SalesmanAddRoute() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const adminid = useSelector((s: RootState) => s.tenant.adminId);
  const userId = useSelector((s: RootState) => s.auth.user?.id);

  const [routename, setRoutename] = useState('');
  const [description, setDescription] = useState('');
  const [plan, setPlan] = useState<Record<string, string[]>>({});
  const [activeDay, setActiveDay] = useState('');
  const [search, setSearch] = useState('');

  const { data, loading, refetch } = useQuery(GET_ACCOUNTS, {
    variables: { admin: adminid, salesmanid: userId, directOnly: true },
    skip: !adminid || !userId,
    fetchPolicy: 'cache-and-network',
  });
  const [createRoute, { loading: saving }] = useMutation(CREATE_SALES_ROUTE);

  // A party added from here shows up on return.
  useFocusEffect(useCallback(() => { if (adminid && userId) refetch().catch(() => undefined); }, [refetch, adminid, userId]));

  // Only parties this salesman added himself, unless salesmen share them; the server checks the same.
  const allParties = useSalesmanAllParties();
  const own = useMemo(
    () => (((data as any)?.getAccounts ?? []) as any[]).filter((a) =>
      (allParties || String(a.salesmanid?.id ?? a.salesmanid ?? '') === String(userId ?? '')) && !isNamedEndUserChannel(a.channel?.channelName)),
    [data, userId, allParties],
  );
  const shown = useMemo(() => {
    const t = search.trim().toLowerCase();
    return t ? own.filter((a) => String(a.name ?? '').toLowerCase().includes(t) || String(a.mobile ?? '').includes(t)) : own;
  }, [own, search]);

  const picked = plan[activeDay] ?? [];
  const activeLabel = DAYS.find((d) => d.key === activeDay)?.label ?? '';

  const openDay = (key: string) => {
    setPlan((p) => (p[key] ? p : { ...p, [key]: [] }));
    setActiveDay(key);
  };
  const removeDay = () => {
    const { [activeDay]: _, ...rest } = plan;
    setPlan(rest);
    setActiveDay(DAYS.find((d) => rest[d.key])?.key ?? '');
  };
  const toggle = (id: string) =>
    setPlan((p) => {
      const list = p[activeDay] ?? [];
      return { ...p, [activeDay]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
    });

  const handleSave = async () => {
    const days = DAYS.filter((d) => plan[d.key]).map((d) => d.key);
    if (!routename.trim()) { Alert.alert('Route name', 'Please enter a route name.'); return; }
    if (!days.length) { Alert.alert('Visit days', 'Please select at least one visit day.'); return; }
    try {
      await createRoute({
        variables: {
          input: {
            adminid,
            routename: routename.trim(),
            description: description.trim(),
            visitdays: days,
            salesmanid: userId,
            dayWiseAccounts: days.map((day, i) => ({ day, visitorder: i, accounts: plan[day] })),
          },
        },
      });
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save the route. Please try again.');
    }
  };

  const renderItem = ({ item: a }: { item: any }) => {
    const on = picked.includes(a.id);
    return (
      <Pressable
        style={[styles.row, { backgroundColor: colors.cardGlass, borderColor: on ? colors.brand : colors.border }]}
        onPress={() => toggle(a.id)}
      >
        <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={on ? colors.brand : colors.subText} />
        <View style={styles.flex}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{a.name}</Text>
          <Text style={[styles.meta, { color: colors.subText }]} numberOfLines={1}>
            {[a.mobile, a.city].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Pressable>
    );
  };

  const header = (
    <View>
      <AppTextInput label="Route Name" placeholder="e.g. Rajkot City Route" value={routename} onChangeText={setRoutename} />
      <AppTextInput label="Description / Notes" placeholder="Areas covered (optional)" value={description} onChangeText={setDescription} />

      <Text style={[styles.label, { color: colors.text }]}>Visit Days</Text>
      <View style={styles.chips}>
        {DAYS.map((d) => {
          const on = !!plan[d.key];
          const active = activeDay === d.key;
          return (
            <Pressable
              key={d.key}
              style={[styles.chip, {
                backgroundColor: active ? colors.brand : on ? colors.brandSoft : colors.raisedSurface,
                borderColor: on ? colors.brand : colors.border,
              }]}
              onPress={() => openDay(d.key)}
            >
              <Text style={[styles.chipText, { color: active ? colors.onBrand : on ? colors.brand : colors.subText }]}>
                {d.label.slice(0, 3)}{on ? ` (${plan[d.key].length})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!!activeDay && (
        <>
          <View style={styles.dayRow}>
            <Text style={[styles.label, styles.flex, { color: colors.text }]}>{activeLabel}: {picked.length} parties</Text>
            <Pressable onPress={removeDay} hitSlop={8}>
              <Text style={[styles.link, styles.danger]}>Remove day</Text>
            </Pressable>
            <Pressable onPress={() => navigation.navigate('SalesmanCreateParty')} hitSlop={8}>
              <Text style={[styles.link, { color: colors.brand }]}>+ New Party</Text>
            </Pressable>
          </View>
          <View style={[styles.search, { backgroundColor: colors.raisedSurface, borderColor: colors.border }]}>
            <Icon name="magnify" size={18} color={colors.subText} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search my parties..."
              placeholderTextColor={colors.subText}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
          </View>
        </>
      )}
    </View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />
      <BackHeader label="New Route" />

      <DynamicFlashList
        data={activeDay ? shown : []}
        renderItem={renderItem}
        extraData={picked}
        estimatedItemSize={64}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.subText }]}>
            {!activeDay ? 'Select a day to choose its parties'
              : loading && !own.length ? 'Loading parties…'
              : search ? 'No parties match your search'
              : 'You have not added any party yet. Tap "+ New Party".'}
          </Text>
        }
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8, backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <AppButton title="Save Route" onPress={handleSave} loading={saving} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24 },
  label: { fontSize: 13, fontFamily: FONTS.semiBold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5 },
  chipText: { fontSize: 12, fontFamily: FONTS.semiBold },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  link: { fontSize: 12, fontFamily: FONTS.bold },
  danger: { color: '#ef4444' },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10,
    borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: FONTS.regular, paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1, padding: 12, marginBottom: 8 },
  name: { fontSize: 14, fontFamily: FONTS.semiBold },
  meta: { fontSize: 11, fontFamily: FONTS.regular, marginTop: 2 },
  empty: { fontSize: 13, fontFamily: FONTS.regular, textAlign: 'center', paddingVertical: 30 },
  footer: { paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth },
});
