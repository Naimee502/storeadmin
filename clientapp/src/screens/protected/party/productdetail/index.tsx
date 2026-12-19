import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Pressable, StatusBar, ScrollView, Dimensions, Linking,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, { FadeInUp } from 'react-native-reanimated';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@apollo/client/react';
import { useSelector, useDispatch } from 'react-redux';
import { COLORS, FONTS, useTheme, IMG } from '../../../../config';
import { GET_PRODUCT_BY_ID, GET_ACCOUNT, RESOLVE_PRICE } from '../../../../apollo/queries/accounts';
import { apolloClient } from '../../../../apollo/client';
import { BackHeader, AppImage, WhatsAppChatButton, productWhatsappMessage } from '../../../../components';
import { addToCart, updateQty } from '../../../../store/slices';
import { useShowProductPrice, useShowProductStock, useProductImageRatio, useCatalogPrice, useRestrictQtyByStock, useAllowProductImageDownload, useWhatsappChatNumber } from '../../../../apollo/hooks/adminsettings';
import { baseQtyOf, maxPacksFor, stockOf } from '../../../../utils/stocklimit';
import type { RootState } from '../../../../store/rootreducer';

const DUMMY_PRODUCT = {
  id: 'dp1',
  name: 'Premium Basmati Rice',
  imageurl: null,
  description: 'Long-grain aromatic basmati rice, aged for 2 years. Perfect for biryani, pulao and everyday cooking. Sourced directly from farms in Dehradun.',
  status: true,
  categoryid: { id: 'c1', categoryname: 'Grains & Cereals' },
  productvariants: [
    {
      id: 'dv1', name: '1 kg', gst: 0, currentstock: 250, unitprices: [
        { mrp: 145, salesrate: 120, offerprice: 0, discount: 0, discounttype: null, quantity: 1, unitid: { id: 'u1', unitname: 'Kg' } },
      ]
    },
    {
      id: 'dv2', name: '5 kg', gst: 0, currentstock: 85, unitprices: [
        { mrp: 680, salesrate: 560, offerprice: 0, discount: 0, discounttype: null, quantity: 5, unitid: { id: 'u1', unitname: 'Kg' } },
      ]
    },
    {
      id: 'dv3', name: '25 kg', gst: 0, currentstock: 12, unitprices: [
        { mrp: 3200, salesrate: 2600, offerprice: 0, discount: 0, discounttype: null, quantity: 25, unitid: { id: 'u1', unitname: 'Kg' } },
      ]
    },
  ],
};

function getUnitLabel(up: any): string {
  const name = up?.unitid?.unitname ?? 'Unit';
  const qty = up?.quantity ?? 1;
  return qty > 1 ? `${qty} × ${name}` : name;
}

function resolveUnitPrice(up: any): number {
  return (up?.offerprice ?? 0) > 0 ? up.offerprice : (up?.salesrate ?? 0);
}

