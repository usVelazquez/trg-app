import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref, type Dispatch, type SetStateAction } from 'react';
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
  useColorScheme,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ArrowRight, Check, Eye, EyeOff, KeyRound } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';

// ─── Brand ──────────────────────────────────────────────────────────────────
// The screen's accent. Every accent colour below derives from these, so changing them rebrands the screen.

const ACCENT = '#F59E0B';
const ON_ACCENT = '#0A0A0A'; // text and icons on an accent fill
const SECONDARY = '#E3341E'; // the second bloom behind the form

/** `hex` at `alpha` opacity, as rgba(). */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** `hex` with its hue turned by `deg` degrees and its HSL lightness and saturation moved by `light` / `sat` (-1 to 1). */
function spin(hex: string, deg: number, light = 0, sat = 0) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const s = Math.min(1, Math.max(0, (d === 0 ? 0 : d / (1 - Math.abs(max + min - 1))) + sat));
  const l = Math.min(1, Math.max(0, (max + min) / 2 + light));
  const h0 = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const h = (((h0 * 60 + deg) % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (m: number) => {
    const k = (m + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

// ─── Contract ───────────────────────────────────────────────────────────────

export type Data = Record<string, never>;
export type Actions = {
  signIn?: (p: { email: string; password: string }) => void | Promise<void>;
  forgotPassword?: () => void;
  /** Create an account. */
  signUp?: () => void;
};
type Props = { data?: Data; on?: Actions; chrome?: { tabBar?: boolean } };

const SAMPLE: Data = {};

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
    sub: dark ? '#A3A3A3' : '#737373',
    muted: dark ? '#8E8E93' : '#71717A',
    faint: dark ? '#5A5A60' : '#A1A1AA',
    field: dark ? '#141416' : '#FFFFFF',
    border: dark ? '#2A2A2E' : '#E4E4E7',
    error: dark ? '#FF6B6B' : '#E5484D',
  };
}

// ─── Background: two soft blooms drifting behind the brand mark ─────────────

function Bloom({ color, size, from, to, duration }: { color: string; size: number; from: [number, number]; to: [number, number]; duration: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [duration, t]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(t.value, [0, 1], [from[0], to[0]]) },
      { translateY: interpolate(t.value, [0, 1], [from[1], to[1]]) },
      { scale: interpolate(t.value, [0, 1], [1, 1.15]) },
    ],
  }));
  const id = `bloom-${color.slice(1)}`;
  return (
    <Animated.View pointerEvents="none" style={[styles.bloom, { width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.55} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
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

// ─── A field whose label floats up on focus ─────────────────────────────────

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  valid?: boolean;
  trailing?: ReactNode;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
} & Omit<TextInputProps, 'value' | 'onChangeText'>;

function Field({ label, value, onChangeText, error, valid, trailing, inputRef, ...input }: FieldProps) {
  const c = usePalette();
  const [focused, setFocused] = useState(false);
  const lift = useSharedValue(value ? 1 : 0);
  const ring = useSharedValue(0);

  useEffect(() => {
    lift.value = withTiming(focused || value ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
    ring.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, value, lift, ring]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(lift.value, [0, 1], [0, -11]) }, { scale: interpolate(lift.value, [0, 1], [1, 0.8]) }],
  }));
  const boxStyle = useAnimatedStyle(() => ({
    borderColor: error ? c.error : interpolateColor(ring.value, [0, 1], [c.border, ACCENT]),
    shadowOpacity: ring.value * 0.18,
  }));

  return (
    <View>
      <Animated.View style={[styles.field, { backgroundColor: c.field }, boxStyle]}>
        <View style={styles.fieldBody}>
          <Animated.Text pointerEvents="none" style={[styles.fieldLabel, { color: focused ? ACCENT : c.muted }, labelStyle]}>
            {label}
          </Animated.Text>
          <TextInput
            ref={inputRef}
            {...input}
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-label={label}
            placeholderTextColor={c.faint}
            selectionColor={ACCENT}
            style={[styles.fieldInput, { color: c.fg }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
          />
        </View>
        {valid && !trailing && (
          <Animated.View entering={ZoomIn.springify().damping(16).stiffness(100).mass(1)} style={styles.validTick}>
            <Check size={13} color={ON_ACCENT} strokeWidth={3} />
          </Animated.View>
        )}
        {trailing}
      </Animated.View>
      {error ? (
        <Animated.Text entering={FadeInDown.duration(180)} style={[styles.fieldError, { color: c.error }]}>
          {error}
        </Animated.Text>
      ) : null}
    </View>
  );
}

// ─── Primary button: press, spin, tick ──────────────────────────────────────

type Status = 'idle' | 'loading' | 'done';

function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[styles.spinner, style]} />;
}

