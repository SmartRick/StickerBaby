import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Session } from './protocol';
const KEY = 'stickerbaby-session-v1';
export async function saveSession(session: Session | null) {
  if (Platform.OS === 'web') {
    if (typeof sessionStorage !== 'undefined') {
      if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
      else sessionStorage.removeItem(KEY);
    }
    return;
  }
  if (session) await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  else await SecureStore.deleteItemAsync(KEY);
}
export async function loadSession(): Promise<Session | null> {
  try {
    const raw = Platform.OS === 'web' ? (typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(KEY)) : await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return value?.token && value?.device?.host && value?.device?.id ? value : null;
  } catch { return null; }
}
