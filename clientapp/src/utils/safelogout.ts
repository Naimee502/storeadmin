import { Alert, AppState, InteractionManager } from 'react-native';
import { logout } from '../store/slices';
import { apolloClient, getAuthToken } from '../apollo/client';

let inFlight = false;

/**
 * Logout without the Android Fabric crash
 * ("Cannot remove child at index 0 … / FragmentManager is already executing transactions").
 *
 * The crash happened because the tree was torn down twice, back to back, while
 * the confirm modal / drawer were still animating closed:
 *   1. dispatch(logout()) → user=null → ProtectedNavigator swapped its screen
 *   2. signOut()          → root swapped Protected → Public
 * Now: wait for the modal + drawer close animations to finish, swap the root
 * ONCE (signOut), and only clear the Redux user after that tree is gone.
 */
export function safeLogout(dispatch: (a: any) => any, signOut: () => any | Promise<any>) {
  if (inFlight) return;
  inFlight = true;
  InteractionManager.runAfterInteractions(() => {
    // Modal fade + drawer slide are ~300 ms; let both fully finish.
    setTimeout(async () => {
      try {
        await signOut();
      } finally {
        setTimeout(() => {
          dispatch(logout());
          // Unsynced offline work is kept apart; only cached reads go.
          apolloClient.clearStore().catch(() => {});
          inFlight = false;
        }, 400);
      }
    }, 350);
  });
}

// Set by the auth provider, so the network layer can sign the device out.
let signOutRef: (() => any) | null = null;
export const setSignOut = (fn: () => any) => { signOutRef = fn; };

/** The server says the business subscription has ended: sign this device out. */
export function forceSignOut(dispatch: (a: any) => any) {
  if (signOutRef) safeLogout(dispatch, signOutRef);
}

let endedToken: string | null = null;
const showAlert = Alert.alert.bind(Alert);
// Android shows one alert at a time: a screen's own error must not replace the session message.
Alert.alert = (...args: Parameters<typeof showAlert>) => {
  if (!endedToken || endedToken !== getAuthToken()) showAlert(...args);
};

/** Token expired: one message, OK signs out to the login screen. */
export function sessionExpired(errors: any, usedToken: string | null) {
  const ended = (errors || []).some((e: any) => e?.extensions?.code === 'UNAUTHENTICATED' && /sign in again/i.test(e?.message || ''));
  // A late answer to an older login's request is ignored.
  if (!ended || !usedToken || usedToken !== getAuthToken() || usedToken === endedToken) return;
  if (AppState.currentState !== 'active') return;
  endedToken = usedToken;
  const { store } = require('../store/store');
  showAlert('Session expired', 'Please sign in again.', [{ text: 'OK', onPress: () => forceSignOut(store.dispatch) }]);
}
