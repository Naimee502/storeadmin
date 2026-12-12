import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, StatusBar } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@apollo/client/react';
import { useSelector } from 'react-redux';
import { FONTS, STRINGS, useTheme } from '../../../../config';
import { useShopCategoryIds } from '../../../../apollo/hooks/products';
import { GET_CATEGORIES } from '../../../../apollo/queries/categories';
import { AppHeader, AppTextInput, AppTour, CategoryMedia, CategoryStrip, ProductCatalog, tourRef, useNotificationCenter, WhatsAppChatButton } from '../../../../components';
import type { CategoryItem, TourStep } from '../../../../components';
import { HomeBanner } from './homebanner';
import { useAdminQuery, usePaymentsEnabled } from '../../../../apollo/hooks/admin';
import type { RootState } from '../../../../store/rootreducer';

/**
 * Home — the same catalogue Shop shows, with the same component showing it.
 *
 * The listing is deliberately insulated from everything else on this screen.
 * Home carries what Shop does not: a notification bell that polls, a cart badge,
 * and for a trade party an outstanding balance and recent orders that refetch
 * whenever the screen comes back to the foreground. Each of those used to
 * re-render Home and, with it, the grid — rebuilt underneath the user while its
 * pictures were still arriving.
 *
 * Two things keep them apart now. ProductCatalog is memoised, so it re-renders
 * only when the search term or the category changes. And the trade figures live
 * in TradeOverview, which owns its own queries and is built here exactly once,
 * so neither its results nor its refetches reach the grid at all.
 */
// First-time guide for a party's Home — shown once per party on this device.
const HOME_TOUR: TourStep[] = [
  { target: 'party-menu',     title: 'Menu',          text: 'Open your profile, orders, notifications, help & support and other options from here.' },
  { target: 'party-bell',     title: 'Notifications', text: 'Order updates, payment reminders and offers show up here.' },
  { target: 'party-cart',     title: 'Cart',          text: 'Everything you add lands here. Tap to review and place your order.' },
  { target: 'party-search',   title: 'Search',        text: 'Type a product name to find it quickly.' },
  { target: 'party-category', title: 'Categories',    text: 'Pick a category to see only those products.' },
  { target: 'tabbar',         title: 'Get Around',    text: 'Jump between your main screens — Home, Shop, Orders and more — from here.' },
];

