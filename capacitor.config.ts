import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.joule.tracker',
  appName: 'Joule',
  webDir: 'dist',
  backgroundColor: '#161A25',
  android: {
    backgroundColor: '#161A25',
    allowMixedContent: false,
  },
};

export default config;