export default function ProductDetail() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const productId = route.params?.productId;

  const { colors, isDark } = useTheme();
  const dispatch = useDispatch();
  const cartItems = useSelector((s: RootState) => s.cart.items);
  const user = useSelector((s: RootState) => s.auth.user);
  const tenant = useSelector((s: RootState) => s.tenant);
  const adminid = tenant.adminId ?? '';

  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);
  const showPrice = useShowProductPrice();
  // Display-only x2 markup on every price this screen prints — the headline
  // price, the strike-through MRP, and the variant/unit chips. Add to Cart
  // still sends the real unitprice, so the cart and the order are unaffected.
  const { formatCatalogINR } = useCatalogPrice();
  const showStock = useShowProductStock();
  const allowImageDownload = useAllowProductImageDownload();
  // Only reserve room at the bottom when the WhatsApp button will actually show.
  const whatsappNumber = useWhatsappChatNumber();
  const restrictQty = useRestrictQtyByStock();
  // Auto-fit the hero image to its own aspect ratio (no cropping) instead of
  // forcing every photo into one fixed box shape. Read the real pixel size
  // once the image loads, then size the box to match it exactly, capped so
  // a tall portrait photo doesn't take over the screen.
  //
  // Earlier attempt used CSS `aspectRatio` + `maxHeight` together, which
  // clamps height but leaves width at the parent's full size — the box's
  // shape no longer matched the photo's real ratio, so the image ended up
  // small and pinned to one side with dead space next to it. Fix: compute
  // width AND height together in JS from the same ratio, so the box is
  // always exactly the photo's shape, then center that box horizontally.
  const [imgRatio, setImgRatio] = useState<number | null>(null);
  const cardWidth = Dimensions.get('window').width - 36; // matches scroll's 18px side padding
  const HERO_MAX_H = 320;
  const HERO_MIN_H = 200;
  let imgBoxWidth = cardWidth;
  let imgBoxHeight = 220;
  // Settings -> General -> Product Image Ratio -> "App — Home & Shop".
  // When the admin has picked a shape, the detail hero uses the SAME shape as
  // the Home/Shop cards (full card width, photo cropped to fill), so tapping a
  // card opens a picture that looks the same. Left unselected → fall back to
  // the auto-fit below, sized from the photo's own ratio.
  const settingRatio = useProductImageRatio();
  if (settingRatio) {
    imgBoxWidth = cardWidth;
    imgBoxHeight = cardWidth / settingRatio;
  } else if (imgRatio) {
    imgBoxHeight = cardWidth / imgRatio;
    if (imgBoxHeight > HERO_MAX_H) {
      imgBoxHeight = HERO_MAX_H;
      imgBoxWidth = imgBoxHeight * imgRatio; // shrink width to match — keeps the box's aspect identical to the photo's
    } else if (imgBoxHeight < HERO_MIN_H) {
      imgBoxHeight = HERO_MIN_H;
      imgBoxWidth = Math.min(cardWidth, imgBoxHeight * imgRatio);
    }
  }

  /**
   * One product, not the catalogue.
   *
   * cache-first on purpose: the grid the user just tapped has already put this
   * product in the cache, complete, so this resolves without a request and the
   * screen paints at once. The app-wide default is cache-and-network, which
   * would make `loading` true on every mount and show the spinner below over
   * data that was ready to draw. Prices are not risked by this — add-to-cart
   * resolves the real rate through RESOLVE_PRICE with network-only.
   */
  const { data, loading } = useQuery(GET_PRODUCT_BY_ID, {
    variables: { id: productId, adminId: adminid },
    skip: !productId,
    fetchPolicy: 'cache-first',
  });

  const { data: accountData } = useQuery(GET_ACCOUNT, {
    variables: { id: user?.id, adminId: adminid },
    skip: !user?.id || !adminid,
  });
  const partyAccount = (accountData as any)?.getAccountById;

  const fetchedProduct = (data as any)?.getProductServiceById;
  const product = fetchedProduct ?? DUMMY_PRODUCT;

  // Full gallery — same fallback as the website: imageurls[] if the admin
  // uploaded more than one photo, otherwise just the single imageurl, or
  // nothing at all (falls back to the decorative icon tile below).
  const galleryImages: string[] = product.imageurls?.length ? product.imageurls : product.imageurl ? [product.imageurl] : [];
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  useEffect(() => { setActiveImageIdx(0); }, [product.id]);
  const mainImage = galleryImages[activeImageIdx] ?? galleryImages[0];

  // Image slider: swipe the hero (paging), tap an arrow/dot/thumbnail — all
  // drive the same index. Only kicks in when there's more than one photo.
  const hasSlider = galleryImages.length > 1;
  const sliderRef = useRef<ScrollView>(null);
  const thumbStripRef = useRef<ScrollView>(null);
  const goToImage = (i: number, animated = true) => {
    const n = galleryImages.length;
    if (!n) return;
    const next = ((i % n) + n) % n;
    setActiveImageIdx(next);
    sliderRef.current?.scrollTo({ x: next * imgBoxWidth, animated });
  };
  // Box width can change once the first photo's ratio is measured — keep the
  // slider on the same page instead of drifting between two photos.
  useEffect(() => {
    sliderRef.current?.scrollTo({ x: activeImageIdx * imgBoxWidth, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgBoxWidth]);
  // Keep the active thumbnail in view (thumb 56 + gap 10).
  useEffect(() => {
    if (!hasSlider) return;
    thumbStripRef.current?.scrollTo({ x: Math.max(0, activeImageIdx * 66 - cardWidth / 2 + 28), animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeImageIdx, hasSlider]);

  // New PRODUCT → forget the last one's measured ratio so we don't render it
  // with the wrong box size for a split second before onLoad fires again.
  // Deliberately NOT keyed on `mainImage`/thumbnail taps — resetting on every
  // gallery-thumbnail switch collapsed the box back to the default size and
  // then snapped to the new ratio once onLoad fired, which reflowed
  // everything below it and looked like the whole screen refreshing.
  // Keeping the previous ratio while the next photo loads makes the resize
  // (if any) subtle instead of a visible jump.
  useEffect(() => { setImgRatio(null); }, [product.id]);

  const variant = product.productvariants?.[selectedVariantIdx];
  const unitprice = variant?.unitprices?.[selectedUnitIdx] ?? variant?.unitprices?.[0];
  // Party's assigned price list rate for the selected unit (customer /
  // channel / region). Falls back to the product's own unit price.
  const { data: resolvedData } = useQuery(RESOLVE_PRICE, {
    variables: {
      productid: product.id,
      variantid: variant?.id,
      unitid: unitprice?.unitid?.id,
      adminid: adminid || null,
      accountid: user?.id ?? null,
      channelid: partyAccount?.channel?.id ?? null,
      region: partyAccount?.region ?? null,
    },
    skip: !fetchedProduct || !variant?.id || !unitprice?.unitid?.id || !user?.id,
    fetchPolicy: 'network-only',
  });
  const resolvedRate = (resolvedData as any)?.resolvePrice?.rate;
  const price = resolvedRate != null ? resolvedRate : resolveUnitPrice(unitprice);
  const mrp = unitprice?.mrp ?? 0;
  const hasMrp = mrp > 0;
  const hasDiscount = hasMrp && mrp > price;
  const discountPct = hasDiscount ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const inStock = (variant?.currentstock ?? 0) > 0;
  const multiUnit = (variant?.unitprices?.length ?? 0) > 1;

  const cartQty = cartItems.find(
    i => i.productId === product.id && i.variantId === variant?.id && i.unitId === unitprice?.unitid?.id,
  )?.qty ?? 0;

  // "Restrict quantity by stock": packs of this unit the cart may hold in
  // total (Infinity when the setting is off). Other units of the same variant
  // already in the cart count against the same stock.
  const baseqty = baseQtyOf(variant, unitprice?.unitid?.id, unitprice?.quantity);
  const maxPacks = maxPacksFor({
    restrict: restrictQty,
    stock: stockOf(variant),
    baseqty,
    items: cartItems,
    productId: product.id,
    variantId: variant?.id,
    unitId: unitprice?.unitid?.id,
  });
  const canAdd = cartQty < maxPacks;

  const handleAdd = async () => {
    if (!variant || !unitprice || !canAdd) return;
    let rate = price;
    let disc = unitprice.discount ?? 0;
    if (unitprice.unitid?.id) {
      try {
        const { data: pd } = await apolloClient.query({
          query: RESOLVE_PRICE,
          variables: {
            productid: product.id,
            variantid: variant.id,
            unitid: unitprice.unitid.id,
            adminid: adminid || null,
            accountid: user?.id ?? null,
            channelid: partyAccount?.channel?.id ?? null,
            region: partyAccount?.region ?? null,
          },
          fetchPolicy: 'network-only',
        });
        const rp = (pd as any)?.resolvePrice;
        if (rp) {
          if (rp.rate != null) rate = rp.rate;
          // Only override the base unit discount when resolvePrice returns a
          // real party/channel discount. A null/zero result must NOT wipe the
          // product's own unit discount.
          disc = Number(rp.discount) || 0;
        }
      } catch (e) {
        console.warn('[resolvePrice]', e);
      }
    }
    dispatch(addToCart({
      productId: product.id,
      productName: product.name,
      variantId: variant.id,
      variantName: variant.name,
      unitId: unitprice.unitid?.id,
      unitName: unitprice.unitid?.unitname,
      unitqty: unitprice.quantity ?? 1,
      imageUrl: product.imageurl,
      qty: 1, rate, discount: disc,
      gst: variant.gst ?? 0,
      amount: (rate - disc) * 1,
      stock: stockOf(variant),
      baseqty,
    }));
  };

  const handleQty = (delta: number) => {
    if (!variant) return;
    if (delta > 0 && !canAdd) return;
    dispatch(updateQty({ productId: product.id, variantId: variant.id, unitId: unitprice?.unitid?.id, qty: cartQty + delta }));
  };

  const selectVariant = (idx: number) => {
    setSelectedVariantIdx(idx);
    setSelectedUnitIdx(0);
  };

  // Only when there is genuinely nothing to draw yet.
  if (loading && !fetchedProduct) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />
        <BackHeader label="Product" />
        <View style={styles.loadingWrap}>
          <Icon name="package-variant-closed" size={48} color={colors.border} />
          <Text style={[styles.loadingText, { color: colors.subText }]}>Loading product…</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <LinearGradient colors={colors.appGradient} style={StyleSheet.absoluteFill} />

      <BackHeader label={product.name} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, whatsappNumber ? { paddingBottom: 96 } : null]}>

        {/* Product image */}
        <Animated.View entering={FadeInUp.duration(400).delay(40)} style={[styles.imgCard, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}>
          <View
            style={[
              styles.imgWrap,
              {
                backgroundColor: colors.brandSoft,
                width: imgBoxWidth,
                height: imgBoxHeight,
                alignSelf: 'center', // centers the box itself when it's narrower than the card (capped-height photos)
              },
            ]}
          >
            {hasSlider
              ? (
                <ScrollView
                  ref={sliderRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  style={{ width: imgBoxWidth, height: imgBoxHeight }}
                  onMomentumScrollEnd={(e) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / imgBoxWidth);
                    if (idx !== activeImageIdx) setActiveImageIdx(Math.max(0, Math.min(galleryImages.length - 1, idx)));
                  }}
                >
                  {galleryImages.map((uri, i) => (
                    <View key={`${uri}-${i}`} style={{ width: imgBoxWidth, height: imgBoxHeight, justifyContent: 'center', alignItems: 'center' }}>
                      <AppImage
                        uri={uri}
                        width={IMG.full}
                        style={styles.img}
                        resizeMode="cover"
                        // The box is sized from the FIRST photo only, so swiping
                        // never makes the hero jump between different shapes.
                        onAspectRatio={i === 0 ? setImgRatio : undefined}
                        fallback={<Icon name="package-variant-closed" size={72} color={colors.brand} />}
                      />
                    </View>
                  ))}
                </ScrollView>
              )
              : mainImage
              ? (
                <AppImage
                  uri={mainImage}
                  width={IMG.full}
                  style={styles.img}
                  resizeMode="cover"
                  onAspectRatio={setImgRatio}
                  fallback={<Icon name="package-variant-closed" size={72} color={colors.brand} />}
                />
              )
              : <Icon name="package-variant-closed" size={72} color={colors.brand} />
            }
          </View>
          {hasSlider && (
            <>
              <Pressable
                onPress={() => goToImage(activeImageIdx - 1)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Previous image"
                style={({ pressed }) => [styles.sliderArrow, { left: 10, backgroundColor: colors.cardGlass, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="chevron-left" size={22} color={colors.brand} />
              </Pressable>
              <Pressable
                onPress={() => goToImage(activeImageIdx + 1)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Next image"
                style={({ pressed }) => [styles.sliderArrow, { right: 10, backgroundColor: colors.cardGlass, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="chevron-right" size={22} color={colors.brand} />
              </Pressable>
              <View pointerEvents="none" style={[styles.dotRow, { bottom: inStock ? 12 : 44 }]}>
                {galleryImages.map((uri, i) => (
                  <View
                    key={`dot-${uri}-${i}`}
                    style={[styles.dot, i === activeImageIdx ? { width: 16, backgroundColor: colors.brand } : { backgroundColor: 'rgba(0,0,0,0.25)' }]}
                  />
                ))}
              </View>
            </>
          )}
          {/* Save the photo. Our own uploads get "?download=1" so the server
              sends the original as an attachment and the phone's browser
              saves it to Downloads; no extra native module needed. */}
          {allowImageDownload && !!mainImage && (
            <Pressable
              onPress={() => {
                const isOwnUpload = mainImage.includes('/uploads/');
                const url = isOwnUpload
                  ? `${mainImage}${mainImage.includes('?') ? '&' : '?'}download=1`
                  : mainImage;
                Linking.openURL(url).catch(() => {});
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Download image"
              style={({ pressed }) => [
                styles.downloadBtn,
                {
                  backgroundColor: colors.cardGlass,
                  borderColor: colors.border,
                  bottom: inStock ? 12 : 44, // sit above the Out of Stock strip
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Icon name="download" size={20} color={colors.brand} />
            </Pressable>
          )}
          {!inStock && (
            <View style={styles.oosOverlay}>
              <Text style={styles.oosText}>Out of Stock</Text>
            </View>
          )}
        </Animated.View>

        {/* Gallery thumbnails — only worth showing once there's more than
            one photo to switch between. */}
        {galleryImages.length > 1 && (
          <Animated.View entering={FadeInUp.duration(400).delay(60)}>
          <ScrollView ref={thumbStripRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
            {galleryImages.map((uri, i) => (
              <Pressable
                key={`${uri}-${i}`}
                onPress={() => goToImage(i)}
                style={[
                  styles.thumb,
                  { borderColor: i === activeImageIdx ? colors.brand : colors.border },
                ]}
              >
                <AppImage uri={uri} width={IMG.product} style={styles.thumbImg} resizeMode="cover" />
              </Pressable>
            ))}
          </ScrollView>
          </Animated.View>
        )}

        {/* Name + category + price */}
        <Animated.View entering={FadeInUp.duration(400).delay(80)} style={styles.infoBlock}>
          {product.categoryid?.categoryname && (
            <Text style={[styles.category, { color: colors.brand }]}>{product.categoryid.categoryname}</Text>
          )}
          <Text style={[styles.productName, { color: colors.text }]}>{product.name}</Text>

          {showPrice && (
            <View style={styles.priceRow}>
              <Text style={[styles.price, { color: colors.brand }]}>{formatCatalogINR(price)}</Text>
              {hasMrp && (
                <Text style={[styles.mrp, { color: colors.subText }]}>{formatCatalogINR(mrp)}</Text>
              )}
              {hasDiscount && (
                <View style={[styles.discountBadge, { backgroundColor: '#22c55e22' }]}>
                  <Text style={[styles.discountText, { color: '#16a34a' }]}>{discountPct}% OFF</Text>
                </View>
              )}
            </View>
          )}

          {showStock && (
            <View style={styles.stockRow}>
              <Icon
                name={inStock ? 'check-circle-outline' : 'close-circle-outline'}
                size={14}
                color={inStock ? '#22c55e' : '#ef4444'}
              />
              <Text style={[styles.stockText, { color: inStock ? '#22c55e' : '#ef4444' }]}>
                {inStock ? `In stock (${variant?.currentstock ?? 0} units)` : 'Out of stock'}
              </Text>
            </View>
          )}
        </Animated.View>

        {/* Variants (Pack Size) */}
        {(product.productvariants?.length ?? 0) > 1 && (
          <Animated.View entering={FadeInUp.duration(400).delay(120)}
            style={[styles.card, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>Pack Size</Text>
            <View style={styles.chipRow}>
              {product.productvariants.map((v: any, i: number) => {
                const active = i === selectedVariantIdx;
                const vUp = v.unitprices?.[0];
                const vPrice = resolveUnitPrice(vUp);
                return (
                  <Pressable
                    key={v.id}
                    style={[styles.variantChip, active
                      ? { backgroundColor: colors.brand, borderColor: colors.brand }
                      : { backgroundColor: colors.raisedSurface, borderColor: colors.border },
                    ]}
                    onPress={() => selectVariant(i)}
                  >
                    <Text style={[styles.variantChipText, { color: active ? colors.onBrand : colors.text }]}>{v.name}</Text>
                    {showPrice && (
                      <Text style={[styles.variantPrice, { color: active ? colors.onBrand + 'CC' : colors.subText }]}>
                        {formatCatalogINR(vPrice)}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        )}

        {/* Unit selection */}
        {multiUnit && (
          <Animated.View entering={FadeInUp.duration(400).delay(140)}
            style={[styles.card, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>Unit</Text>
            <View style={styles.chipRow}>
              {variant.unitprices.map((up: any, i: number) => {
                const active = i === selectedUnitIdx;
                const uPrice = resolveUnitPrice(up);
                const uMrp = up?.mrp ?? 0;
                const uHasDisc = uMrp > 0 && uMrp > uPrice;
                return (
                  <Pressable
                    key={`${up.unitid?.id ?? i}-${up.quantity ?? i}`}
                    style={[styles.unitChip, active
                      ? { backgroundColor: colors.brand, borderColor: colors.brand }
                      : { backgroundColor: colors.raisedSurface, borderColor: colors.border },
                    ]}
                    onPress={() => setSelectedUnitIdx(i)}
                  >
                    <Text style={[styles.unitChipLabel, { color: active ? colors.onBrand : colors.text }]}>
                      {getUnitLabel(up)}
                    </Text>
                    {showPrice && (
                      <Text style={[styles.unitChipPrice, { color: active ? colors.onBrand + 'CC' : colors.brand }]}>
                        {formatCatalogINR(uPrice)}
                      </Text>
                    )}
                    {showPrice && uHasDisc && (
                      <Text style={[styles.unitChipMrp, { color: active ? colors.onBrand + '8C' : colors.subText }]}>
                        {formatCatalogINR(uMrp)}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        )}

        {/* Description */}
        {product.description && (
          <Animated.View entering={FadeInUp.duration(400).delay(160)}
            style={[styles.card, { backgroundColor: colors.cardGlass, borderColor: colors.border }]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>Description</Text>
            <Text style={[styles.description, { color: colors.subText }]}>
              {String(product.description).split(URL_RE).map((part: string, i: number) =>
                i % 2 ? (
                  <Text key={i} style={{ color: colors.brand, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(part).catch(() => {})}>
                    {part}
                  </Text>
                ) : (
                  part
                )
              )}
            </Text>
          </Animated.View>
        )}

        {/* Add to cart */}
        <Animated.View entering={FadeInUp.duration(400).delay(200)} style={{ marginTop: 4, marginBottom: 32 }}>
          {cartQty === 0 ? (
            <Pressable
              style={[styles.addCartBtn, { backgroundColor: canAdd ? colors.brand : colors.border }]}
              onPress={handleAdd}
              disabled={!canAdd}
            >
              <Icon name="cart-plus" size={18} color={colors.onBrand} />
              <Text style={[styles.addCartText, { color: colors.onBrand }]}>{canAdd ? 'Add to Cart' : 'Out of Stock'}</Text>
            </Pressable>
          ) : (
            <View style={styles.cartControlWrap}>
              <Pressable
                style={[styles.cartBtn, { backgroundColor: colors.brandSoft, borderColor: colors.brand }]}
                onPress={() => handleQty(-1)}
              >
                <Icon name="minus" size={18} color={colors.brand} />
              </Pressable>
              <View style={[styles.cartQtyBox, { backgroundColor: colors.brand }]}>
                <Text style={[styles.cartQtyText, { color: colors.onBrand }]}>{cartQty}</Text>
                <Text style={[styles.cartQtyLabel, { color: colors.onBrand + 'CC' }]}>in cart</Text>
              </View>
              <Pressable
                style={[styles.cartBtn, { backgroundColor: colors.brandSoft, borderColor: colors.brand }, !canAdd && { opacity: 0.35 }]}
                onPress={() => handleQty(1)}
                disabled={!canAdd}
              >
                <Icon name="plus" size={18} color={colors.brand} />
              </Pressable>
            </View>
          )}
          {cartQty > 0 && (
            <Pressable
              style={[styles.goCartBtn, { borderColor: colors.brand }]}
              onPress={() => navigation.navigate('CartScreen')}
            >
              <Icon name="cart-outline" size={16} color={colors.brand} />
              <Text style={[styles.goCartText, { color: colors.brand }]}>Go to Cart</Text>
            </Pressable>
          )}
        </Animated.View>

      </ScrollView>

      {/* Floating WhatsApp chat about THIS product. The scroll content gets
          extra bottom room (see scroll padding) so it never sits on top of
          the Add to Cart controls at the end of the page. */}
      <WhatsAppChatButton message={productWhatsappMessage(product.name)} bottom={24} />
    </View>
  );
}

const URL_RE = /(https?:\/\/[^\s]+)/g;

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 24 },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 14, fontFamily: FONTS.regular },

  imgCard: {
    borderRadius: 24, borderWidth: 1, overflow: 'hidden', marginTop: 14, marginBottom: 16,
    shadowColor: COLORS.light.shadow,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2,
  },
  imgWrap: { height: 200, justifyContent: 'center', alignItems: 'center' },
  img: { ...StyleSheet.absoluteFillObject },
  oosOverlay: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)', paddingVertical: 8, alignItems: 'center',
  },
  oosText: { fontSize: 13, fontFamily: FONTS.bold, color: '#fff' },
  downloadBtn: {
    position: 'absolute', right: 12, width: 40, height: 40, borderRadius: 20, borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 4, elevation: 3,
  },

  thumbRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  sliderArrow: {
    position: 'absolute', top: '50%', marginTop: -17, width: 34, height: 34, borderRadius: 17,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  dotRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  thumb: { width: 56, height: 56, borderRadius: 12, borderWidth: 1.5, overflow: 'hidden' },
  thumbImg: { width: '100%', height: '100%' },

  infoBlock: { marginBottom: 14 },
  category: { fontSize: 12, fontFamily: FONTS.semiBold, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  productName: { fontSize: 20, fontFamily: FONTS.bold, lineHeight: 28, marginBottom: 10 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  price: { fontSize: 22, fontFamily: FONTS.bold },
  mrp: { fontSize: 15, fontFamily: FONTS.regular, textDecorationLine: 'line-through' },
  discountBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  discountText: { fontSize: 12, fontFamily: FONTS.bold },
  stockRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  stockText: { fontSize: 12, fontFamily: FONTS.semiBold },

  card: {
    borderRadius: 20, borderWidth: 1, padding: 16, marginBottom: 12,
    shadowColor: COLORS.light.shadow,
    shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  cardTitle: { fontSize: 14, fontFamily: FONTS.bold, marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },

  variantChip: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5,
    alignItems: 'center', minWidth: 80,
  },
  variantChipText: { fontSize: 13, fontFamily: FONTS.bold, marginBottom: 2 },
  variantPrice: { fontSize: 11, fontFamily: FONTS.regular },

  unitChip: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5,
    alignItems: 'center', minWidth: 80,
  },
  unitChipLabel: { fontSize: 13, fontFamily: FONTS.bold, marginBottom: 2 },
  unitChipPrice: { fontSize: 12, fontFamily: FONTS.semiBold },
  unitChipMrp: { fontSize: 10, fontFamily: FONTS.regular, textDecorationLine: 'line-through' },

  description: { fontSize: 13, fontFamily: FONTS.regular, lineHeight: 20 },

  cartControlWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  cartBtn: { width: 48, height: 48, borderRadius: 14, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center' },
  cartQtyBox: { paddingHorizontal: 24, paddingVertical: 10, borderRadius: 14, alignItems: 'center' },
  cartQtyText: { fontSize: 18, fontFamily: FONTS.bold },
  cartQtyLabel: { fontSize: 10, fontFamily: FONTS.semiBold },
  addCartBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 52, borderRadius: 16,
  },
  addCartText: { fontSize: 16, fontFamily: FONTS.bold },
  goCartBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 48, borderRadius: 16, borderWidth: 1.5, marginTop: 10,
  },
  goCartText: { fontSize: 15, fontFamily: FONTS.bold },
});
