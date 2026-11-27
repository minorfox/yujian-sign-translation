import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Check, Pause, Play, RotateCcw, Sparkles } from 'lucide-react-native';

import { createSignTask, waitForSignTask } from '../api';
import { AppButton, DemoAvatar } from '../components';
import { colors, spacing } from '../theme';
import { AppSettings, HistoryItem } from '../types';

type Props = {
  settings: AppSettings;
  onAddHistory: (item: HistoryItem) => void;
};

const QUICK_PHRASES = ['你好，很高兴认识你', '请问需要帮助吗', '谢谢你的理解', '我们保持联系'];

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function GenerateScreen({ settings, onAddHistory }: Props) {
  const [text, setText] = useState('');
  const [submittedText, setSubmittedText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [complete, setComplete] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('等待输入文字');
  const [playing, setPlaying] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const player = useVideoPlayer(videoUrl, (instance) => {
    instance.loop = true;
  });

  const feedback = async (success = false) => {
    if (!settings.hapticsEnabled) return;
    if (success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  };

  const updateProgress = (value: number, message: string) => {
    setProgress(value);
    setStatus(message);
  };

  const generate = async () => {
    const value = text.trim();
    if (!value || generating) return;
    setSubmittedText(value);
    setGenerating(true);
    setComplete(false);
    setPlaying(false);
    setVideoUrl(null);
    updateProgress(8, '正在分析中文语义');
    await feedback();
    try {
      if (settings.demoMode) {
        await wait(700);
        updateProgress(38, '正在转换手语表达顺序');
        await wait(800);
        updateProgress(72, '正在生成 3D 人体动作');
        await wait(850);
      } else {
        if (!settings.generationApiUrl.trim()) throw new Error('请先在设置中填写 3D 生成服务地址');
        const taskId = await createSignTask(settings.generationApiUrl, value);
        const generatedUrl = await waitForSignTask(settings.generationApiUrl, taskId, updateProgress);
        setVideoUrl(generatedUrl);
      }
      updateProgress(100, '手语动画已生成');
      setComplete(true);
      setPlaying(true);
      onAddHistory({
        id: `${Date.now()}`,
        kind: 'generate',
        input: value,
        output: value,
        createdAt: new Date().toISOString(),
      });
      await feedback(true);
    } catch (error) {
      updateProgress(0, '生成失败');
      Alert.alert('生成失败', error instanceof Error ? error.message : '未知错误');
    } finally {
      setGenerating(false);
    }
  };

  const togglePlayback = () => {
    if (!complete) return;
    if (videoUrl) {
      if (playing) player.pause();
      else player.play();
    }
    setPlaying((value) => !value);
  };

  const reset = () => {
    player.pause();
    setText('');
    setSubmittedText('');
    setComplete(false);
    setPlaying(false);
    setProgress(0);
    setStatus('等待输入文字');
    setVideoUrl(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Text style={styles.title}>生成手语</Text>
          <Text style={styles.subtitle}>输入中文内容，生成对应的 3D 手语表达。</Text>
        </View>

        <View style={styles.inputPanel}>
          <View style={styles.inputHeader}>
            <Text style={styles.inputLabel}>输入内容</Text>
            <Text style={styles.counter}>{text.length}/100</Text>
          </View>
          <TextInput
            accessibilityLabel="要生成手语的文字"
            multiline
            maxLength={100}
            value={text}
            onChangeText={setText}
            placeholder="请输入需要表达的内容"
            placeholderTextColor="#91A09C"
            style={styles.textInput}
            textAlignVertical="top"
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.phraseRow}>
            {QUICK_PHRASES.map((phrase) => (
              <Pressable key={phrase} style={({ pressed }) => [styles.phrase, pressed && styles.pressed]} onPress={() => setText(phrase)}>
                <Text style={styles.phraseText}>{phrase}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <AppButton
          label={generating ? '正在生成' : '生成手语动画'}
          icon={Sparkles}
          onPress={generate}
          disabled={!text.trim() || generating}
        />

        <View style={styles.progressPanel}>
          <View style={styles.progressMeta}>
            <View style={styles.statusGroup}>
              {complete ? <Check size={18} color={colors.mintStrong} /> : <View style={styles.statusDot} />}
              <Text style={styles.statusText}>{status}</Text>
            </View>
            <Text style={styles.progressNumber}>{progress}%</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
        </View>

        {videoUrl ? (
          <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />
        ) : (
          <DemoAvatar active={playing} />
        )}

        {complete ? (
          <View style={styles.completePanel}>
            <Text style={styles.completeLabel}>已生成内容</Text>
            <Text style={styles.completeText}>{submittedText}</Text>
            <View style={styles.actions}>
              <AppButton
                label={playing ? '暂停' : '播放'}
                icon={playing ? Pause : Play}
                onPress={togglePlayback}
                style={styles.flexButton}
              />
              <AppButton label="重新输入" icon={RotateCcw} tone="secondary" onPress={reset} style={styles.flexButton} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  heading: { marginBottom: spacing.xs },
  title: { color: colors.ink, fontSize: 27, fontWeight: '900' },
  subtitle: { color: colors.inkMuted, fontSize: 13, marginTop: spacing.xs },
  inputPanel: { backgroundColor: colors.white, borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: spacing.md },
  inputHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inputLabel: { color: colors.ink, fontWeight: '800', fontSize: 14 },
  counter: { color: colors.inkMuted, fontSize: 11 },
  textInput: {
    minHeight: 112,
    color: colors.ink,
    fontSize: 17,
    lineHeight: 25,
    paddingTop: spacing.md,
    paddingHorizontal: 0,
  },
  phraseRow: { gap: spacing.sm, paddingTop: spacing.sm },
  phrase: { minHeight: 36, borderRadius: 8, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, justifyContent: 'center', paddingHorizontal: spacing.sm },
  phraseText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  pressed: { opacity: 0.65 },
  progressPanel: { backgroundColor: colors.white, borderRadius: 8, borderWidth: 1, borderColor: colors.line, padding: spacing.md, gap: spacing.sm },
  progressMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  statusDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.coral },
  statusText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  progressNumber: { color: colors.mintStrong, fontWeight: '900', fontSize: 13 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.line },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.mintStrong },
  video: { height: 258, width: '100%', borderRadius: 8, backgroundColor: '#193B35' },
  completePanel: { padding: spacing.lg, borderRadius: 8, backgroundColor: colors.coralSoft, gap: spacing.sm },
  completeLabel: { color: colors.coral, fontWeight: '800', fontSize: 12 },
  completeText: { color: colors.ink, fontWeight: '900', fontSize: 19, lineHeight: 28 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  flexButton: { flex: 1 },
});