export default function PartyHome() {
  const navigation = useNavigation<any>();
  const { colors, isDark } = useTheme();
  const { bellIcon, NotificationsModal } = useNotificationCenter();
  const cartItems = useSelector((s: RootState) => s.cart.items);
  const cartCount = cartItems.reduce((sum, i) => sum + i.qty, 0);
  const adminid = useSelector((s: RootState) => s.tenant.adminId) ?? '';
  const userId = useSelector((s: RootState) => s.auth.user?.id) ?? '';

  // Every party, whatever its channel, gets the same storefront: search,
  // banner, categories, catalogue. No outstanding/pending cards or recent orders.

  // Payments module off → no payment reminders ever arrive, so the tour must
  // not promise them.
  const paymentsEnabled = usePaymentsEnabled();
  const adminLoaded = !!useAdminQuery().data;
  const homeTour = useMemo<TourStep[]>(
    () => HOME_TOUR.map((s) => (s.target === 'party-bell' && !paymentsEnabled
      ? { ...s, text: 'Order updates and offers show up here.' }
      : s)),
    [paymentsEnabled],
  );

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);

  const forSale = useShopCategoryIds(adminid);
  const { data: categoriesData } = useQuery(GET_CATEGORIES, {
    variables: { adminId: adminid },
    skip: !adminid,
  });
  const categories = useMemo<CategoryItem[]>(
    () => (((categoriesData as any)?.getCategories ?? []) as any[])
      .filter((c: any) => c && c.status !== false && (!forSale || forSale.has(c.id)))
      .map((c: any) => ({ id: c.id, name: c.categoryname, image: c.image, banner: c.banner, video: c.video || c.videourl })),
    [categoriesData, forSale],
  );
  const openCategory = category ? categories.find((c) => c.id === category) : undefined;

  // Banner + categories ride INSIDE the product list as its header, so they
  // scroll natively with the products — no JS animation, no layout change
  // while scrolling.
  //
  // (Before, the banner shrank its own height from the scroll position. That
  // moved the list under the user's finger mid-drag and changed its size every
  // frame, so the scroll fought itself — the screen stuck and the banner
  // flickered.)
  //
  // Once the banner has scrolled out of view, a copy of the category strip is
  // pinned at the top so the customer can always switch category — same as
  // before. Only crossing that point re-renders; plain scrolling doesn't.
  // While searching the banner steps aside, so results sit right under the search box instead of behind the keyboard.
  const searching = search.trim().length > 0;
  const searchingRef = useRef(searching);
  searchingRef.current = searching;
  const bannerHRef = useRef(0);
  const pinnedRef = useRef(false);
  const [pinned, setPinned] = useState(false);
  const onBannerLayout = useCallback((e: any) => {
    bannerHRef.current = e.nativeEvent.layout.height;
  }, []);
  const onScrollOffset = useCallback((y: number) => {
    const top = searchingRef.current ? 1 : bannerHRef.current;
    const p = top > 0 && y >= top;
    if (p !== pinnedRef.current) {
      pinnedRef.current = p;
      setPinned(p);
    }
  }, []);

  const listHeader = useMemo(() => (
    <View>
      {!searching && (
        <View onLayout={onBannerLayout}>
          <HomeBanner />
        </View>
      )}
      <View ref={tourRef('party-category')} collapsable={false}>
        <CategoryStrip
          categories={categories}
          selected={category}
          onSelect={setCategory}
          contentContainerStyle={{ paddingTop: 0, paddingBottom: 8 }}
        />
      </View>
      {openCategory && !searching && (
        // The strip leaves 8 px here; 4 more matches the 12 px below the video.
        <CategoryMedia key={openCategory.id} banner={openCategory.banner} video={openCategory.video} style={{ marginTop: 4 }} />
      )}
    </View>
  ), [categories, category, onBannerLayout, searching, openCategory]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />

      <AppHeader
        label={STRINGS.party.home}
        menuTourId="party-menu"
        rightIcons={[
          { ...bellIcon, tourId: 'party-bell' },
          {
            id: 'cart', tourId: 'party-cart', name: 'cart-outline', color: colors.brand, badge: cartCount,
            onPress: () => navigation.navigate('CartScreen'),
          },
        ]}
      />
      {NotificationsModal}

      {/* Search and categories sit above the grid, exactly as on Shop, so
          neither unmounts while the catalogue reloads underneath. */}
      <View style={styles.headerWrap}>
        <View ref={tourRef('party-search')} collapsable={false}>
        <AppTextInput
          leftIcon="magnify"
          placeholder={STRINGS.storefront.searchPlaceholder}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          placeholderTextColor={colors.subText}
          containerStyle={{ marginBottom: 8, marginTop: 10 }}
        />
        </View>
      </View>

      <View style={styles.listArea}>
        <ProductCatalog
          search={search}
          category={category}
          ListHeaderComponent={listHeader}
          onScrollOffset={onScrollOffset}
        />
        {pinned && (
          <View style={[styles.pinnedCats, { backgroundColor: colors.background }]}>
            <CategoryStrip
              categories={categories}
              selected={category}
              onSelect={setCategory}
              contentContainerStyle={{ paddingTop: 0, paddingBottom: 8 }}
            />
          </View>
        )}
      </View>

      {/* Categories arrive from the server — wait for the query so that step
          has something to point at (a business with none just skips it). */}
      <AppTour
        steps={homeTour}
        storageKey={`tour.partyHome.${userId}`}
        enabled={!!userId && !!categoriesData && adminLoaded}
      />

      {/* Floating WhatsApp chat — lifts above the View Cart bar when that
          bar is showing (bar sits at bottom 20 and is ~54 tall). */}
      <WhatsAppChatButton bottom={cartCount > 0 ? 88 : 20} />

      {cartCount > 0 && (
        <Pressable
          style={[styles.cartBar, { backgroundColor: colors.brand }]}
          onPress={() => navigation.navigate('CartScreen')}
        >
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
  container: { flex: 1 },
  // Matches the grid's own horizontal padding so the search box and the
  // category strip line up with the cards below them.
  headerWrap: { paddingHorizontal: 18 },
  listArea: { flex: 1 },
  pinnedCats: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 18, paddingTop: 4 },

  cartBar: {
    position: 'absolute', bottom: 20, left: 18, right: 18,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  cartBadge: { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  cartBadgeText: { fontSize: 13, fontFamily: FONTS.bold },
  cartBarText: { flex: 1, fontSize: 15, fontFamily: FONTS.bold },
});
