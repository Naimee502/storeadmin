import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, StatusBar, ScrollView } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@apollo/client/react';
import { useSelector, useDispatch } from 'react-redux';
import { COLORS, FONTS, useTheme, IMG } from '../../../../config';
import { BackHeader, AppImage, AppTextInput, DynamicFlashList, ProductImageViewer, productImages } from '../../../../components';
import { GET_PRODUCTS, GET_ACCOUNT, RESOLVE_PRICE } from '../../../../apollo/queries/accounts';
import { apolloClient } from '../../../../apollo/client';
import { formatINR } from '../../../../utils';
import { addToCart, updateQty } from '../../../../store/slices';
import { useShowProductStock, usePartyStockVisible, usePartyStockMap, useSubCategoryChips } from '../../../../apollo/hooks/adminsettings';
import type { RootState } from '../../../../store/rootreducer';

export default function SalesmanCatalog() {
  const navigation = useNavigation<any>();
  const route      = useRoute<any>();
  const { colors, isDark } = useTheme();
  const dispatch   = useDispatch();
  const tenant     = useSelector((s: RootState) => s.tenant);
  const cartItems  = useSelector((s: RootState) => s.cart.items);
  const adminid    = tenant.adminId ?? '';
  const showStock  = useShowProductStock();

  const { partyId, partyName } = route.params ?? {};
  // "Track party stock" + "Show stock": what the party already holds of each item.
  const partyStockVisible = usePartyStockVisible();
  const { map: partyStock } = usePartyStockMap(partyId, partyStockVisible);

  const [search,        setSearch]        = useState('');
  // Product whose photos are open in the viewer (tap on a thumbnail).
  const [preview,       setPreview]       = useState<{ images: string[]; title: string } | null>(null);
  const [category,     setCategory]     = useState<string | null>(null);
  const [subCategory,  setSubCategory]  = useState<string | null>(null);
  const subChipsOn = useSubCategoryChips();
  const [selectedUnits, setSelectedUnits] = useState<Record<string, number>>({});

  // No limit — the server reads limit=0 as "everything". A fixed page hid
  // the rest of the catalogue (and, before the resolver was sorted, WHICH rows
  // came back could change between loads).
  const { data } = useQuery(GET_PRODUCTS, {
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

  // Party-specific price list resolution. The base unit price on each product is
  // overridden by the price list assigned to this party's channel / region /
  // customer (via `resolvePrice`). We pre-resolve every product+unit for the
  // current party so the CARD shows the correct price, not just the cart.
  const [priceMap, setPriceMap] = useState<Record<string, { rate: number; discount: number; discounttype?: string } | null>>({});
  const priceKey = (pid: string, vid: string, uid: string) => `${pid}:${vid}:${uid}`;

  useEffect(() => {
    if (!partyAccount || products.length === 0) return;
    const channelid = partyAccount?.channel?.id ?? null;
    const region    = partyAccount?.region ?? null;
    // Nothing to resolve against → keep base prices.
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
          if (priceMap[key] !== undefined) return; // already resolved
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
      if (!cancelled && Object.keys(updates).length) {
        setPriceMap(prev => ({ ...prev, ...updates }));
      }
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
  // bottom; everything else keeps the server's order (stable sort).
  const filtered = useMemo(() => {
    const isOut = (p: any) => (p.productvariants?.[0]?.currentstock === 0 ? 1 : 0);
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
  }, [products, category, subCategory, search]);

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
    // Reuse the already-resolved price-list rate if we have it (same value the
    // card shows), so display and cart never diverge.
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
          // Only override the product's own unit discount when resolvePrice
          // returns a real party/channel discount. A null/zero result must NOT
          // wipe the unit discount, otherwise item + total discount show as 0.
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
    // Prefer the party's price-list rate when one is assigned for this unit.
    const resolved = (v && unitId) ? priceMap[priceKey(p.id, v.id, unitId)] : undefined;
    const price    = resolved?.rate != null ? resolved.rate : basePrice;
    const mrp      = up?.mrp ?? 0;
    const cartQty  = v ? getCartQty(p.id, v.id, unitId) : 0;
    const hasMrp   = mrp > 0 && mrp > price;
    const outOfStock = v?.currentstock === 0;
    const multiUnit  = (v?.unitprices?.length ?? 0) > 1;

    return (
      <View style={[styles.row, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}>
        {/* Thumbnail */}
        {/* Tap the photo to see all of the product's photos. */}
        {(() => {
          const imgs = productImages(p);
          const cover = imgs[0];
          return (
            <Pressable
              style={[styles.thumb, styles.thumbTop, { backgroundColor: colors.brandSoft }]}
              onPress={() => cover && setPreview({ images: imgs, title: p.name })}
              disabled={!cover}
            >
              {cover
                // IMG.product (not thumb): same URL as the party app and the
                // viewer, so it is one cached download shared by all of them.
                ? <AppImage
                    uri={cover}
                    width={IMG.product}
                    style={styles.img}
                    resizeMode="cover"
                    fallback={<Icon name="package-variant-closed" size={24} color={colors.brand} />}
                  />
                : <Icon name="package-variant-closed" size={24} color={colors.brand} />
              }
              {imgs.length > 1 && (
                <View style={styles.imgCount}>
                  <Icon name="image-multiple-outline" size={10} color="#fff" />
                  <Text style={styles.imgCountText}>{imgs.length}</Text>
                </View>
              )}
              {showStock && outOfStock && (
                <View style={styles.oosTag}><Text style={styles.oosText}>Out</Text></View>
              )}
            </Pressable>
          );
        })()}

        {/* Middle: name, category · variant, units, price */}
        <View style={styles.rowMid}>
          <Text style={[styles.productName, { color: colors.text }]} numberOfLines={1}>{p.name}</Text>
          {(p.categoryid?.categoryname || v?.name) ? (
            <Text style={[styles.catText, { color: colors.subText }]} numberOfLines={1}>
              {[p.categoryid?.categoryname, v?.name].filter(Boolean).join(' · ')}
            </Text>
          ) : null}

          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: colors.brand }]}>{formatINR(price)}</Text>
            {hasMrp && <Text style={[styles.mrp, { color: colors.subText }]}>{formatINR(mrp)}</Text>}
          </View>
          {partyStockVisible && v && (
            <Text style={{ fontSize: 11, fontFamily: FONTS.semiBold, color: colors.subText, marginTop: 2 }} numberOfLines={1}>
              {partyName || 'Party'} has: {(partyStock[`${p.id}:${v.id}`]?.qty ?? 0).toLocaleString('en-IN')} {partyStock[`${p.id}:${v.id}`]?.unit ?? ''}
            </Text>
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

        {/* Right: Add / qty stepper */}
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
      <AppTextInput
        leftIcon="magnify"
        placeholder="Search products..."
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        containerStyle={{ marginBottom: 8, marginTop: 10 }}
      />
      {categories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList} style={styles.chipScroll}>
          {[{ id: null, name: 'All' }, ...categories].map((item: any) => {
            const active = category === item.id;
            return (
              <Pressable
                key={item.id ?? 'all'}
                style={[styles.chip, active
                  ? { backgroundColor: colors.brand,         borderColor: colors.brand }
                  : { backgroundColor: colors.raisedSurface, borderColor: colors.border },
                ]}
                onPress={() => { setCategory(item.id); setSubCategory(null); }}
              >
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
        rightIcons={cartCount > 0 ? [{
          id: 'cart', name: 'cart-outline', color: colors.brand, badge: cartCount,
          onPress: () => navigation.navigate('SalesmanCart'),
        }] : []}
      />

      {listHeader}
      {filtered.length === 0 ? (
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
        <Pressable
          style={[styles.cartBar, { backgroundColor: colors.brand }]}
          onPress={() => navigation.navigate('SalesmanCart')}
        >
          <View style={[styles.cartBadge, { backgroundColor: colors.onBrand + '40' }]}>
            <Text style={[styles.cartBadgeText, { color: colors.onBrand }]}>{cartCount}</Text>
          </View>
          <Text style={[styles.cartBarText, { color: colors.onBrand }]}>View Cart</Text>
          <Icon name="chevron-right" size={18} color={colors.onBrand} />
        </Pressable>
      )}
      <ProductImageViewer
        visible={!!preview}
        images={preview?.images ?? []}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1 },
  listContent: { paddingHorizontal: 18, paddingBottom: 110, paddingTop: 4 },
  headerWrap: { paddingHorizontal: 18 },

  partyBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 12, borderWidth: 1, padding: 10, marginTop: 10, marginBottom: 4,
  },
  partyBannerText: { fontSize: 13, fontFamily: FONTS.semiBold, flex: 1 },

  chipScroll:  { flexGrow: 0 },
  chipList:    { paddingTop: 0, paddingBottom: 8, gap: 8 },
  chip:        { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5 },
  chipText:    { fontSize: 13, fontFamily: FONTS.semiBold },

  // Compact list row — image left, details middle, Add/qty right.
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 98,
    borderRadius: 14, borderWidth: 1, padding: 10, marginBottom: 10,
    shadowColor: COLORS.light.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  thumb:   { width: 78, height: 78, borderRadius: 12, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  thumbTop: { alignSelf: 'flex-start' },
  imgCount: { position: 'absolute', top: 4, right: 4, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8 },
  imgCountText: { color: '#fff', fontSize: 9, fontFamily: FONTS.semiBold },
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

  cartBar: {
    position: 'absolute', bottom: 20, left: 18, right: 18,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  cartBadge:     { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  cartBadgeText: { fontSize: 13, fontFamily: FONTS.bold },
  cartBarText:   { flex: 1, fontSize: 15, fontFamily: FONTS.bold },
});
