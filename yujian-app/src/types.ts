export type AppTab = 'home' | 'recognize' | 'generate' | 'history' | 'settings';

export type HistoryKind = 'recognize' | 'generate';

export type HistoryItem = {
  id: string;
  kind: HistoryKind;
  input: string;
  output: string;
  createdAt: string;
};

export type AppSettings = {
  demoMode: boolean;
  translationApiUrl: string;
  generationApiUrl: string;
  hapticsEnabled: boolean;
  autoSpeak: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  demoMode: true,
  translationApiUrl: '',
  generationApiUrl: '',
  hapticsEnabled: true,
  autoSpeak: false,
};
