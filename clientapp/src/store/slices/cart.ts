import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { logout } from './auth';
import { clearTenant } from './tenant';

export interface CartItem {
  productId: string;
  productName: string;
  variantId: string;
  variantName: string;
  unitId?: string;
  unitName?: string;
  unitqty?: number;
  imageUrl?: string;
  qty: number;
  rate: number;
  discount: number;
  gst: number;
  amount: number;
  /** Variant stock in BASE units when the line was added — for the stock cap. */
  stock?: number;
  /** Base units one pack of this line uses up (unit quantity x conversion factor). */
  baseqty?: number;
}

interface CartState {
  items: CartItem[];
  partyId?: string;
  partyName?: string;
  // Route context when the order is taken while working a route (drives the
  // "On Route" split + visit records in the admin field report).
  routeId?: string;
  routeDay?: string;
  // 'phone' when the salesman books it on a call without being at the shop.
  orderSource?: 'phone';
}

const initialState: CartState = { items: [] };

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart: (state, action: PayloadAction<CartItem>) => {
      const idx = state.items.findIndex(
        i => i.productId === action.payload.productId &&
             i.variantId === action.payload.variantId &&
             i.unitId    === action.payload.unitId
      );
      if (idx >= 0) {
        state.items[idx].qty    += action.payload.qty;
        state.items[idx].amount  = (state.items[idx].rate - (state.items[idx].discount ?? 0)) * state.items[idx].qty;
      } else {
        state.items.push(action.payload);
      }
    },
    updateQty: (state, action: PayloadAction<{ productId: string; variantId: string; unitId?: string; qty: number }>) => {
      const { productId, variantId, unitId, qty } = action.payload;
      const idx = state.items.findIndex(
        i => i.productId === productId && i.variantId === variantId && i.unitId === unitId
      );
      if (idx < 0) return;
      if (qty <= 0) {
        state.items.splice(idx, 1);
      } else {
        state.items[idx].qty    = qty;
        state.items[idx].amount = (state.items[idx].rate - (state.items[idx].discount ?? 0)) * qty;
      }
    },
    removeFromCart: (state, action: PayloadAction<{ productId: string; variantId: string; unitId?: string }>) => {
      state.items = state.items.filter(
        i => !(i.productId === action.payload.productId &&
               i.variantId === action.payload.variantId &&
               i.unitId    === action.payload.unitId)
      );
    },
    clearCart: state => {
      state.items = [];
      state.partyId   = undefined;
      state.partyName = undefined;
      state.routeId   = undefined;
      state.routeDay  = undefined;
      state.orderSource = undefined;
    },
    setCartParty: (state, action: PayloadAction<{ partyId: string; partyName: string; routeId?: string; routeDay?: string; orderSource?: 'phone' }>) => {
      state.partyId   = action.payload.partyId;
      state.partyName = action.payload.partyName;
      state.routeId   = action.payload.routeId;
      state.routeDay  = action.payload.routeDay;
      state.orderSource = action.payload.orderSource;
      state.items     = [];
    },
  },
  // The cart is persisted now, so it must not carry over to the next user who
  // logs in on this device, or across a business reset.
  extraReducers: builder => {
    builder
      .addCase(logout, () => initialState)
      .addCase(clearTenant, () => initialState);
  },
});

export const { addToCart, updateQty, removeFromCart, clearCart, setCartParty } = cartSlice.actions;
export default cartSlice.reducer;
