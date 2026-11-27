import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cloud.redseafire.zekr',
  appName: 'Zekr',
  webDir: 'dist',
  android: {
    minWebViewVersion: 93,
  },
};

export default config;
