import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, StatusBar, ScrollView } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@apollo/client/react';
import { useSelector, useDispatch } from 'react-redux';
import { COLORS, FONTS, useTheme, IMG } from '../../../../config';
import { BackHeader, AppImage, AppTextInput, DynamicFlashList, productImages } from '../../../../components';
import { GET_PRODUCTS, GET_ACCOUNT, RESOLVE_PRICE } from '../../../../apollo/queries/accounts';
import { apolloClient } from '../../../../apollo/client';
import { formatINR } from '../../../../utils';
import { addToCart, updateQty, setCartParty } from '../../../../store/slices';
import { useShowProductStock, useShowProductPrice, usePartyStockVisible, usePartyStockTracked, usePartyStockMap, useSubCategoryChips } from '../../../../apollo/hooks/adminsettings';
import type { RootState } from '../../../../store/rootreducer';

const DUMMY_PRODUCTS = [
  { id: 'dp1', name: 'Premium Basmati Rice',  imageurl: null, status: true, categoryid: { id: 'c1', name: 'Grains & Cereals' }, variants: [{ id: 'dv1', name: '5 kg',  currentstock: 150, unitprices: [{ salesrate: 560, mrp: 680  }] }] },
  { id: 'dp2', name: 'Toor Dal',              imageurl: null, status: true, categoryid: { id: 'c2', name: 'Pulses & Lentils' }, variants: [{ id: 'dv2', name: '2 kg',  currentstock: 85,  unitprices: [{ salesrate: 185, mrp: 220  }] }] },
  { id: 'dp3', name: 'Refined Sunflower Oil', imageurl: null, status: true, categoryid: { id: 'c3', name: 'Oils & Fats'      }, variants: [{ id: 'dv3', name: '1 L',   currentstock: 200, unitprices: [{ salesrate: 170, mrp: 195  }] }] },
  { id: 'dp4', name: 'Whole Wheat Atta',      imageurl: null, status: true, categoryid: { id: 'c1', name: 'Grains & Cereals' }, variants: [{ id: 'dv4', name: '5 kg',  currentstock: 0,   unitprices: [{ salesrate: 275, mrp: 310  }] }] },
  { id: 'dp5', name: 'Sona Masoori Rice',     imageurl: null, status: true, categoryid: { id: 'c1', name: 'Grains & Cereals' }, variants: [{ id: 'dv5', name: '10 kg', currentstock: 45,  unitprices: [{ salesrate: 680, mrp: 750  }] }] },
  { id: 'dp6', name: 'Chana Dal',             imageurl: null, status: true, categoryid: { id: 'c2', name: 'Pulses & Lentils' }, variants: [{ id: 'dv6', name: '1 kg',  currentstock: 120, unitprices: [{ salesrate: 95,  mrp: 110  }] }] },
  { id: 'dp7', name: 'Mustard Oil',           imageurl: null, status: true, categoryid: { id: 'c3', name: 'Oils & Fats'      }, variants: [{ id: 'dv7', name: '1 L',   currentstock: 80,  unitprices: [{ salesrate: 155, mrp: 180  }] }] },
  { id: 'dp8', name: 'Moong Dal (Split)',     imageurl: null, status: true, categoryid: { id: 'c2', name: 'Pulses & Lentils' }, variants: [{ id: 'dv8', name: '500 g', currentstock: 200, unitprices: [{ salesrate: 65,  mrp: 0    }] }] },
];

