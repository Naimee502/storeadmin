import React, { useContext, useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, UIManager, type StyleProp, type ViewStyle } from 'react-native';
import Video from 'react-native-video';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import DeviceInfo from 'react-native-device-info';
import { NavigationContext } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { IMG, useTheme } from '../config';
import { resolveMediaUrl } from '../config/apiconfig';
import { AppImage } from './appimage';

// react-native-video's native side only arrives with a full rebuild; without it the video is skipped.
const VIDEO_AVAILABLE = (() => {
  try {
    return !!UIManager.hasViewManagerConfig?.('RCTVideo');
  } catch {
    return false;
  }
})();

const youTubeId = (url: string) =>
  url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/)?.[1];

// YouTube rejects embeds with no referrer (error 153); apps send https://<bundle id>.
const EMBED_ORIGIN = `https://${DeviceInfo.getBundleId().toLowerCase()}`;
const embedHtml = (id: string) => `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body>
<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe>
</body></html>`;
// Keep the viewer in the app: the page may load only itself and the player frame.
const stayInApp = (r: ShouldStartLoadRequest) =>
  r.isTopFrame === false || r.url.startsWith(EMBED_ORIGIN) || r.url === 'about:blank';

type Props = { banner?: string | null; video?: string | null; style?: StyleProp<ViewStyle> };

/**
 * The open category's banner and video (admin: Category → Banner / Video),
 * above its products. The video waits for a tap and plays with sound and
 * controls, since it is usually a how-to (e.g. installation) clip.
 */
export const CategoryMedia: React.FC<Props> = ({ banner, video, style }) => {
  const { colors } = useTheme();
  const [ratio, setRatio] = useState(16 / 9);
  const [playing, setPlaying] = useState(false);

  // Stop the clip when another screen covers this one.
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    if (!navigation) return;
    const offBlur = navigation.addListener('blur', () => { setFocused(false); setPlaying(false); });
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    return () => { offBlur(); offFocus(); };
  }, [navigation]);

  const ytId = video ? youTubeId(video) : undefined;
  const showVideo = !!video && (!!ytId || VIDEO_AVAILABLE);
  if (!banner && !showVideo) return null;

  return (
    <View style={[styles.wrap, style]}>
      {banner ? (
        <AppImage
          uri={banner}
          width={IMG.banner}
          resizeMode="cover"
          onAspectRatio={(r) => { if (r > 0) setRatio(r); }}
          style={[styles.banner, { aspectRatio: ratio, backgroundColor: colors.softSurface }]}
        />
      ) : null}
      {showVideo ? (
        <View style={styles.video}>
          {playing && ytId ? (
            <WebView
              source={{ html: embedHtml(ytId), baseUrl: EMBED_ORIGIN }}
              style={styles.web}
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              setSupportMultipleWindows={false}
              onShouldStartLoadWithRequest={stayInApp}
            />
          ) : playing ? (
            <Video
              source={{ uri: resolveMediaUrl(video) }}
              style={StyleSheet.absoluteFill}
              resizeMode="contain"
              controls
              paused={!focused}
              playInBackground={false}
              onEnd={() => setPlaying(false)}
              onError={() => setPlaying(false)}
            />
          ) : (
            <Pressable onPress={() => setPlaying(true)} style={styles.poster} accessibilityLabel="Play video">
              {banner ? <AppImage uri={banner} width={IMG.banner} resizeMode="cover" style={[StyleSheet.absoluteFill, styles.dim]} /> : null}
              <View style={[styles.play, { backgroundColor: colors.brand }]}>
                <Icon name="play" size={34} color={colors.onBrand} />
              </View>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // Same 12 px as between product cards.
  wrap: { gap: 12, marginBottom: 12 },
  banner: { width: '100%', borderRadius: 16 },
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' },
  poster: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.45 },
  web: { flex: 1, backgroundColor: '#000' },
  play: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
});
