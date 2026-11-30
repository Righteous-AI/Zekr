import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cloud.redseafire.zekr',
  appName: 'Zekr',
  webDir: 'dist',
  plugins: {
    // Bars hidden from the first frame; insets handled natively so the WebView is NOT padded by the
    // bar heights (that padding is what left a strip beside and below the clip). The viewport-fit
    // hint matches the meta tag in index.html.
    SystemBars: {
      hidden: true,
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
  },
  android: {
    minWebViewVersion: 93,
  },
};

export default config;