function SubmitButton({ status, onPress }: { status: Status; onPress: () => void }) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      role="button"
      aria-label="Sign in"
      aria-busy={status === 'loading'}
      disabled={status !== 'idle'}
      onPress={onPress}
      testID="signIn"
      onPressIn={() => (scale.value = withSpring(0.97, SPRING))}
      onPressOut={() => (scale.value = withSpring(1, SPRING))}
    >
      <Animated.View style={[styles.submit, status === 'done' ? styles.submitDone : styles.submitIdle, style]}>
        {status === 'idle' && (
          <Animated.View entering={FadeIn.duration(150)} style={styles.submitContent}>
            <Text style={[styles.submitLabel, { color: ON_ACCENT }]}>Sign in</Text>
            <ArrowRight size={18} color={ON_ACCENT} strokeWidth={2.4} />
          </Animated.View>
        )}
        {status === 'loading' && <Spinner />}
        {status === 'done' && (
          <Animated.View entering={ZoomIn.springify().damping(16).stiffness(100).mass(1)} style={styles.submitContent}>
            <Check size={20} color="#fff" strokeWidth={3} />
            <Text style={styles.submitLabel}>Signed in</Text>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

function SocialButton({ label, children, onPress }: { label: string; children: ReactNode; onPress?: () => void }) {
  const c = usePalette();
  return (
    <Tap label={label} onPress={onPress} to={0.96} hitSlop={0} style={styles.socialSlot}>
      <View style={[styles.social, { borderColor: c.border, backgroundColor: c.field }]}>{children}</View>
    </Tap>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function SignInScreen({ data = SAMPLE, on = {}, chrome = {} }: Props) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<{ field: 'email' | 'password'; message: string } | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const emailValid = EMAIL_RE.test(email.trim());

  const refuse = (next: { field: 'email' | 'password'; message: string }) => {
    setError(next);
    shake.value = withSequence(
      withTiming(-9, { duration: 50 }),
      withTiming(9, { duration: 60 }),
      withTiming(-6, { duration: 60 }),
      withTiming(6, { duration: 60 }),
      withTiming(0, { duration: 50 })
    );
  };

  const submit = () => {
    if (!emailValid || password.length < 6) {
      return refuse(!emailValid ? { field: 'email', message: 'Enter a valid email address.' } : { field: 'password', message: 'Your password has at least 6 characters.' });
    }
    setError(null);
    setStatus('loading');
    act(on.signIn, { email: email.trim(), password }, 1300).then(
      () => setStatus('done'),
      (e) => {
        setStatus('idle');
        const message = messageOf(e);
        refuse({ field: /email/i.test(message) ? 'email' : 'password', message });
      }
    );
  };

  const enter = (i: number) => FadeInDown.delay(80 + i * 60).duration(500).easing(Easing.out(Easing.cubic));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: c.bg }]}>
      <View pointerEvents="none" style={styles.blooms}>
        <Bloom color={ACCENT} size={360} from={[-120, -140]} to={[-60, -90]} duration={7000} />
        <Bloom color={c.dark ? spin(SECONDARY, 3.5, -0.169, 0.056) : SECONDARY} size={320} from={[170, -120]} to={[120, -60]} duration={9000} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 }]}
      >
        <Animated.View entering={enter(0)} style={styles.brandRow}>
          <View style={styles.brand}>
            <Svg width={26} height={26} viewBox="0 0 24 24">
              <Path fill={ON_ACCENT} d="M4 4h7v7H4zM13 4h7v7h-4l-3-3zM4 13h3l4 4v3H4zM13 13h7v7h-7z" />
            </Svg>
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.heading}>
          <Text style={[styles.title, { color: c.fg }]}>Bienvenido de nuevo</Text>
          <Text style={[styles.subtitle, { color: c.sub }]}>
            Inicia sesión para retomar justo donde lo dejaste.
          </Text>
        </Animated.View>

        <Animated.View entering={enter(2)} style={[styles.form, shakeStyle]}>
          <Field
            label="Email"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              if (error) setError(null);
            }}
            valid={emailValid}
            error={error?.field === 'email' ? error.message : null}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <Field
            inputRef={passwordRef}
            label="Password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (error) setError(null);
            }}
            error={error?.field === 'password' ? error.message : null}
            secureTextEntry={!show}
            autoComplete="password"
            textContentType="password"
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
          <Pressable role="link" aria-label="Forgot password" onPress={() => on.forgotPassword?.()} style={styles.forgot} testID="forgotPassword">
            <Text style={styles.forgotLabel}>Olvidaste tu contraseña?</Text>
          </Pressable>
        </Animated.View>

        <Animated.View entering={enter(3)} style={styles.submitSlot}>
          <SubmitButton status={status} onPress={submit} />
        </Animated.View>

        <Animated.View entering={enter(4)} style={styles.dividerRow}>
          <View style={[styles.rule, { backgroundColor: c.border }]} />
          <Text style={[styles.dividerLabel, { color: c.muted }]}>inicia sesión con</Text>
          <View style={[styles.rule, { backgroundColor: c.border }]} />
        </Animated.View>

        <Animated.View entering={enter(5)} style={styles.socialRow}>
          <SocialButton label="Continue with Apple">
            <AppleLogo color={c.fg} />
            <Text style={[styles.altLabel, { color: c.fg }]}>Apple</Text>
          </SocialButton>
          <SocialButton label="Continue with Google">
            <GoogleLogo />
            <Text style={[styles.altLabel, { color: c.fg }]}>Google</Text>
          </SocialButton>
        </Animated.View>

        <Animated.View entering={enter(6)}>
          <Pressable
            role="button"
            aria-label="Sign in with a passkey"
            style={styles.passkey}
          >
            <KeyRound size={17} color={c.fg} />
            <Text style={[styles.altLabel, { color: c.fg }]}>Usa tu passkey</Text>
          </Pressable>
        </Animated.View>

        <View style={styles.spacer} />

        <Animated.View entering={enter(7)} style={styles.footer}>
          <Text style={[styles.footerText, { color: c.muted }]}>Eres nuevo aqui?</Text>
          <Pressable role="link" aria-label="Create an account" onPress={() => on.signUp?.()} testID="signUp">
            <Text style={[styles.footerLink, { color: c.fg }]}>Crea una cuenta</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Connected TRG Wrapper ──────────────────────────────────────────────────

