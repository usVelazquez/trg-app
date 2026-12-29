import React from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeftRight, Gauge, Home, Target, Wallet } from 'lucide-react-native';

export type AppTab = 'dashboard' | 'transactions' | 'goals' | 'catalog' | 'budgets';

const ACCENT = '#F59E0B';
const ON_ACCENT = '#0A0A0A';
const SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

const TABS: { key: AppTab; label: string; Icon: typeof Home }[] = [
  { key: 'dashboard', label: 'Inicio', Icon: Home },
  { key: 'transactions', label: 'Movimientos', Icon: ArrowLeftRight},
  { key: 'budgets', label: 'Límites', Icon: Gauge},
  { key: 'goals', label: 'Metas', Icon: Target },
  { key: 'catalog', label: 'Catálogos', Icon: Wallet },
];

function TabItem({
  label,
  Icon,
  active,
  mutedColor,
  onPress,
}: {
  label: string;
  Icon: typeof Home;
  active: boolean;
  mutedColor: string;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (scale.value = withSpring(0.93, SPRING))}
      onPressOut={() => (scale.value = withSpring(1, SPRING))}
    >
      <Animated.View
        style={[
          styles.tabItem,
          active && styles.tabItemActive,
          animated,
        ]}
      >
        <Icon
          size={18}
          color={active ? ON_ACCENT : mutedColor}
          strokeWidth={active ? 2.4 : 2}
        />
        {active && <Text style={styles.tabLabel}>{label}</Text>}
      </Animated.View>
    </Pressable>
  );
}

export function BottomNav({
  active,
  onChange,
}: {
  active: AppTab;
  onChange: (tab: AppTab) => void;
}) {
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: Math.max(insets.bottom, 12) + 4 },
      ]}
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: dark ? '#141416' : '#FFFFFF',
            borderColor: dark ? '#26262A' : '#E4E4E7',
          },
        ]}
      >
        {TABS.map(({ key, label, Icon }) => (
          <TabItem
            key={key}
            label={label}
            Icon={Icon}
            active={active === key}
            mutedColor={dark ? '#8E8E93' : '#71717A'}
            onPress={() => onChange(key)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 5,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  tabItemActive: {
    backgroundColor: ACCENT,
  },
  tabLabel: {
    color: ON_ACCENT,
    fontSize: 13.5,
    fontWeight: '700',
  },
});
