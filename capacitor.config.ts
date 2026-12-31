import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.joule.tracker',
  appName: 'Joule',
  webDir: 'dist',
  backgroundColor: '#0D0F15',
  android: {
    backgroundColor: '#0D0F15',
    allowMixedContent: false,
  },
};

export default config;
