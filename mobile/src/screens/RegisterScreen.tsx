import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref, type Dispatch, type SetStateAction } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowRight, Check, ChevronLeft, Eye, EyeOff } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';

// ─── Brand ──────────────────────────────────────────────────────────────────

const ACCENT = '#F59E0B';
const ACCENT_DARK = '#F59E0B';
const ON_ACCENT = '#0A0A0A';

function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 255 : 0;
  const p = Math.abs(amount);
  const c = (v: number) => Math.round(v + (target - v) * p).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`.toUpperCase();
}

// ─── Sample data ────────────────────────────────────────────────────────────

const PREFILL = { name: 'Maya Patel', email: 'maya.patel@example.com', password: 'Sunset2026', agreed: true };

const RULES: { key: string; label: string; test: (p: string) => boolean }[] = [
  { key: 'length', label: '8+ characters', test: (p) => p.length >= 8 },
  { key: 'number', label: 'A number', test: (p) => /\d/.test(p) },
  { key: 'symbol', label: 'A symbol', test: (p) => /[^A-Za-z0-9]/.test(p) },
  { key: 'case', label: 'Upper and lower case', test: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
];

const LEVELS = [
  { label: 'Weak', bar: '#EF4444', ink: '#DC2626' },
  { label: 'Fair', bar: '#F59E0B', ink: '#B45309' },
  { label: 'Good', bar: '#84CC16', ink: '#4D7C0F' },
  { label: 'Strong', bar: '#10B981', ink: '#047857' },
];
const BARS = LEVELS.map((l) => l.bar);
const STRONG_ENOUGH = 3;

function strengthOf(password: string) {
  const met = RULES.map((r) => r.test(password));
  const score = met.filter(Boolean).length;
  return { met, score, level: password ? Math.max(1, score) : 0 };
}

// ─── Contract ───────────────────────────────────────────────────────────────

export type Data = { name: string; email: string; password: string; agreed: boolean };
export type Actions = {
  signUp?: (p: { name: string; email: string; password: string }) => void | Promise<void>;
  signIn?: () => void;
  back?: () => void;
};
type Props = { data?: Data; on?: Actions; chrome?: { tabBar?: boolean } };

const SAMPLE: Data = PREFILL;

// ─── Palette ────────────────────────────────────────────────────────────────

const SUCCESS = '#16A34A';
const SPRING = { damping: 16, stiffness: 200, mass: 0.7 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function usePalette() {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#000000' : '#FAFAFA',
    fg: dark ? '#FAFAFA' : '#0A0A0A',
    muted: dark ? '#8E8E93' : '#71717A',
    faint: dark ? '#5A5A60' : '#A1A1AA',
    field: dark ? '#141416' : '#FFFFFF',
    border: dark ? '#2A2A2E' : '#E4E4E7',
    outline: dark ? '#55555D' : '#C4C4CC',
    track: dark ? '#26262A' : '#E4E4E7',
    error: dark ? '#FF6B6B' : '#E5484D',
    link: dark ? ACCENT_DARK : ACCENT,
    ok: dark ? '#34D399' : '#10B981',
    off: dark ? '#17191F' : '#E3E8F1',
    offText: dark ? '#626B7C' : '#98A2B6',
    onOk: dark ? '#04130D' : '#FFFFFF',
    ring: dark ? ACCENT_DARK : ACCENT,
    ringOpacity: dark ? 0.22 : 0.16,
    band: dark ? ([shade(ACCENT, 0.65), shade(ACCENT, 0.84), '#000000'] as const) : ([shade(ACCENT, -0.83), shade(ACCENT, -0.91), '#FAFAFA'] as const),
    veil: dark ? (['rgba(0,0,0,0)', '#000000'] as const) : (['rgba(250,250,250,0)', '#FAFAFA'] as const),
  };
}

// ─── Background ─────────────────────────────────────────────────────────────

const BAND = 250;

function HeaderBand({ width, top }: { width: number; top: number }) {
  const c = usePalette();
  const height = top + BAND;
  const cx = width - 42;
  const cy = top + 30;
  return (
    <View style={[styles.band, { height }]}>
      <LinearGradient colors={c.band} locations={[0, 0.5, 1]} style={styles.bandFill} />
      <View style={styles.rings}>
        <Svg width={width} height={height}>
          {[52, 96, 146, 202, 264].map((r, i) => (
            <Circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke={c.ring} strokeWidth={1} strokeOpacity={c.ringOpacity - i * 0.03} />
          ))}
        </Svg>
      </View>
      <LinearGradient colors={c.veil} style={styles.veil} />
    </View>
  );
}

// ─── Brand logos ────────────────────────────────────────────────────────────

function AppleLogo({ color }: { color: string }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M16.37 12.73c-.03-2.67 2.18-3.95 2.28-4.02-1.24-1.82-3.18-2.07-3.87-2.1-1.65-.17-3.21.97-4.05.97-.84 0-2.12-.95-3.49-.92-1.8.03-3.45 1.04-4.38 2.65-1.87 3.24-.48 8.03 1.34 10.66.89 1.29 1.95 2.73 3.34 2.68 1.34-.05 1.85-.87 3.47-.87 1.62 0 2.08.87 3.49.84 1.44-.02 2.35-1.31 3.23-2.6 1.02-1.49 1.44-2.94 1.46-3.01-.03-.01-2.8-1.08-2.82-4.28ZM13.71 4.89c.74-.9 1.24-2.14 1.1-3.39-1.07.04-2.36.71-3.12 1.6-.69.79-1.29 2.06-1.13 3.28 1.19.09 2.41-.6 3.15-1.49Z"
      />
    </Svg>
  );
}

function GoogleLogo() {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z" />
      <Path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z" />
      <Path fill="#FBBC05" d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <Path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z" />
    </Svg>
  );
}

// ─── Small pieces ───────────────────────────────────────────────────────────

function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = () => {
    x.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 60 }),
      withTiming(-5, { duration: 60 }),
      withTiming(5, { duration: 60 }),
      withTiming(0, { duration: 50 })
    );
  };
  return { style, shake };
}

// ─── Field ──────────────────────────────────────────────────────────────────

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  nudge?: number;
  valid?: boolean;
  trailing?: ReactNode;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  onFocusChange?: (focused: boolean) => void;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'onFocus' | 'onBlur'>;

function Field({ label, value, onChangeText, error, nudge = 0, valid, trailing, inputRef, onFocusChange, ...input }: FieldProps) {
  const c = usePalette();
  const [focused, setFocused] = useState(false);
  const lift = useSharedValue(value ? 1 : 0);
  const ring = useSharedValue(0);
  const { style: shakeStyle, shake } = useShake();

  useEffect(() => {
    lift.value = withTiming(focused || value ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
    ring.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, value, lift, ring]);

  useEffect(() => {
    if (error) shake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, nudge]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(lift.value, [0, 1], [0, -11]) }, { scale: interpolate(lift.value, [0, 1], [1, 0.8]) }],
  }));
  const boxStyle = useAnimatedStyle(() => ({
    borderColor: error ? c.error : interpolateColor(ring.value, [0, 1], [c.border, ACCENT]),
    shadowOpacity: ring.value * 0.18,
  }));

  const setFocus = (next: boolean) => {
    setFocused(next);
    onFocusChange?.(next);
  };

  return (
    <Animated.View style={shakeStyle}>
      <Animated.View style={[styles.field, { backgroundColor: c.field }, boxStyle]}>
        <View style={styles.fieldBody}>
          <Animated.Text style={[styles.fieldLabel, { color: error ? c.error : focused ? c.link : c.muted }, labelStyle]}>
            {label}
          </Animated.Text>
          <TextInput
            ref={inputRef}
            {...input}
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            aria-label={label}
            aria-invalid={!!error}
            placeholderTextColor={c.faint}
            selectionColor={ACCENT}
            style={[styles.fieldInput, { color: c.fg }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
          />
        </View>
        {valid && !trailing && (
          <Animated.View entering={ZoomIn.duration(220)} style={styles.validTick}>
            <Check size={13} color={ON_ACCENT} strokeWidth={3} />
          </Animated.View>
        )}
        {trailing}
      </Animated.View>
      {error ? (
        <Animated.Text entering={FadeInDown.duration(180)} role="alert" style={[styles.fieldError, { color: c.error }]}>
          {error}
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}

// ─── Password strength ──────────────────────────────────────────────────────

function Segment({ index, filled, tone }: { index: number; filled: boolean; tone: SharedValue<number> }) {
  const c = usePalette();
  const fill = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    const delay = filled ? index * 45 + (first.current ? 380 : 0) : (LEVELS.length - 1 - index) * 30;
    first.current = false;
    fill.value = withDelay(delay, withTiming(filled ? 1 : 0, { duration: 280, easing: Easing.out(Easing.cubic) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled]);
  const style = useAnimatedStyle(() => ({
    width: `${fill.value * 100}%`,
    backgroundColor: interpolateColor(tone.value, [1, 2, 3, 4], BARS),
  }));
  return (
    <View style={[styles.segment, { backgroundColor: c.track }]}>
      <Animated.View style={[styles.segmentFill, style]} />
    </View>
  );
}

function Word({ text, color, active }: { text: string; color: string; active: boolean }) {
  const on = useSharedValue(0);
  useEffect(() => {
    on.value = withTiming(active ? 1 : 0, { duration: active ? 240 : 150, easing: Easing.out(Easing.cubic) });
  }, [active, on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ translateY: interpolate(on.value, [0, 1], [5, 0]) }] }));
  return (
    <Animated.Text aria-hidden={!active} style={[styles.word, { color }, style]}>
      {text}
    </Animated.Text>
  );
}

function Rule({ label, ok, index }: { label: string; ok: boolean; index: number }) {
  const c = usePalette();
  const t = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    const delay = first.current && ok ? 460 + index * 70 : 0;
    first.current = false;
    t.value = withDelay(
      delay,
      withTiming(ok ? 1 : 0, ok ? { duration: 340, easing: Easing.out(Easing.back(2.8)) } : { duration: 170, easing: Easing.out(Easing.quad) })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok]);
  const disc = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [c.faint, c.ok]),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.34, 1]) }],
  }));
  const tick = useAnimatedStyle(() => ({ opacity: interpolate(t.value, [0.35, 0.9], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View aria-label={`${label}: ${ok ? 'met' : 'not met yet'}`} style={styles.rule}>
      <Animated.View style={[styles.ruleDisc, disc]}>
        <Animated.View style={tick}>
          <Check size={10} color={c.onOk} strokeWidth={4} />
        </Animated.View>
      </Animated.View>
      <Text numberOfLines={1} style={[styles.ruleLabel, { color: ok ? c.fg : c.muted }]}>
        {label}
      </Text>
    </View>
  );
}

const RULES_H = 60;

function StrengthMeter({ password, open }: { password: string; open: boolean }) {
  const c = usePalette();
  const { met, level } = strengthOf(password);
  const tone = useSharedValue(level || 1);
  const reveal = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    if (level) tone.value = withTiming(level, { duration: 300 });
  }, [level, tone]);
  useEffect(() => {
    reveal.value = withTiming(open ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [open, reveal]);
  const rules = useAnimatedStyle(() => ({ height: reveal.value * RULES_H, opacity: reveal.value }));

  return (
    <View style={styles.meter}>
      <View
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={LEVELS.length}
        aria-valuenow={level}
        aria-valuetext={level ? LEVELS[level - 1].label : 'Empty'}
        style={styles.meterRow}
      >
        <View style={styles.segments}>
          {LEVELS.map((l, i) => (
            <Segment key={l.label} index={i} filled={i < level} tone={tone} />
          ))}
        </View>
        <View style={styles.words}>
          {LEVELS.map((l, i) => (
            <Word key={l.label} text={l.label} color={c.dark ? l.bar : l.ink} active={level === i + 1} />
          ))}
        </View>
      </View>
      <Animated.View style={[styles.rulesClip, rules]}>
        <View style={styles.rules}>
          {RULES.map((r, i) => (
            <Rule key={r.key} label={r.label} ok={met[i]} index={i} />
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Terms ──────────────────────────────────────────────────────────────────

function Checkbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  const c = usePalette();
  const t = useSharedValue(checked ? 1 : 0);
  const pop = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    t.value = withTiming(checked ? 1 : 0, { duration: checked ? 300 : 150, easing: Easing.out(Easing.cubic) });
    if (first.current) {
      first.current = false;
      return;
    }
    pop.value = withSequence(withTiming(0.84, { duration: 80 }), withTiming(1, { duration: 260, easing: Easing.out(Easing.back(3)) }));
  }, [checked, t, pop]);
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 0.5], [c.field, ACCENT]),
    borderColor: interpolateColor(t.value, [0, 0.5], [c.outline, ACCENT]),
    transform: [{ scale: pop.value }],
  }));
  const clip = useAnimatedStyle(() => ({ width: interpolate(t.value, [0.3, 1], [0, 14], Extrapolation.CLAMP) }));
  return (
    <Pressable role="checkbox" aria-checked={checked} aria-label={label} onPress={onToggle} hitSlop={12}>
      <Animated.View style={[styles.checkbox, box]}>
        <Animated.View style={[styles.checkClip, clip]}>
          <Svg width={14} height={14} viewBox="0 0 14 14">
            <Path d="M2.4 7.5 5.6 10.6 11.6 3.9" stroke={ON_ACCENT} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

// ─── Primary button ─────────────────────────────────────────────────────────

type Status = 'idle' | 'loading' | 'done';

const SUBMIT_EDGE = [tint(ON_ACCENT, 0), tint(ON_ACCENT, 0.28)];

function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[styles.spinner, style]} />;
}

function SubmitButton({ status, ready, onPress }: { status: Status; ready: boolean; onPress: () => void }) {
  const c = usePalette();
  const on = useSharedValue(ready ? 1 : 0);
  const scale = useSharedValue(1);
  const first = useRef(true);
  const done = status === 'done';

  useEffect(() => {
    on.value = withTiming(ready ? 1 : 0, { duration: 320, easing: Easing.out(Easing.cubic) });
    if (first.current) {
      first.current = false;
      return;
    }
    if (ready) scale.value = withSequence(withTiming(1.035, { duration: 150, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 280, easing: Easing.out(Easing.back(2)) }));
  }, [ready, on, scale]);

  const box = useAnimatedStyle(() => ({
    backgroundColor: done ? SUCCESS : interpolateColor(on.value, [0, 1], [c.off, ACCENT]),
    borderTopColor: interpolateColor(on.value, [0, 1], SUBMIT_EDGE),
    shadowOpacity: 0.35 * on.value,
    transform: [{ scale: scale.value }],
  }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [c.offText, ON_ACCENT]) }));
  const arrow = useAnimatedStyle(() => ({ width: on.value * 26, opacity: on.value }));

  return (
    <Pressable
      role="button"
      aria-label="Create account"
      aria-busy={status === 'loading'}
      disabled={status !== 'idle'}
      onPress={onPress}
      testID="signUp"
      onPressIn={() => ready && (scale.value = withSpring(0.97, SPRING))}
      onPressOut={() => ready && (scale.value = withSpring(1, SPRING))}
    >
      <Animated.View style={[styles.submit, done ? styles.submitDone : styles.submitIdle, box]}>
        {status === 'idle' && (
          <Animated.View entering={FadeIn.duration(150)} style={styles.submitContent}>
            <Animated.Text style={[styles.submitText, text]}>Create account</Animated.Text>
            <Animated.View style={[styles.submitArrow, arrow]}>
              <ArrowRight size={18} color={ON_ACCENT} strokeWidth={2.4} />
            </Animated.View>
          </Animated.View>
        )}
        {status === 'loading' && <Spinner />}
        {done && (
          <Animated.View entering={ZoomIn.duration(260)} style={styles.submitDoneContent}>
            <Check size={20} color="#fff" strokeWidth={3} />
            <Text style={styles.submitDoneLabel}>Account created</Text>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

type Errors = { name?: string; email?: string; password?: string };

export default function SignUpScreen({ data = SAMPLE, on = {}, chrome = {} }: Props) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [name, setName] = useState(data.name);
  const [email, setEmail] = useState(data.email);
  const [password, setPassword] = useState(data.password);
  const [show, setShow] = useState(false);
  const [agreed, setAgreed] = useState(data.agreed);
  const [errors, setErrors] = useState<Errors>({});
  const [nudge, setNudge] = useState(0);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const terms = useShake();

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const nameValid = name.trim().length >= 2;
  const emailValid = EMAIL_RE.test(email.trim());
  const passwordValid = strengthOf(password).score >= STRONG_ENOUGH;
  const ready = nameValid && emailValid && passwordValid && agreed;

  const clear = (field: keyof Errors) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
  const flag = (field: keyof Errors, message: string | undefined) => setErrors((e) => ({ ...e, [field]: message }));

  const explain = () => {
    const next: Errors = {
      name: nameValid ? undefined : 'Enter your full name.',
      email: emailValid ? undefined : 'Enter a valid email address.',
      password: passwordValid ? undefined : 'Meet at least three of the rules below.',
    };
    setErrors(next);
    setNudge((n) => n + 1);
    if (!next.name && !next.email && !next.password && !agreed) terms.shake();
  };

  const submit = () => {
    if (!ready) return explain();
    setErrors({});
    setStatus('loading');
    act(on.signUp, { name: name.trim(), email: email.trim(), password }, 1300).then(
      () => {
        setStatus('done');
        timers.current.push(setTimeout(() => setStatus('idle'), 2000));
      },
      (e) => {
        setStatus('idle');
        const message = messageOf(e);
        flag(/password/i.test(message) ? 'password' : 'email', message);
      }
    );
  };

  const enter = (i: number) => FadeInDown.delay(40 + i * 55).duration(420);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: c.bg }]}>
      <HeaderBand width={width} top={insets.top} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}
      >
        <Animated.View entering={enter(0)} style={styles.topBar}>
          <Tap label="Back" to={0.9} onPress={() => on.back?.()} testID="back">
            <View style={[styles.back, { backgroundColor: c.field, borderColor: c.border }]}>
              <ChevronLeft size={22} color={c.fg} strokeWidth={2.2} style={styles.backGlyph} />
            </View>
          </Tap>
          <View role="img" aria-label="App logo" style={styles.brand}>
            <Svg width={17} height={17} viewBox="0 0 24 24">
              <Path fill={ON_ACCENT} d="M4 4h7v7H4zM13 4h7v7h-4l-3-3zM4 13h3l4 4v3H4zM13 13h7v7h-7z" />
            </Svg>
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.heading}>
          <Text role="heading" style={[styles.title, { color: c.fg }]}>
            Create your account
          </Text>
          <Text style={[styles.subtitle, { color: c.muted }]}>It takes less than a minute. No card needed.</Text>
        </Animated.View>

        <Animated.View entering={enter(2)} style={styles.form}>
          <Field
            label="Full name"
            value={name}
            onChangeText={(v) => {
              setName(v);
              clear('name');
            }}
            onFocusChange={(focused) => !focused && flag('name', nameValid ? undefined : 'Enter your full name.')}
            valid={nameValid}
            error={errors.name}
            nudge={nudge}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <Field
            inputRef={emailRef}
            label="Email"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              clear('email');
            }}
            onFocusChange={(focused) => !focused && flag('email', email.trim() && !emailValid ? 'Enter a valid email address.' : undefined)}
            valid={emailValid}
            error={errors.email}
            nudge={nudge}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <View>
            <Field
              inputRef={passwordRef}
              label="Password"
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                clear('password');
              }}
              onFocusChange={setPasswordFocused}
              error={errors.password}
              nudge={nudge}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={submit}
              trailing={
                <Pressable role="button" aria-label={show ? 'Hide password' : 'Show password'} onPress={() => setShow((s) => !s)} hitSlop={10}>
                  <Animated.View key={show ? 'on' : 'off'} entering={ZoomIn.duration(160)}>
                    {show ? <EyeOff size={20} color={c.muted} /> : <Eye size={20} color={c.muted} />}
                  </Animated.View>
                </Pressable>
              }
            />
            <StrengthMeter password={password} open={passwordFocused || password.length > 0} />
          </View>
        </Animated.View>

        <Animated.View entering={enter(3)} style={[styles.terms, terms.style]}>
          <Checkbox checked={agreed} onToggle={() => setAgreed((a) => !a)} label="Agree to the Terms and Privacy Policy" />
          <Text onPress={() => setAgreed((a) => !a)} style={[styles.termsText, { color: c.muted }]}>
            I agree to the{' '}
            <Text role="link" aria-label="Terms" onPress={() => {}} style={[styles.termsLink, { color: c.link }]}>
              Terms
            </Text>{' '}
            and{' '}
            <Text role="link" aria-label="Privacy Policy" onPress={() => {}} style={[styles.termsLink, { color: c.link }]}>
              Privacy Policy
            </Text>
          </Text>
        </Animated.View>

        <Animated.View entering={enter(4)} style={styles.submitSlot}>
          <SubmitButton status={status} ready={ready} onPress={submit} />
        </Animated.View>

        <Animated.View entering={enter(5)} style={styles.dividerRow}>
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <Text style={[styles.dividerLabel, { color: c.muted }]}>or</Text>
          <View style={[styles.divider, { backgroundColor: c.border }]} />
        </Animated.View>

        <Animated.View entering={enter(6)} style={styles.socialRow}>
          {[
            { label: 'Apple', logo: <AppleLogo color={c.fg} /> },
            { label: 'Google', logo: <GoogleLogo /> },
          ].map((s) => (
            <Tap key={s.label} label={`Sign up with ${s.label}`} to={0.96} style={styles.fill}>
              <View style={[styles.social, { borderColor: c.border, backgroundColor: c.field }]}>
                {s.logo}
                <Text style={[styles.socialLabel, { color: c.fg }]}>{s.label}</Text>
              </View>
            </Tap>
          ))}
        </Animated.View>

        <View style={styles.spacer} />

        <Animated.View entering={enter(7)} style={styles.footer}>
          <Text style={[styles.footerText, { color: c.muted }]}>Already have an account?</Text>
          <Pressable role="link" aria-label="Sign in" hitSlop={8} onPress={() => on.signIn?.()} testID="signIn">
            <Text style={[styles.footerLink, { color: c.fg }]}>Sign in</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Connected TRG Wrapper ──────────────────────────────────────────────────

export function RegisterScreen({ onBackToLogin }: { onBackToLogin: () => void }) {
  const { register } = useAuth();

  return (
    <SignUpScreen
      data={{ name: '', email: '', password: '', agreed: false }}
      on={{
        signUp: ({ name, email, password }) => register(name, email, password),
        signIn: onBackToLogin,
        back: onBackToLogin,
      }}
    />
  );
}

// ─── Kit ────────────────────────────────────────────────────────────────────

function act<P>(handler: ((params: P) => unknown) | undefined, params: P, ms = 0): Promise<void> {
  if (handler) return Promise.resolve(handler(params)).then(() => undefined);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong. Try again.';
}

function useSynced<T>(value: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setState(value);
  }
  return [state, setState];
}

const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

function Tap({
  children,
  label,
  onPress,
  to = 0.92,
  role = 'button',
  disabled,
  hitSlop = 6,
  style,
  testID,
}: {
  children: ReactNode;
  label: string;
  onPress?: () => void;
  to?: number;
  role?: 'button' | 'link' | 'tab' | 'checkbox' | 'radio' | 'switch';
  disabled?: boolean;
  hitSlop?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      role={role}
      aria-label={label}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPress={onPress}
      hitSlop={hitSlop}
      onPressIn={() => (scale.value = withSpring(to, TAP_SPRING))}
      onPressOut={() => (scale.value = withSpring(1, TAP_SPRING))}
      style={style}
      testID={testID}
    >
      <Animated.View style={pressed}>{children}</Animated.View>
    </Pressable>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24 },
  fill: { flex: 1 },

  band: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', pointerEvents: 'none' },
  bandFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  rings: { position: 'absolute', top: 0, left: 0 },
  veil: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 150 },

  topBar: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { marginLeft: -2 },
  brand: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ACCENT,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    borderTopWidth: 1,
    borderTopColor: tint(ON_ACCENT, 0.35),
  },
  heading: { marginTop: 20 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.8 },
  subtitle: { marginTop: 6, fontSize: 15.5, lineHeight: 22 },

  form: { marginTop: 26, gap: 12 },
  field: {
    height: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: ACCENT,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  fieldBody: { flex: 1, height: '100%', justifyContent: 'center' },
  fieldLabel: { position: 'absolute', left: 0, fontSize: 16, transformOrigin: 'left center', pointerEvents: 'none' },
  fieldInput: { paddingTop: 18, height: '100%', fontSize: 16 },
  fieldError: { fontSize: 13, marginTop: 6, marginLeft: 4 },
  validTick: { width: 22, height: 22, borderRadius: 11, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' },

  meter: { marginTop: 12, paddingHorizontal: 4 },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  segments: { flex: 1, flexDirection: 'row', gap: 5 },
  segment: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  segmentFill: { height: '100%', borderRadius: 3 },
  words: { width: 46, height: 16 },
  word: { position: 'absolute', right: 0, fontSize: 13, lineHeight: 16, fontWeight: '700' },
  rulesClip: { overflow: 'hidden' },
  rules: { paddingTop: 12, flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  rule: { width: '50%', height: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  ruleDisc: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  ruleLabel: { flex: 1, fontSize: 13 },

  terms: { marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 11 },
  termsText: { flex: 1, fontSize: 14, lineHeight: 20 },
  termsLink: { fontWeight: '600' },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, justifyContent: 'center', paddingLeft: 2.5 },
  checkClip: { height: 14, overflow: 'hidden' },

  submitSlot: { marginTop: 20 },
  submit: { height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', borderTopWidth: 1 },
  submitIdle: { shadowColor: ACCENT, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  submitDone: { shadowColor: SUCCESS, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  submitContent: { flexDirection: 'row', alignItems: 'center' },
  submitText: { fontSize: 16, fontWeight: '600' },
  submitArrow: { height: 18, overflow: 'hidden', alignItems: 'flex-end' },
  submitDoneContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  submitDoneLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  spinner: { width: 20, height: 20, borderRadius: 10, borderWidth: 2.5, borderColor: tint(ON_ACCENT, 0.35), borderTopColor: ON_ACCENT },

  dividerRow: { marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { flex: 1, height: 1 },
  dividerLabel: { fontSize: 13 },
  socialRow: { marginTop: 18, flexDirection: 'row', gap: 12 },
  social: { height: 52, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  socialLabel: { fontSize: 15, fontWeight: '600' },

  spacer: { flex: 1, minHeight: 20 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  footerText: { fontSize: 15 },
  footerLink: { fontSize: 15, fontWeight: '700' },
});
