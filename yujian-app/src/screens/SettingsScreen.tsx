import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Database, Radio, ShieldCheck, Smartphone, Volume2, Waves } from 'lucide-react-native';

import { checkHealth } from '../api';
import { AppButton } from '../components';
import { colors, spacing } from '../theme';
import { AppSettings } from '../types';

type Props = {
  settings: AppSettings;
  onChange: (settings: AppSettings) => void;
  onClearData: () => void;
};

type SettingRowProps = {
  title: string;
  subtitle: string;
  icon: typeof Waves;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

function SettingRow({ title, subtitle, icon: Icon, value, onValueChange }: SettingRowProps) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingIcon}>
        <Icon size={21} color={colors.mintStrong} />
      </View>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSubtitle}>{subtitle}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#C8D1CE', true: '#8EC1AE' }}
        thumbColor={value ? colors.mintStrong : colors.white}
      />
    </View>
  );
}

export function SettingsScreen({ settings, onChange, onClearData }: Props) {
  const [testing, setTesting] = useState<'translation' | 'generation' | null>(null);

  const testConnection = async (service: 'translation' | 'generation') => {
    setTesting(service);
    try {
      const healthy = await checkHealth(
        service === 'translation' ? settings.translationApiUrl : settings.generationApiUrl,
        service === 'translation' ? '/health' : '/',
      );
      Alert.alert(healthy ? '连接成功' : '服务异常', healthy ? '后端健康检查已通过。' : '服务未返回正常状态。');
    } catch (error) {
      Alert.alert('连接失败', error instanceof Error ? error.message : '无法连接到服务');
    } finally {
      setTesting(null);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.heading}>
        <Text style={styles.title}>设置</Text>
        <Text style={styles.subtitle}>管理推理服务、辅助反馈和本机数据。</Text>
      </View>

      <Text style={styles.groupTitle}>运行模式</Text>
      <View style={styles.panel}>
        <SettingRow
          title="演示模式"
          subtitle="不上传媒体，使用内置结果完成交互"
          icon={Smartphone}
          value={settings.demoMode}
          onValueChange={(demoMode) => onChange({ ...settings, demoMode })}
        />
        <View style={styles.divider} />
        <View style={styles.urlArea}>
          <View style={styles.urlHeading}>
            <Radio size={19} color={colors.blue} />
            <Text style={styles.settingTitle}>手语翻译服务</Text>
          </View>
          <TextInput
            accessibilityLabel="手语翻译服务地址"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://api.example.com"
            placeholderTextColor="#91A09C"
            value={settings.translationApiUrl}
            onChangeText={(translationApiUrl) => onChange({ ...settings, translationApiUrl })}
            style={styles.input}
          />
          <AppButton
            label={testing === 'translation' ? '正在检查' : '测试翻译服务'}
            tone="secondary"
            onPress={() => testConnection('translation')}
            disabled={testing !== null || !settings.translationApiUrl.trim()}
          />
        </View>
        <View style={styles.divider} />
        <View style={styles.urlArea}>
          <View style={styles.urlHeading}>
            <Radio size={19} color={colors.coral} />
            <Text style={styles.settingTitle}>3D 手语生成服务</Text>
          </View>
          <TextInput
            accessibilityLabel="3D 手语生成服务地址"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://sign.example.com"
            placeholderTextColor="#91A09C"
            value={settings.generationApiUrl}
            onChangeText={(generationApiUrl) => onChange({ ...settings, generationApiUrl })}
            style={styles.input}
          />
          <AppButton
            label={testing === 'generation' ? '正在检查' : '测试生成服务'}
            tone="secondary"
            onPress={() => testConnection('generation')}
            disabled={testing !== null || !settings.generationApiUrl.trim()}
          />
        </View>
      </View>

      <Text style={styles.groupTitle}>辅助体验</Text>
      <View style={styles.panel}>
        <SettingRow
          title="震动反馈"
          subtitle="在任务开始、完成或失败时提供触觉提示"
          icon={Waves}
          value={settings.hapticsEnabled}
          onValueChange={(hapticsEnabled) => onChange({ ...settings, hapticsEnabled })}
        />
        <View style={styles.divider} />
        <SettingRow
          title="自动朗读"
          subtitle="识别结束后自动播放文字结果"
          icon={Volume2}
          value={settings.autoSpeak}
          onValueChange={(autoSpeak) => onChange({ ...settings, autoSpeak })}
        />
      </View>

      <Text style={styles.groupTitle}>数据与隐私</Text>
      <View style={styles.privacyBand}>
        <ShieldCheck size={24} color={colors.mintStrong} />
        <View style={styles.privacyCopy}>
          <Text style={styles.privacyTitle}>默认仅保存在本机</Text>
          <Text style={styles.privacyText}>演示模式不会上传相机或相册内容。服务模式下，媒体将发送到你配置的服务器。</Text>
        </View>
      </View>
      <AppButton label="清除本机记录" icon={Database} tone="secondary" onPress={onClearData} />

      <Text style={styles.version}>语见 MVP · 版本 1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  heading: { marginBottom: spacing.md },
  title: { color: colors.ink, fontSize: 27, fontWeight: '900' },
  subtitle: { color: colors.inkMuted, fontSize: 13, lineHeight: 20, marginTop: spacing.xs },
  groupTitle: { color: colors.inkMuted, fontSize: 12, fontWeight: '800', marginTop: spacing.md },
  panel: { backgroundColor: colors.white, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
  settingRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm },
  settingIcon: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mint,
  },
  settingCopy: { flex: 1 },
  settingTitle: { color: colors.ink, fontWeight: '800', fontSize: 14 },
  settingSubtitle: { color: colors.inkMuted, fontSize: 11, lineHeight: 17, marginTop: 3 },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: spacing.md },
  urlArea: { padding: spacing.md, gap: spacing.sm },
  urlHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    minHeight: 50,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing.md,
    color: colors.ink,
    fontSize: 14,
  },
  privacyBand: {
    backgroundColor: colors.mint,
    borderRadius: 8,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  privacyCopy: { flex: 1 },
  privacyTitle: { color: colors.ink, fontWeight: '800', fontSize: 14 },
  privacyText: { color: colors.inkMuted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
  version: { color: colors.inkMuted, fontSize: 11, textAlign: 'center', marginTop: spacing.lg },
});
