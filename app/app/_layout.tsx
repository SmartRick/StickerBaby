import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
void SplashScreen.preventAutoHideAsync();
export default function RootLayout() {
  const [mounted, setMounted] = useState(false);
  const [loaded, error] = useFonts({
    BabyRegular: require('../assets/fonts/body-regular.ttf'),
    BabyBold: require('../assets/fonts/body-bold.ttf'),
  });
  useEffect(() => { if (loaded || error) void SplashScreen.hideAsync(); }, [loaded, error]);
  useEffect(() => { setMounted(true); }, []);
  // Expo font availability differs between static HTML and a fresh browser.
  // Render the same initial tree before mounting the app on either platform.
  if (!mounted || (!loaded && !error)) return null;
  return <><StatusBar style="dark" /><Stack screenOptions={{ headerShown: false }} /></>;
}
