import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.misfinanzas.personales',
  appName: 'Mis Finanzas',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#0f172a",
      showSpinner: false
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#2563eb'
    }
  }
};

export default config;