export function LoginScreen() {
  const { login } = useAuth();

  return (
    <SignInScreen
      on={{
        signIn: ({ email, password }) => login(email, password),
        forgotPassword: () =>
          Alert.alert('Recuperar contraseña', 'Aún no hemos configurado el envío de correos en entorno local.'),
        signUp: () =>
          Alert.alert('Crear cuenta', '¿Quieres que construyamos la pantalla de registro con este mismo diseño?'),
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
  blooms: { position: 'absolute', top: 0, left: 0, right: 0, height: 420, overflow: 'hidden' },
  bloom: { position: 'absolute' },
  content: { flexGrow: 1, paddingHorizontal: 24 },

  brandRow: { alignItems: 'flex-start' },
  brand: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ACCENT,
    shadowOpacity: 0.45,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    borderTopWidth: 1,
    borderTopColor: tint(ON_ACCENT, 0.35),
  },
  heading: { marginTop: 28 },
  title: { fontSize: 34, fontWeight: '700', letterSpacing: -1 },
  subtitle: { marginTop: 8, fontSize: 16, lineHeight: 23 },

  form: { marginTop: 32, gap: 14 },
  field: {
    height: 60,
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
  fieldLabel: { position: 'absolute', left: 0, fontSize: 16, transformOrigin: 'left center' },
  fieldInput: { paddingTop: 18, height: '100%', fontSize: 16 },
  fieldError: { fontSize: 13, marginTop: 6, marginLeft: 4 },
  validTick: { width: 22, height: 22, borderRadius: 11, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'flex-end', paddingVertical: 2 },
  forgotLabel: { color: ACCENT, fontSize: 14, fontWeight: '600' },

  submitSlot: { marginTop: 22 },
  submit: {
    height: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: tint(ON_ACCENT, 0.28),
  },
  submitIdle: { backgroundColor: ACCENT, shadowColor: ACCENT, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  submitDone: { backgroundColor: SUCCESS, shadowColor: SUCCESS, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  submitContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  submitLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  spinner: { width: 20, height: 20, borderRadius: 10, borderWidth: 2.5, borderColor: tint(ON_ACCENT, 0.35), borderTopColor: ON_ACCENT },

  dividerRow: { marginTop: 28, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { flex: 1, height: 1 },
  dividerLabel: { fontSize: 13 },
  socialRow: { marginTop: 20, flexDirection: 'row', gap: 12 },
  socialSlot: { flex: 1 },
  social: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  altLabel: { fontSize: 15, fontWeight: '600' },
  passkey: { marginTop: 12, height: 50, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },

  spacer: { flex: 1, minHeight: 24 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  footerText: { fontSize: 15 },
  footerLink: { fontSize: 15, fontWeight: '700' },
});
