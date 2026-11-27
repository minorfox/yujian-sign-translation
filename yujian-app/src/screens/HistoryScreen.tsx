import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Clock3, Hand, Sparkles, Trash2 } from 'lucide-react-native';

import { AppButton } from '../components';
import { colors, spacing } from '../theme';
import { HistoryItem } from '../types';

type Props = {
  history: HistoryItem[];
  onClear: () => void;
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryScreen({ history, onClear }: Props) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.heading}>
        <Text style={styles.title}>翻译记录</Text>
        <Text style={styles.subtitle}>记录只保存在当前设备，最多保留 50 条。</Text>
      </View>

      {history.length ? (
        <View style={styles.list}>
          {history.map((item) => {
            const isRecognize = item.kind === 'recognize';
            const Icon = isRecognize ? Hand : Sparkles;
            return (
              <View key={item.id} style={styles.item}>
                <View style={[styles.iconBox, !isRecognize && styles.iconBoxCoral]}>
                  <Icon size={22} color={isRecognize ? colors.mintStrong : colors.coral} />
                </View>
                <View style={styles.itemCopy}>
                  <View style={styles.itemMeta}>
                    <Text style={styles.kind}>{isRecognize ? '手语识别' : '手语生成'}</Text>
                    <Text style={styles.time}>{formatDate(item.createdAt)}</Text>
                  </View>
                  <Text style={styles.result}>{item.output}</Text>
                  <Text style={styles.input} numberOfLines={1}>
                    {item.input}
                  </Text>
                </View>
              </View>
            );
          })}
          <AppButton label="清除全部记录" icon={Trash2} tone="secondary" onPress={onClear} />
        </View>
      ) : (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Clock3 size={30} color={colors.mintStrong} />
          </View>
          <Text style={styles.emptyTitle}>暂无本地记录</Text>
          <Text style={styles.emptyText}>完成一次手语识别或手语生成后，会在这里显示。</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  heading: { marginBottom: spacing.lg },
  title: { color: colors.ink, fontSize: 27, fontWeight: '900' },
  subtitle: { color: colors.inkMuted, fontSize: 13, lineHeight: 20, marginTop: spacing.xs },
  list: { gap: spacing.sm },
  item: {
    backgroundColor: colors.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxCoral: { backgroundColor: colors.coralSoft },
  itemCopy: { flex: 1 },
  itemMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  kind: { color: colors.inkMuted, fontWeight: '700', fontSize: 12 },
  time: { color: colors.inkMuted, fontSize: 11 },
  result: { color: colors.ink, fontSize: 16, fontWeight: '800', lineHeight: 23, marginTop: spacing.sm },
  input: { color: colors.inkMuted, fontSize: 12, marginTop: spacing.xs },
  empty: { flex: 1, minHeight: 390, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: colors.ink, fontWeight: '900', fontSize: 18, marginTop: spacing.md },
  emptyText: { color: colors.inkMuted, fontSize: 13, lineHeight: 20, marginTop: spacing.xs, textAlign: 'center' },
});
