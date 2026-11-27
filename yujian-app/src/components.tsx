import { ReactNode, useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import {
  Clock3,
  Hand,
  Home,
  Settings,
  Sparkles,
  type LucideIcon,
} from 'lucide-react-native';

import { colors, spacing } from './theme';
import { AppTab } from './types';

export function BrandHeader({ demoMode }: { demoMode: boolean }) {
  return (
    <View style={styles.brandHeader}>
      <View style={styles.brandGroup}>
        <Image source={require('../assets/yujian-logo.png')} style={styles.logo} resizeMode="contain" />
        <View>
          <Text style={styles.brandName}>语见</Text>
          <Text style={styles.brandTagline}>让沟通被看见</Text>
        </View>
      </View>
      <View style={[styles.modePill, !demoMode && styles.modePillLive]}>
        <View style={[styles.modeDot, !demoMode && styles.modeDotLive]} />
        <Text style={[styles.modeText, !demoMode && styles.modeTextLive]}>
          {demoMode ? '演示模式' : '服务模式'}
        </Text>
      </View>
    </View>
  );
}

type ButtonProps = {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger';
  style?: ViewStyle;
};

export function AppButton({
  label,
  icon: Icon,
  onPress,
  disabled = false,
  tone = 'primary',
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tone === 'secondary' && styles.buttonSecondary,
        tone === 'danger' && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
        style,
      ]}
    >
      {Icon ? (
        <Icon
          size={20}
          strokeWidth={2.2}
          color={tone === 'secondary' ? colors.ink : colors.white}
        />
      ) : null}
      <Text style={[styles.buttonText, tone === 'secondary' && styles.buttonTextSecondary]}>
        {label}
      </Text>
    </Pressable>
  );
}

type ActionCardProps = {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  tone: 'mint' | 'coral' | 'blue';
  onPress: () => void;
};

export function ActionCard({ title, subtitle, icon: Icon, tone, onPress }: ActionCardProps) {
  const toneStyle =
    tone === 'coral' ? styles.actionCoral : tone === 'blue' ? styles.actionBlue : styles.actionMint;
  const iconColor =
    tone === 'coral' ? colors.coral : tone === 'blue' ? colors.blue : colors.mintStrong;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}，${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.actionCard, toneStyle, pressed && styles.actionPressed]}
    >
      <View style={styles.actionIcon}>
        <Icon color={iconColor} size={28} strokeWidth={2.1} />
      </View>
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>
      <Text style={[styles.actionArrow, { color: iconColor }]}>›</Text>
    </Pressable>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action}
    </View>
  );
}

const NAV_ITEMS: Array<{ key: AppTab; label: string; icon: LucideIcon }> = [
  { key: 'home', label: '首页', icon: Home },
  { key: 'recognize', label: '识别', icon: Hand },
  { key: 'generate', label: '生成', icon: Sparkles },
  { key: 'history', label: '记录', icon: Clock3 },
  { key: 'settings', label: '设置', icon: Settings },
];

