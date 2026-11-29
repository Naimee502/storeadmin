// client/apolloClient.ts
import { ApolloClient, InMemoryCache, from, Observable } from '@apollo/client';
import createUploadLink from 'apollo-upload-client/createUploadLink.mjs';
import { setContext } from '@apollo/client/link/context';
import { onError } from '@apollo/client/link/error';
import { API_CONFIG } from '../config/apiconfig';
import { offlineLink } from '../offline/offlinelink';
import { getPlatformKey } from './platformkey';

// Create the upload link
const httpLink = createUploadLink({
  uri: API_CONFIG.GRAPHQL_URL, // dev → local, build → live (see config/apiconfig.ts)
});

// Set custom headers
const authLink = setContext((_, { headers }) => {
  const branchid = localStorage.getItem('branchid');
  const accessToken = localStorage.getItem('accessToken');

  return {
    headers: {
      ...headers,
      'x-branch-id': branchid ?? '',
      authorization: accessToken ? `Bearer ${accessToken}` : '',
      ...(getPlatformKey() ? { 'x-platform-key': getPlatformKey() } : {}),
    },
  };
});

// Handle Token Refresh on Error
const errorLink = onError(({ graphQLErrors, networkError, operation, forward }) => {
  if (graphQLErrors) {
    for (let err of graphQLErrors) {
      // Subscription ended: sign out now; the admin's next login opens the subscription page.
      if (err.extensions?.code === 'SUBSCRIPTION_EXPIRED') {
        if (!window.location.pathname.startsWith('/login')) {
          ['accessToken', 'isAuthenticated', 'branchid', 'adminid', 'persist:root'].forEach((k) => localStorage.removeItem(k));
          window.location.assign('/login?expired=1');
        }
        return;
      }
      if (err.extensions?.code === 'UNAUTHENTICATED' || err.message === 'Not authenticated') {
        // Handle token refresh - simplified example
        // In a real app, you'd call /refresh_token here
        return new Observable(observer => {
          fetch(`${API_CONFIG.SERVER_URL}/refresh_token`, { method: "POST", credentials: "include" })
            .then(res => res.json())
            .then(data => {
              if (data.ok && data.accessToken) {
                localStorage.setItem("accessToken", data.accessToken);

                // Retry the failed operation
                const oldHeaders = operation.getContext().headers;
                operation.setContext({
                  headers: {
                    ...oldHeaders,
                    authorization: `Bearer ${data.accessToken}`,
                  },
                });

                const subscriber = {
                  next: observer.next.bind(observer),
                  error: observer.error.bind(observer),
                  complete: observer.complete.bind(observer),
                };

                forward(operation).subscribe(subscriber);
              } else {
                observer.error(err);
              }
            })
            .catch(error => {
              observer.error(error);
            });
        });
      }
    }
  }
});

// Combine links
const client = new ApolloClient({
  // The offline link forwards every operation untouched while offline billing is off.
  link: from([errorLink, authLink, offlineLink, httpLink]),
  cache: new InMemoryCache(),
});

export default client;