export default function StaffCatalog() {
  const navigation = useNavigation<any>();
  const route      = useRoute<any>();
  const { colors, isDark } = useTheme();
  const dispatch   = useDispatch();
  const tenant     = useSelector((s: RootState) => s.tenant);
  const cartItems  = useSelector((s: RootState) => s.cart.items);
  const cartPartyId = useSelector((s: RootState) => s.cart.partyId);
  const adminid    = tenant.adminId ?? '';
  const showStock  = useShowProductStock();
  // Channel party ordering for its sub-party (My Parties → New Order):
  //  • prices follow "Show prices on App / Website", like the party's own shop;
  //  • with "Track party stock", the goods come out of MY stock — so that is
  //    what decides "Out", and both stocks are shown (when stock display is on).
  const user = useSelector((s: RootState) => s.auth.user);
  const isPartyUser = (user?.role || '').toLowerCase() === 'party';
  const priceSetting = useShowProductPrice();
  const showPrice = !isPartyUser || priceSetting;
  const partyStockVisible = usePartyStockVisible();
  const partyStockTracked = usePartyStockTracked();
  const { map: buyerStock } = usePartyStockMap(route.params?.partyId, partyStockVisible);
  const { map: myStock, loaded: myStockLoaded } = usePartyStockMap(isPartyUser ? user?.id : null, partyStockTracked);
  const sellFromMyStock = isPartyUser && partyStockTracked && myStockLoaded;
  const isOutFor = (p: any) => {
    const v = p.productvariants?.[0];
    if (!v) return false;
    if (sellFromMyStock) return (myStock[`${p.id}:${v.id}`]?.qty ?? 0) <= 0;
    return v.currentstock === 0;
  };

  const { partyId, partyName } = route.params ?? {};

  // Bind the cart to this party. The cart screen reads the party from Redux
  // (s.cart.partyId), so without this the order's partyacc is empty and the
  // "Place Order" button silently no-ops. Switching to a new party resets the
  // cart (handled inside setCartParty); re-entering the same party is a no-op.
  useEffect(() => {
    if (partyId && partyId !== cartPartyId) {
      dispatch(setCartParty({ partyId, partyName }));
    }
  }, [partyId, partyName, cartPartyId, dispatch]);

  const [search,        setSearch]        = useState('');
  const [category,     setCategory]     = useState<string | null>(null);
  const [subCategory,  setSubCategory]  = useState<string | null>(null);
  const subChipsOn = useSubCategoryChips();
  const [selectedUnits, setSelectedUnits] = useState<Record<string, number>>({});

  // No limit — the server reads limit=0 as "everything". A fixed page hid
  // the rest of the catalogue (and, before the resolver was sorted, WHICH rows
  // came back could change between loads).
  const { data, loading } = useQuery(GET_PRODUCTS, {
    // Same as the salesman: home branch plus "Also Works For Branches" (server applies it only when branch-wise is on).
    variables: { adminid, allMyBranches: true },
    skip: !adminid,
  });

  const { data: accountData } = useQuery(GET_ACCOUNT, {
    variables: { id: partyId, adminId: adminid },
    skip: !partyId || !adminid,
  });
  const partyAccount = (accountData as any)?.getAccountById;

  // Items for sale only (raw material is for production), as in the POS.
  const products = ((data as any)?.getProductServices ?? []).filter((p: any) => p.cansell !== false);

  // Party-specific price list resolution — mirror the card price to the price
  // list assigned to this party's channel / region / customer.
  const [priceMap, setPriceMap] = useState<Record<string, { rate: number; discount: number; discounttype?: string } | null>>({});
  const priceKey = (pid: string, vid: string, uid: string) => `${pid}:${vid}:${uid}`;

  useEffect(() => {
    if (!partyAccount || products.length === 0) return;
    const channelid = partyAccount?.channel?.id ?? null;
    const region    = partyAccount?.region ?? null;
    if (!channelid && !region && !partyId) return;

    let cancelled = false;
    (async () => {
      const updates: Record<string, { rate: number; discount: number; discounttype?: string } | null> = {};
      await Promise.all(products.map(async (p: any) => {
        const v = p.productvariants?.[0];
        if (!v) return;
        await Promise.all((v.unitprices ?? []).map(async (up: any) => {
          const uid = up?.unitid?.id;
          if (!uid) return;
          const key = priceKey(p.id, v.id, uid);
          if (priceMap[key] !== undefined) return;
          try {
            const { data: pd } = await apolloClient.query({
              query: RESOLVE_PRICE,
              variables: { productid: p.id, variantid: v.id, unitid: uid, adminid: adminid || null, accountid: partyId ?? null, channelid, region },
              fetchPolicy: 'network-only',
            });
            const rp = (pd as any)?.resolvePrice;
            updates[key] = rp ? { rate: rp.rate, discount: rp.discount ?? 0, discounttype: rp.discounttype } : null;
          } catch {
            updates[key] = null;
          }
        }));
      }));
      if (!cancelled && Object.keys(updates).length) setPriceMap(prev => ({ ...prev, ...updates }));
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, partyAccount]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const cats: { id: string; name: string }[] = [];
    products.forEach((p: any) => {
      if (p.categoryid?.id && !seen.has(p.categoryid.id)) {
        seen.add(p.categoryid.id);
        cats.push({ id: p.categoryid.id, name: p.categoryid.categoryname });
      }
    });
    return cats;
  }, [products]);

  const subCategories = useMemo(() => {
    if (!subChipsOn || !category) return [];
    const seen = new Set<string>();
    const subs: { id: string; name: string }[] = [];
    products.forEach((p: any) => {
      const sc = p.subcategoryid;
      if (p.categoryid?.id === category && sc?.id && !seen.has(sc.id)) {
        seen.add(sc.id);
        subs.push({ id: sc.id, name: sc.subcategoryname });
      }
    });
    return subs;
  }, [products, category, subChipsOn]);

  // Out-of-stock items can't be added (no Add button), so they sink to the
  // bottom; everything else keeps the server's order (stable sort) — same as
  // the salesman catalogue.
  const filtered = useMemo(() => {
    const isOut = (p: any) => (isOutFor(p) ? 1 : 0);
    return products
      .filter((p: any) => {
        const matchCat    = (!category || p.categoryid?.id === category)
                         && (!subCategory || p.subcategoryid?.id === subCategory);
        const matchSearch = !search   || p.name.toLowerCase().includes(search.toLowerCase());
        return matchCat && matchSearch && p.status !== false;
      })
      .map((p: any, i: number) => ({ p, i }))
      .sort((a: any, b: any) => isOut(a.p) - isOut(b.p) || a.i - b.i)
      .map((x: any) => x.p);
  }, [products, category, subCategory, search, sellFromMyStock, myStock]); // eslint-disable-line react-hooks/exhaustive-deps

  const cartCount = cartItems.reduce((s, i) => s + i.qty, 0);

  const getCartQty = (productId: string, variantId: string, unitId?: string) =>
    cartItems.find(i => i.productId === productId && i.variantId === variantId && i.unitId === unitId)?.qty ?? 0;

  const getUnitLabel = (up: any) => {
    const name = up?.unitid?.unitname ?? 'Unit';
    const qty  = up?.quantity ?? 1;
    return qty > 1 ? `${qty} × ${name}` : name;
  };

  const handleAdd = async (p: any) => {
    const v = p.productvariants?.[0];
    if (!v) return;
    const unitIdx = selectedUnits[p.id] ?? 0;
    const up = v.unitprices?.[unitIdx] ?? v.unitprices?.[0];
    const defaultRate = (up?.offerprice ?? 0) > 0 ? up.offerprice : (up?.salesrate ?? 0);
    let rate = defaultRate, disc = up?.discount ?? 0;
    const mappedKey = up?.unitid?.id ? priceKey(p.id, v.id, up.unitid.id) : null;
    const mapped = mappedKey ? priceMap[mappedKey] : undefined;
    if (mapped) {
      rate = mapped.rate;
      disc = Number(mapped.discount) || 0;
    } else if (up?.unitid?.id) {
      try {
        const { data: pd } = await apolloClient.query({
          query: RESOLVE_PRICE,
          variables: {
            productid: p.id, variantid: v.id,
            unitid:    up.unitid.id,
            adminid:   adminid || null,
            accountid: partyId ?? null,
            channelid: partyAccount?.channel?.id ?? null,
            region:    partyAccount?.region ?? null,
          },
          fetchPolicy: 'network-only',
        });
        const rp = (pd as any)?.resolvePrice;
        if (rp) {
          if (rp.rate != null) rate = rp.rate;
          // Only override the base unit discount when resolvePrice returns a
          // real party/channel discount — a null/zero result must NOT wipe the
          // product's own unit discount (keeps item-level discount like party).
          disc = Number(rp.discount) || 0;
        }
      } catch (e) {
        console.warn('[resolvePrice]', e);
      }
    }
    dispatch(addToCart({
      productId: p.id, productName: p.name,
      variantId: v.id, variantName: v.name,
      unitId:   up?.unitid?.id,
      unitName: up?.unitid?.unitname,
      unitqty:  up?.quantity ?? 1,
      imageUrl: p.imageurl,
      qty: 1, rate, discount: disc, gst: v.gst ?? 0,
      amount: (rate - disc) * 1,
    }));
  };

  const handleQty = (productId: string, variantId: string, unitId: string | undefined, qty: number) =>
    dispatch(updateQty({ productId, variantId, unitId, qty }));

  const renderProduct = ({ item: p }: any) => {
    const v        = p.productvariants?.[0];
    const unitIdx  = selectedUnits[p.id] ?? 0;
    const up       = v?.unitprices?.[unitIdx] ?? v?.unitprices?.[0];
    const unitId   = up?.unitid?.id;
    const basePrice = (up?.offerprice ?? 0) > 0 ? up.offerprice : (up?.salesrate ?? 0);
    const resolved = (v && unitId) ? priceMap[priceKey(p.id, v.id, unitId)] : undefined;
    const price    = resolved?.rate != null ? resolved.rate : basePrice;
    const mrp      = up?.mrp ?? 0;
    const cartQty  = v ? getCartQty(p.id, v.id, unitId) : 0;
    const hasMrp   = mrp > 0 && mrp > price;
    const outOfStock = isOutFor(p);
    const multiUnit  = (v?.unitprices?.length ?? 0) > 1;
    const sk = v ? `${p.id}:${v.id}` : '';
    const buyerQty = buyerStock[sk];
    const myQty = myStock[sk];

    return (
      <View style={[styles.row, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}>
        <View style={[styles.thumb, styles.thumbTop, { backgroundColor: colors.brandSoft }]}>
          {/* Same photo and width as the party and salesman catalogues: one cached copy that also shows offline. */}
          {productImages(p)[0]
            ? <AppImage uri={productImages(p)[0]} width={IMG.product} style={styles.img} resizeMode="cover" fallback={<Icon name="package-variant-closed" size={24} color={colors.brand} />} />
            : <Icon name="package-variant-closed" size={24} color={colors.brand} />
          }
          {(showStock || sellFromMyStock) && outOfStock && (
            <View style={styles.oosTag}><Text style={styles.oosText}>Out</Text></View>
          )}
        </View>

        <View style={styles.rowMid}>
          <Text style={[styles.productName, { color: colors.text }]} numberOfLines={1}>{p.name}</Text>
          {(p.categoryid?.categoryname || v?.name) ? (
            <Text style={[styles.catText, { color: colors.subText }]} numberOfLines={1}>
              {[p.categoryid?.categoryname, v?.name].filter(Boolean).join(' · ')}
            </Text>
          ) : null}

          {showPrice && (
            <View style={styles.priceRow}>
              <Text style={[styles.price, { color: colors.brand }]}>{formatINR(price)}</Text>
              {hasMrp && <Text style={[styles.mrp, { color: colors.subText }]}>{formatINR(mrp)}</Text>}
            </View>
          )}
          {partyStockVisible && v && (
            <View style={styles.stockLine}>
              {isPartyUser && (
                <Text style={[styles.stockText, { color: (myQty?.qty ?? 0) > 0 ? '#16a34a' : '#ef4444' }]} numberOfLines={1}>
                  You: {(myQty?.qty ?? 0).toLocaleString('en-IN')} {myQty?.unit ?? ''}
                </Text>
              )}
              {!!route.params?.partyId && (
                <Text style={[styles.stockText, { color: colors.subText }]} numberOfLines={1}>
                  {partyName ? `${partyName}` : 'Party'}: {(buyerQty?.qty ?? 0).toLocaleString('en-IN')} {buyerQty?.unit ?? ''}
                </Text>
              )}
            </View>
          )}

          <View style={styles.unitSlot}>
            {multiUnit && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.unitScroll}>
                {v.unitprices.map((u: any, ui: number) => {
                  const active = (selectedUnits[p.id] ?? 0) === ui;
                  return (
                    <Pressable
                      key={`${u.unitid?.id ?? ui}`}
                      style={[styles.unitChip, active
                        ? { backgroundColor: colors.brand, borderColor: colors.brand }
                        : { backgroundColor: colors.raisedSurface, borderColor: colors.border },
                      ]}
                      onPress={() => setSelectedUnits(prev => ({ ...prev, [p.id]: ui }))}
                    >
                      <Text style={[styles.unitChipText, { color: active ? colors.onBrand : colors.text }]}>
                        {getUnitLabel(u)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>

        <View style={styles.rowRight}>
          {v && !outOfStock && (
            cartQty === 0 ? (
              <Pressable style={[styles.addBtn, { backgroundColor: colors.brand }]} onPress={() => handleAdd(p)}>
                <Icon name="plus" size={14} color={colors.onBrand} />
                <Text style={[styles.addBtnText, { color: colors.onBrand }]}>Add</Text>
              </Pressable>
            ) : (
              <View style={[styles.qtyControl, { borderColor: colors.brand }]}>
                <Pressable style={[styles.qtyBtn, { backgroundColor: colors.brandSoft }]} onPress={() => handleQty(p.id, v.id, unitId, cartQty - 1)}>
                  <Icon name="minus" size={13} color={colors.brand} />
                </Pressable>
                <Text style={[styles.qtyText, { color: colors.brand }]}>{cartQty}</Text>
                <Pressable style={[styles.qtyBtn, { backgroundColor: colors.brandSoft }]} onPress={() => handleQty(p.id, v.id, unitId, cartQty + 1)}>
                  <Icon name="plus" size={13} color={colors.brand} />
                </Pressable>
              </View>
            )
          )}
        </View>
      </View>
    );
  };

  // An element above the list, not a component declared here (a new type each render remounted the search box).
  const listHeader = (
    <View style={styles.headerWrap}>
      {partyName && (
        <View style={[styles.partyBanner, { backgroundColor: colors.brandSoft, borderColor: colors.brand + '44' }]}>
          <Icon name="account-tie-outline" size={16} color={colors.brand} />
          <Text style={[styles.partyBannerText, { color: colors.brand }]}>
            Taking order for <Text style={{ fontFamily: FONTS.bold }}>{partyName}</Text>
          </Text>
        </View>
      )}
      <AppTextInput leftIcon="magnify" placeholder="Search products..." value={search} onChangeText={setSearch} autoCapitalize="none" containerStyle={{ marginBottom: 8, marginTop: 10 }} />
      {categories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList} style={styles.chipScroll}>
          {[{ id: null, name: 'All' }, ...categories].map((item: any) => {
            const active = category === item.id;
            return (
              <Pressable key={item.id ?? 'all'} style={[styles.chip, active ? { backgroundColor: colors.brand, borderColor: colors.brand } : { backgroundColor: colors.raisedSurface, borderColor: colors.border }]} onPress={() => { setCategory(item.id); setSubCategory(null); }}>
                <Text style={[styles.chipText, { color: active ? colors.onBrand : colors.subText }]}>{item.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {subCategories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList} style={styles.chipScroll}>
          {[{ id: null, name: 'All' }, ...subCategories].map((item: any) => {
            const active = subCategory === item.id;
            return (
              <Pressable key={item.id ?? 'all'} style={[styles.chip, active ? { backgroundColor: colors.brand, borderColor: colors.brand } : { backgroundColor: colors.raisedSurface, borderColor: colors.border }]} onPress={() => setSubCategory(item.id)}>
                <Text style={[styles.chipText, { color: active ? colors.onBrand : colors.subText }]}>{item.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />

      <BackHeader
        label="Products"
        rightIcons={cartCount > 0 ? [{ id: 'cart', name: 'cart-outline', color: colors.brand, badge: cartCount, onPress: () => navigation.navigate('StaffCart', { partyId, partyName }) }] : []}
      />

      {listHeader}
      {filtered.length === 0 && !loading ? (
        <View style={styles.center}>
          <Icon name="magnify-close" size={44} color={colors.border} />
          <Text style={[styles.emptyText, { color: colors.subText }]}>No products found</Text>
        </View>
      ) : (
        <DynamicFlashList
          data={filtered}
          renderItem={renderProduct}
          numColumns={1}
          estimatedItemSize={96}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {cartCount > 0 && (
        <Pressable style={[styles.cartBar, { backgroundColor: colors.brand }]} onPress={() => navigation.navigate('StaffCart', { partyId, partyName })}>
          <View style={[styles.cartBadge, { backgroundColor: colors.onBrand + '40' }]}>
            <Text style={[styles.cartBadgeText, { color: colors.onBrand }]}>{cartCount}</Text>
          </View>
          <Text style={[styles.cartBarText, { color: colors.onBrand }]}>View Cart</Text>
          <Icon name="chevron-right" size={18} color={colors.onBrand} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stockLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  stockText: { fontSize: 11, fontFamily: FONTS.semiBold },
  container:   { flex: 1 },
  listContent: { paddingHorizontal: 18, paddingBottom: 110, paddingTop: 4 },
  headerWrap: { paddingHorizontal: 18 },
  partyBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, padding: 10, marginTop: 10, marginBottom: 4 },
  partyBannerText: { fontSize: 13, fontFamily: FONTS.semiBold, flex: 1 },
  chipScroll:  { flexGrow: 0 },
  chipList:    { paddingTop: 0, paddingBottom: 8, gap: 8 },
  chip:        { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5 },
  chipText:    { fontSize: 13, fontFamily: FONTS.semiBold },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 98,
    borderRadius: 14, borderWidth: 1, padding: 10, marginBottom: 10,
    shadowColor: COLORS.light.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  thumb:   { width: 78, height: 78, borderRadius: 12, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  thumbTop: { alignSelf: 'flex-start' },
  img:     { ...StyleSheet.absoluteFillObject },
  oosTag:  { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.55)', paddingVertical: 2, alignItems: 'center' },
  oosText: { fontSize: 8, fontFamily: FONTS.semiBold, color: '#fff' },
  rowMid:  { flex: 1, justifyContent: 'center' },
  rowRight:{ justifyContent: 'center', alignItems: 'flex-end' },
  productName: { fontSize: 13.5, fontFamily: FONTS.semiBold, marginBottom: 2 },
  catText:     { fontSize: 11, fontFamily: FONTS.regular, marginBottom: 3 },
  priceRow:    { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  price:       { fontSize: 14, fontFamily: FONTS.bold },
  mrp:         { fontSize: 11.5, fontFamily: FONTS.regular, textDecorationLine: 'line-through' },
  // Fixed-height slot reserved for the unit-chip strip so rows with a single
  // unit (no chips) end up exactly as tall as rows with multiple units —
  // keeps the whole list's row height (and Add button position) consistent.
  unitSlot:     { height: 26, justifyContent: 'center', marginTop: 2 },
  unitScroll:   { flexGrow: 0 },
  unitChip:     { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, marginRight: 5 },
  unitChipText: { fontSize: 10, fontFamily: FONTS.semiBold },
  addBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 11, paddingVertical: 8, paddingHorizontal: 16, gap: 4 },
  addBtnText:  { fontSize: 13, fontFamily: FONTS.bold },
  qtyControl:  { flexDirection: 'row', alignItems: 'center', borderRadius: 11, borderWidth: 1.5, overflow: 'hidden' },
  qtyBtn:      { paddingHorizontal: 11, paddingVertical: 7 },
  qtyText:     { fontSize: 14, fontFamily: FONTS.bold, minWidth: 26, textAlign: 'center' },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 14, fontFamily: FONTS.regular },
  cartBar:       { position: 'absolute', bottom: 20, left: 18, right: 18, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 6 },
  cartBadge:     { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  cartBadgeText: { fontSize: 13, fontFamily: FONTS.bold },
  cartBarText:   { flex: 1, fontSize: 15, fontFamily: FONTS.bold },
});
