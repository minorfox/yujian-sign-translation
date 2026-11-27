import AsyncStorage from '@react-native-async-storage/async-storage';

import { AppSettings, DEFAULT_SETTINGS, HistoryItem } from './types';

const HISTORY_KEY = '@yujian/history';
const SETTINGS_KEY = '@yujian/settings';

export async function loadHistory(): Promise<HistoryItem[]> {
  try {
    const value = await AsyncStorage.getItem(HISTORY_KEY);
    return value ? (JSON.parse(value) as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveHistory(items: HistoryItem[]): Promise<void> {
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 50)));
}

export async function clearHistory(): Promise<void> {
  await AsyncStorage.removeItem(HISTORY_KEY);
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const value = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!value) return DEFAULT_SETTINGS;
    const stored = JSON.parse(value) as Partial<AppSettings> & { apiBaseUrl?: string };
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      translationApiUrl: stored.translationApiUrl || stored.apiBaseUrl || '',
      generationApiUrl: stored.generationApiUrl || stored.apiBaseUrl || '',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
