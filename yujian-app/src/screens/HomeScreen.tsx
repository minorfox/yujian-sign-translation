import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, Hand, Sparkles, Volume2 } from 'lucide-react-native';

import { ActionCard, SectionTitle } from '../components';
import { colors, spacing } from '../theme';
import { AppTab, HistoryItem } from '../types';

type Props = {
  history: HistoryItem[];
  demoMode: boolean;
  onNavigate: (tab: AppTab) => void;
};

function formatTime(value: string): string {
  const date = new Date(value);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function HomeScreen({ history, demoMode, onNavigate }: Props) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>AI 无障碍沟通</Text>
        <Text style={styles.heroTitle}>手语、文字和声音，{`\n`}在这里自然流转。</Text>
        <Text style={styles.heroBody}>面向听障用户与沟通伙伴的双向手语翻译工具。</Text>
      </View>

      {demoMode ? (
        <View style={styles.demoBanner}>
          <View style={styles.demoIcon}>
            <Sparkles size={18} color={colors.warning} />
          </View>
          <View style={styles.demoCopy}>
            <Text style={styles.demoTitle}>当前使用演示结果</Text>
            <Text style={styles.demoText}>可完整体验流程，设置服务地址后可切换真实推理。</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle title="开始翻译" />
        <ActionCard
          title="识别手语"
          subtitle="拍摄或选择手语视频，转换为文字并朗读"
          icon={Hand}
          tone="mint"
          onPress={() => onNavigate('recognize')}
        />
        <ActionCard
          title="生成手语"
          subtitle="输入文字，生成可播放的 3D 手语表达"
          icon={Sparkles}
          tone="coral"
          onPress={() => onNavigate('generate')}
        />
      </View>

      <View style={styles.accessibilityBand}>
        <Volume2 size={24} color={colors.blue} />
        <View style={styles.accessibilityCopy}>
          <Text style={styles.accessibilityTitle}>文字结果可直接朗读</Text>
          <Text style={styles.accessibilityText}>使用手机系统语音，无需额外账号或上传文字。</Text>
        </View>
      </View>

      <View style={styles.section}>
        <SectionTitle
          title="最近记录"
          action={
            history.length ? (
              <Pressable onPress={() => onNavigate('history')} style={styles.textAction}>
                <Text style={styles.textActionLabel}>查看全部</Text>
                <ArrowRight size={16} color={colors.mintStrong} />
              </Pressable>
            ) : null
          }
        />
        {history.length ? (
          history.slice(0, 3).map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <View style={[styles.historyMark, item.kind === 'generate' && styles.historyMarkCoral]} />
              <View style={styles.historyCopy}>
                <Text style={styles.historyType}>{item.kind === 'recognize' ? '手语识别' : '手语生成'}</Text>
                <Text style={styles.historyResult} numberOfLines={1}>
                  {item.output}
                </Text>
              </View>
              <Text style={styles.historyTime}>{formatTime(item.createdAt)}</Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyHistory}>
            <Text style={styles.emptyTitle}>还没有翻译记录</Text>
            <Text style={styles.emptyText}>完成一次识别或生成后，记录会保存在本机。</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingBottom: spacing.xl },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  eyebrow: { color: colors.coral, fontWeight: '800', fontSize: 13, marginBottom: spacing.sm },
  heroTitle: { color: colors.ink, fontWeight: '900', fontSize: 30, lineHeight: 39 },
  heroBody: { color: colors.inkMuted, fontSize: 15, lineHeight: 23, marginTop: spacing.md },
  demoBanner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F0D9A7',
    backgroundColor: colors.warningSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  demoIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoCopy: { flex: 1 },
  demoTitle: { color: colors.ink, fontWeight: '800', fontSize: 14 },
  demoText: { color: colors.inkMuted, fontSize: 12, lineHeight: 18, marginTop: 2 },
  section: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
  accessibilityBand: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: colors.blueSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  accessibilityCopy: { flex: 1 },
  accessibilityTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  accessibilityText: { color: colors.inkMuted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  textAction: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 32 },
  textActionLabel: { color: colors.mintStrong, fontSize: 13, fontWeight: '700' },
  historyRow: {
    minHeight: 68,
    backgroundColor: colors.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  historyMark: { width: 5, height: 34, borderRadius: 3, backgroundColor: colors.mintStrong },
  historyMarkCoral: { backgroundColor: colors.coral },
  historyCopy: { flex: 1 },
  historyType: { color: colors.inkMuted, fontSize: 11, fontWeight: '700' },
  historyResult: { color: colors.ink, fontSize: 15, fontWeight: '700', marginTop: 4 },
  historyTime: { color: colors.inkMuted, fontSize: 10, maxWidth: 86, textAlign: 'right' },
  emptyHistory: {
    minHeight: 108,
    padding: spacing.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: colors.ink, fontWeight: '800', fontSize: 15 },
  emptyText: { color: colors.inkMuted, fontSize: 12, marginTop: spacing.xs, textAlign: 'center' },
});
