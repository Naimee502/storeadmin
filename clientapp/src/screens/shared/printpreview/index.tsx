import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, StatusBar, ActivityIndicator, Alert, Linking, NativeModules } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import { FONTS, useTheme } from '../../../config';
import { API_CONFIG } from '../../../config/apiconfig';
import { AppButton, BackHeader } from '../../../components';

const TIMEOUT_MS = 20000;

/** A server print page (order, bill, job sheet, prescription) shown inside the app and shared as a PDF file. */
export default function PrintPreview() {
  const { path = '', title = 'Document' } = useRoute<any>().params ?? {};
  const url = `${API_CONFIG.GRAPHQL_URL.replace(/\/graphql$/, '')}${path}`;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: abort.signal });
      const text = await res.text();
      if (!res.ok) throw new Error(res.status === 404 ? 'This print link has expired. Go back and open it again.' : `Server error (${res.status}).`);
      // The page's own print button only works in a browser.
      setHtml(text.replace('</head>', '<style>.bar{display:none}</style></head>'));
    } catch (e: any) {
      setError(abort.signal.aborted || /network/i.test(e?.message || '') ? 'Could not reach the server. Check your connection.' : e?.message || 'Could not open the document.');
    } finally {
      clearTimeout(timer);
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);

  // Android prints from the app; iOS has no print module, so it uses the browser page.
  const print = () =>
    (NativeModules.DocPrint ? NativeModules.DocPrint.print(html, String(title)) : Linking.openURL(url))
      .catch((e: any) => Alert.alert('Could not print', e?.message || 'Please try again.'));

  const share = async () => {
    setSharing(true);
    try {
      // Loaded on tap: a build without these native modules still opens the preview.
      const { generatePDF } = require('react-native-html-to-pdf');
      const Share = require('react-native-share').default;
      // A4 in points.
      const { filePath } = await generatePDF({ html, fileName: String(title).replace(/[^\w-]+/g, '-'), width: 595, height: 842 });
      await Share.open({ url: `file://${filePath}`, type: 'application/pdf', title: String(title), failOnCancel: false });
    } catch (e: any) {
      Alert.alert('Could not share PDF', e?.message || 'Please try again.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      <BackHeader label={title} />
      {html ? (
        <WebView source={{ html }} originWhitelist={['*']} style={styles.web} javaScriptEnabled={false} scalesPageToFit setBuiltInZoomControls setDisplayZoomControls={false} />
      ) : (
        <View style={styles.center}>
          {error ? (
            <>
              <Text style={[styles.error, { color: colors.subText }]}>{error}</Text>
              <AppButton title="Try Again" onPress={load} style={styles.retry} />
            </>
          ) : <ActivityIndicator size="large" color={colors.brand} />}
        </View>
      )}
      {!!html && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 8, borderTopColor: colors.border }]}>
          <AppButton title="Print" variant="outline" onPress={print} style={styles.flex} />
          <AppButton title="Share PDF" onPress={share} loading={sharing} style={styles.flex} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  web: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  error: { fontSize: 14, fontFamily: FONTS.regular, textAlign: 'center' },
  retry: { width: 160, marginTop: 16 },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth },
});