export function BottomNav({ active, onChange }: { active: AppTab; onChange: (tab: AppTab) => void }) {
  return (
    <View style={styles.bottomNav}>
      {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
        const selected = active === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            onPress={() => onChange(key)}
            style={({ pressed }) => [styles.navItem, pressed && styles.navPressed]}
          >
            <View style={[styles.navIconWrap, selected && styles.navIconWrapActive]}>
              <Icon color={selected ? colors.mintStrong : colors.inkMuted} size={21} strokeWidth={2.1} />
            </View>
            <Text style={[styles.navLabel, selected && styles.navLabelActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function DemoAvatar({ active }: { active: boolean }) {
  const motion = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      motion.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(motion, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(motion, { toValue: 0, duration: 650, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [active, motion]);

  const leftRotate = motion.interpolate({ inputRange: [0, 1], outputRange: ['-34deg', '-76deg'] });
  const rightRotate = motion.interpolate({ inputRange: [0, 1], outputRange: ['34deg', '76deg'] });

  return (
    <View style={styles.avatarStage} accessibilityLabel={active ? '手语动画正在播放' : '手语动画预览'}>
      <View style={styles.avatarGlow} />
      <View style={styles.avatarHead} />
      <View style={styles.avatarNeck} />
      <View style={styles.avatarBody} />
      <Animated.View
        style={[styles.avatarArm, styles.avatarArmLeft, { transform: [{ rotate: leftRotate }] }]}
      />
      <Animated.View
        style={[styles.avatarArm, styles.avatarArmRight, { transform: [{ rotate: rightRotate }] }]}
      />
      <View style={styles.avatarBase} />
      <View style={styles.avatarBadge}>
        <Text style={styles.avatarBadgeText}>{active ? '演示播放中' : '3D 手语预览'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: colors.paper,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  logo: { width: 38, height: 38 },
  brandName: { color: colors.ink, fontSize: 21, fontWeight: '800' },
  brandTagline: { color: colors.inkMuted, fontSize: 11, marginTop: 1 },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.warningSoft,
  },
  modePillLive: { backgroundColor: colors.mint },
  modeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.warning },
  modeDotLive: { backgroundColor: colors.mintStrong },
  modeText: { color: colors.warning, fontWeight: '700', fontSize: 12 },
  modeTextLive: { color: colors.mintStrong },
  button: {
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: colors.mintStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  buttonSecondary: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  buttonDanger: { backgroundColor: colors.danger },
  buttonDisabled: { opacity: 0.45 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '800' },
  buttonTextSecondary: { color: colors.ink },
  actionCard: {
    minHeight: 104,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderWidth: 1,
    gap: spacing.md,
  },
  actionMint: { backgroundColor: colors.mint, borderColor: '#C7E1D5' },
  actionCoral: { backgroundColor: colors.coralSoft, borderColor: '#F3D0C8' },
  actionBlue: { backgroundColor: colors.blueSoft, borderColor: '#CADDED' },
  actionPressed: { opacity: 0.78 },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  actionCopy: { flex: 1 },
  actionTitle: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  actionSubtitle: { color: colors.inkMuted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  actionArrow: { fontSize: 30, lineHeight: 34 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
  },
  sectionTitle: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  bottomNav: {
    height: 72,
    paddingTop: spacing.xs,
    paddingBottom: 4,
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.white,
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minWidth: 58 },
  navPressed: { opacity: 0.6 },
  navIconWrap: {
    width: 38,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconWrapActive: { backgroundColor: colors.mint },
  navLabel: { color: colors.inkMuted, fontSize: 11, marginTop: 2 },
  navLabelActive: { color: colors.mintStrong, fontWeight: '800' },
  avatarStage: {
    height: 258,
    borderRadius: 8,
    backgroundColor: '#193B35',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: '#2D5B51',
    opacity: 0.72,
  },
  avatarHead: {
    position: 'absolute',
    top: 38,
    width: 48,
    height: 56,
    borderRadius: 24,
    backgroundColor: '#E9BFAE',
  },
  avatarNeck: { position: 'absolute', top: 88, width: 20, height: 22, backgroundColor: '#E9BFAE' },
  avatarBody: {
    position: 'absolute',
    top: 104,
    width: 94,
    height: 112,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    backgroundColor: '#F5F7F6',
  },
  avatarArm: {
    position: 'absolute',
    top: 112,
    width: 22,
    height: 102,
    borderRadius: 12,
    backgroundColor: '#E9BFAE',
  },
  avatarArmLeft: { left: '35%', transformOrigin: 'top center' },
  avatarArmRight: { right: '35%', transformOrigin: 'top center' },
  avatarBase: {
    position: 'absolute',
    bottom: 20,
    width: 170,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6AA793',
  },
  avatarBadge: {
    position: 'absolute',
    left: spacing.md,
    top: spacing.md,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  avatarBadgeText: { color: colors.ink, fontWeight: '700', fontSize: 12 },
});
