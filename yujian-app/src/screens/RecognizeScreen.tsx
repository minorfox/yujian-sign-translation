import { useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import {
  Camera,
  Check,
  CircleStop,
  ImagePlus,
  LoaderCircle,
  Play,
  RotateCcw,
  Video,
  Volume2,
  X,
} from 'lucide-react-native';

import { translateMedia } from '../api';
import { AppButton } from '../components';
import { colors, spacing } from '../theme';
import { AppSettings, HistoryItem } from '../types';

type SelectedAsset = {
  uri: string;
  type: 'image' | 'video';
  name: string;
};

type Props = {
  settings: AppSettings;
  onAddHistory: (item: HistoryItem) => void;
};

const DEMO_RESULTS = ['你好，很高兴认识你。', '请问有什么可以帮助你？', '谢谢，我们下次再见。'];

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function RecognizeScreen({ settings, onAddHistory }: Props) {
  const cameraRef = useRef<CameraView>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [microphonePermission, requestMicrophonePermission] = useMicrophonePermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [asset, setAsset] = useState<SelectedAsset | null>(null);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState('等待选择手语视频或图片');
  const [result, setResult] = useState('');

  const feedback = async (type: 'start' | 'success' | 'error') => {
    if (!settings.hapticsEnabled) return;
    if (type === 'start') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      await Haptics.notificationAsync(
        type === 'success'
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Error,
      );
    }
  };

  const chooseFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('需要相册权限', '请允许访问相册，以选择手语视频或图片。');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: false,
      quality: 0.8,
      videoMaxDuration: 30,
    });
    if (!picked.canceled && picked.assets[0]) {
      const selected = picked.assets[0];
      const type = selected.type === 'video' ? 'video' : 'image';
      setAsset({
        uri: selected.uri,
        type,
        name: selected.fileName || (type === 'video' ? '手语视频.mp4' : '手语图片.jpg'),
      });
      setResult('');
      setStatus('媒体已就绪');
      await feedback('start');
    }
  };

  const openCamera = async () => {
    const cameraStatus = cameraPermission?.granted
      ? cameraPermission
      : await requestCameraPermission();
    const microphoneStatus = microphonePermission?.granted
      ? microphonePermission
      : await requestMicrophonePermission();
    if (!cameraStatus.granted || !microphoneStatus.granted) {
      Alert.alert('需要相机和麦克风权限', '录制手语视频需要使用相机和麦克风。');
      return;
    }
    setCameraOpen(true);
  };

  const startRecording = async () => {
    if (!cameraRef.current || recording) return;
    setRecording(true);
    await feedback('start');
    try {
      const recordingResult = await cameraRef.current.recordAsync({ maxDuration: 30 });
      if (recordingResult?.uri) {
        setAsset({ uri: recordingResult.uri, type: 'video', name: '现场录制.mp4' });
        setResult('');
        setStatus('视频已就绪');
      }
    } catch (error) {
      Alert.alert('录制失败', error instanceof Error ? error.message : '无法完成录制');
    } finally {
      setRecording(false);
      setCameraOpen(false);
    }
  };

  const stopRecording = () => {
    cameraRef.current?.stopRecording();
  };

  const recognize = async () => {
    if (!asset || processing) return;
    setProcessing(true);
    setResult('');
    setStatus('正在提取手部与身体动作');
    await feedback('start');
    try {
      let text: string;
      if (settings.demoMode) {
        await wait(900);
        setStatus('正在理解手语语义');
        await wait(900);
        text = DEMO_RESULTS[Math.floor(Math.random() * DEMO_RESULTS.length)];
      } else {
        if (!settings.translationApiUrl.trim()) throw new Error('请先在设置中填写翻译服务地址');
        text = await translateMedia(settings.translationApiUrl, asset.uri, asset.type);
      }
      setResult(text);
      setStatus('识别完成');
      onAddHistory({
        id: `${Date.now()}`,
        kind: 'recognize',
        input: asset.name,
        output: text,
        createdAt: new Date().toISOString(),
      });
      await feedback('success');
      if (settings.autoSpeak) Speech.speak(text, { language: 'zh-CN', rate: 0.9 });
    } catch (error) {
      setStatus('识别失败');
      await feedback('error');
      Alert.alert('识别失败', error instanceof Error ? error.message : '未知错误');
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    Speech.stop();
    setAsset(null);
    setResult('');
    setStatus('等待选择手语视频或图片');
  };

  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heading}>
          <Text style={styles.title}>识别手语</Text>
          <Text style={styles.subtitle}>支持 30 秒内的视频或清晰手语图片。</Text>
        </View>

        <View style={styles.sourceGrid}>
          <Pressable style={({ pressed }) => [styles.sourceButton, pressed && styles.pressed]} onPress={openCamera}>
            <View style={styles.sourceIconMint}>
              <Camera size={25} color={colors.mintStrong} />
            </View>
            <Text style={styles.sourceTitle}>拍摄视频</Text>
            <Text style={styles.sourceSubtitle}>使用前置相机录制</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.sourceButton, pressed && styles.pressed]}
            onPress={chooseFromLibrary}
          >
            <View style={styles.sourceIconBlue}>
              <ImagePlus size={25} color={colors.blue} />
            </View>
            <Text style={styles.sourceTitle}>从相册选择</Text>
            <Text style={styles.sourceSubtitle}>视频或单张图片</Text>
          </Pressable>
        </View>

        <View style={styles.mediaArea}>
          {asset ? (
            <>
              {asset.type === 'image' ? (
                <Image source={{ uri: asset.uri }} style={styles.previewImage} resizeMode="cover" />
              ) : (
                <View style={styles.videoPreview}>
                  <View style={styles.videoIcon}>
                    <Video size={34} color={colors.white} />
                  </View>
                  <Text style={styles.videoLabel}>手语视频已选择</Text>
                  <Text style={styles.videoName} numberOfLines={1}>{asset.name}</Text>
                </View>
              )}
              <Pressable accessibilityLabel="移除媒体" style={styles.removeButton} onPress={reset}>
                <X size={19} color={colors.ink} />
              </Pressable>
            </>
          ) : (
            <View style={styles.mediaEmpty}>
              <Video size={34} color={colors.inkMuted} />
              <Text style={styles.mediaEmptyTitle}>尚未选择媒体</Text>
              <Text style={styles.mediaEmptyText}>保持全身或上半身清晰入镜，光线均匀。</Text>
            </View>
          )}
        </View>

        <View style={styles.statusRow}>
          {processing ? (
            <LoaderCircle size={18} color={colors.warning} />
          ) : result ? (
            <Check size={18} color={colors.mintStrong} />
          ) : (
            <View style={styles.statusDot} />
          )}
          <Text style={styles.statusText}>{status}</Text>
        </View>

        <AppButton
          label={processing ? '正在识别' : '开始识别'}
          icon={processing ? LoaderCircle : Play}
          onPress={recognize}
          disabled={!asset || processing}
        />

        {result ? (
          <View style={styles.resultBand}>
            <Text style={styles.resultLabel}>识别结果</Text>
            <Text accessibilityLiveRegion="polite" style={styles.resultText}>{result}</Text>
            <View style={styles.resultActions}>
              <AppButton
                label="朗读"
                icon={Volume2}
                tone="secondary"
                onPress={() => Speech.speak(result, { language: 'zh-CN', rate: 0.9 })}
                style={styles.flexButton}
              />
              <AppButton label="重新选择" icon={RotateCcw} tone="secondary" onPress={reset} style={styles.flexButton} />
            </View>
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => !recording && setCameraOpen(false)}>
        <View style={styles.cameraScreen}>
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" mode="video" />
          <View style={styles.cameraTopBar}>
            <Pressable
              accessibilityLabel="关闭相机"
              disabled={recording}
              style={[styles.cameraIconButton, recording && styles.disabled]}
              onPress={() => setCameraOpen(false)}
            >
              <X size={24} color={colors.white} />
            </Pressable>
            <View style={styles.cameraStatus}>
              <View style={[styles.cameraStatusDot, recording && styles.recordingDot]} />
              <Text style={styles.cameraStatusText}>{recording ? '正在录制，最长 30 秒' : '准备录制手语'}</Text>
            </View>
          </View>
          <View style={styles.guideFrame}>
            <Text style={styles.guideText}>请让上半身和双手保持在框内</Text>
          </View>
          <View style={styles.cameraControls}>
            <Pressable
              accessibilityLabel={recording ? '停止录制' : '开始录制'}
              style={[styles.recordButton, recording && styles.recordButtonActive]}
              onPress={recording ? stopRecording : startRecording}
            >
              {recording ? <CircleStop size={38} color={colors.white} /> : <View style={styles.recordInner} />}
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  heading: { marginBottom: spacing.xs },
  title: { color: colors.ink, fontSize: 27, fontWeight: '900' },
  subtitle: { color: colors.inkMuted, fontSize: 13, marginTop: spacing.xs },
  sourceGrid: { flexDirection: 'row', gap: spacing.sm },
  sourceButton: {
    flex: 1,
    minHeight: 130,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: spacing.md,
  },
  pressed: { opacity: 0.72 },
  sourceIconMint: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceIconBlue: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTitle: { color: colors.ink, fontWeight: '800', fontSize: 15, marginTop: spacing.sm },
  sourceSubtitle: { color: colors.inkMuted, fontSize: 11, marginTop: 3 },
  mediaArea: {
    height: 230,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  previewImage: { width: '100%', height: '100%' },
  videoPreview: { flex: 1, backgroundColor: '#23413C', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  videoIcon: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#3C625A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoLabel: { color: colors.white, fontWeight: '800', fontSize: 17, marginTop: spacing.md },
  videoName: { color: '#D5E4E0', fontSize: 12, marginTop: spacing.xs, maxWidth: '90%' },
  removeButton: {
    position: 'absolute',
    right: spacing.sm,
    top: spacing.sm,
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  mediaEmptyTitle: { color: colors.ink, fontWeight: '800', fontSize: 15, marginTop: spacing.sm },
  mediaEmptyText: { color: colors.inkMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: spacing.xs },
  statusRow: {
    minHeight: 42,
    borderRadius: 8,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning },
  statusText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  resultBand: { padding: spacing.lg, backgroundColor: colors.mint, borderRadius: 8, gap: spacing.md },
  resultLabel: { color: colors.mintStrong, fontSize: 12, fontWeight: '800' },
  resultText: { color: colors.ink, fontSize: 24, fontWeight: '900', lineHeight: 34 },
  resultActions: { flexDirection: 'row', gap: spacing.sm },
  flexButton: { flex: 1 },
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  cameraTopBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    top: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cameraIconButton: {
    width: 46,
    height: 46,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
  cameraStatus: {
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  cameraStatusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#C4D3CF' },
  recordingDot: { backgroundColor: '#FF5B5B' },
  cameraStatusText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  guideFrame: {
    position: 'absolute',
    left: 30,
    right: 30,
    top: 126,
    bottom: 150,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.75)',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: spacing.md,
  },
  guideText: { color: colors.white, fontSize: 12, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.45)', padding: 8 },
  cameraControls: { position: 'absolute', left: 0, right: 0, bottom: 44, alignItems: 'center' },
  recordButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 5,
    borderColor: colors.white,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordButtonActive: { backgroundColor: colors.danger },
  recordInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.coral },
});
