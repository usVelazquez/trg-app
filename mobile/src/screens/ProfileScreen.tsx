import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ChevronLeft,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { User } from '../types/trg';

const ACCENT = '#F59E0B';
const ON_ACCENT = '#0A0A0A';
const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

function usePalette() {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#000000' : '#FAFAFA',
    fg: dark ? '#FAFAFA' : '#0A0A0A',
    muted: dark ? '#8E8E93' : '#71717A',
    faint: dark ? '#5A5A60' : '#A1A1AA',
    card: dark ? '#141416' : '#FFFFFF',
    inputBg: dark ? '#1C1C1F' : '#F4F4F5',
    border: dark ? '#26262A' : '#E4E4E7',
    dangerBg: dark ? 'rgba(239, 68, 68, 0.08)' : 'rgba(239, 68, 68, 0.05)',
    dangerBorder: dark ? 'rgba(239, 68, 68, 0.35)' : 'rgba(239, 68, 68, 0.3)',
    heroGradient: dark
      ? (['#F3E5B5', '#E7D4B5', '#D8C7C4'] as const)
      : (['#FEF3C7', '#FDE68A', '#F59E0B'] as const),
  };
}

function Tap({
  children,
  onPress,
  to = 0.96,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  to?: number;
  style?: object;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (scale.value = withSpring(to, TAP_SPRING))}
      onPressOut={() => (scale.value = withSpring(1, TAP_SPRING))}
      style={style}
    >
      <Animated.View style={animated}>{children}</Animated.View>
    </Pressable>
  );
}

export function ProfileScreen({ onBack }: { onBack: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser, clearLocalSession } = useAuth();

  // Datos personales
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [savingInfo, setSavingInfo] = useState(false);

  // Cambio de contraseña
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Modal de eliminación de cuenta
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  const initials = (name || user?.name || 'TR')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  async function handleUpdateInfo() {
    if (name.trim().length < 2) {
      Alert.alert('Nombre inválido', 'Ingresa tu nombre completo.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      Alert.alert('Correo inválido', 'Ingresa un correo electrónico válido.');
      return;
    }

    setSavingInfo(true);
    try {
      const res = await apiRequest<{ message: string; user: User }>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
        }),
      });

      if (res?.user) {
        updateUser(res.user);
      }
      Alert.alert('Listo', 'Tu información personal ha sido actualizada.');
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'No se pudo actualizar el perfil');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleUpdatePassword() {
    if (!currentPassword) {
      Alert.alert('Contraseña requerida', 'Escribe tu contraseña actual.');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Contraseña corta', 'La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('No coinciden', 'La confirmación no coincide con la nueva contraseña.');
      return;
    }

    setSavingPassword(true);
    try {
      await apiRequest('/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          current_password: currentPassword,
          password: newPassword,
          password_confirmation: confirmPassword,
        }),
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Contraseña actualizada', 'Tu nueva contraseña ya está activa.');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudo cambiar la contraseña');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    if (!deletePassword) {
      Alert.alert('Contraseña requerida', 'Ingresa tu contraseña para confirmar.');
      return;
    }

    setDeletingAccount(true);
    try {
      await apiRequest('/profile', {
        method: 'DELETE',
        body: JSON.stringify({
          current_password: deletePassword,
        }),
      });

      setDeleteModalVisible(false);
      await clearLocalSession();
    } catch (error: any) {
      Alert.alert('No se pudo eliminar', error.message || 'Verifica tu contraseña e intenta de nuevo.');
    } finally {
      setDeletingAccount(false);
    }
  }

  function confirmLogout() {
    Alert.alert('Cerrar sesión', '¿Deseas salir de tu cuenta en este dispositivo?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: logout },
    ]);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: c.bg }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        {/* ─── Cabecera curva con Avatar ─── */}
        <LinearGradient
          colors={c.heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroContainer, { paddingTop: insets.top + 10 }]}
        >
          <View style={styles.topBar}>
            <Tap onPress={onBack} to={0.9}>
              <View style={styles.circleBtn}>
                <ChevronLeft size={21} color="#FAFAFA" strokeWidth={2.2} />
              </View>
            </Tap>

            <Text style={styles.heroHeaderTitle}>Mi perfil</Text>

            <Tap onPress={confirmLogout} to={0.9}>
              <View style={styles.circleBtn}>
                <LogOut size={18} color="#EF4444" strokeWidth={2.2} />
              </View>
            </Tap>
          </View>

          <Animated.View entering={FadeInDown.duration(380)} style={styles.avatarSection}>
            <View style={styles.avatarLarge}>
              <Text style={styles.avatarLargeText}>{initials}</Text>
            </View>
            <Text style={styles.profileName}>{user?.name ?? 'Usuario TRG'}</Text>
            <Text style={styles.profileEmail}>{user?.email ?? ''}</Text>
          </Animated.View>
        </LinearGradient>

        {/* ─── Cuerpo ─── */}
        <View style={styles.body}>
          {/* 1. Editar información personal */}
          <Animated.View
            entering={FadeInDown.delay(70).duration(380)}
            style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
          >
            <Text style={[styles.cardTitle, { color: c.fg }]}>Información personal</Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: c.muted }]}>Nombre completo</Text>
              <View style={[styles.inputBox, { backgroundColor: c.inputBg, borderColor: c.border }]}>
                <UserIcon size={17} color={c.muted} />
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Tu nombre"
                  placeholderTextColor={c.faint}
                  autoCapitalize="words"
                  selectionColor={ACCENT}
                  style={[styles.input, { color: c.fg }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: c.muted }]}>Correo electrónico</Text>
              <View style={[styles.inputBox, { backgroundColor: c.inputBg, borderColor: c.border }]}>
                <Mail size={17} color={c.muted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="correo@ejemplo.com"
                  placeholderTextColor={c.faint}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  selectionColor={ACCENT}
                  style={[styles.input, { color: c.fg }]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleUpdateInfo}
              disabled={savingInfo}
              style={styles.primaryBtn}
            >
              {savingInfo ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.primaryBtnText}>Guardar cambios</Text>
              )}
            </Pressable>
          </Animated.View>

          {/* 2. Cambiar contraseña */}
          <Animated.View
            entering={FadeInDown.delay(130).duration(380)}
            style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
          >
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: c.fg }]}>Seguridad</Text>
              <Pressable onPress={() => setShowPasswords((s) => !s)} hitSlop={8}>
                {showPasswords ? (
                  <EyeOff size={18} color={c.muted} />
                ) : (
                  <Eye size={18} color={c.muted} />
                )}
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: c.muted }]}>Contraseña actual</Text>
              <View style={[styles.inputBox, { backgroundColor: c.inputBg, borderColor: c.border }]}>
                <Lock size={17} color={c.muted} />
                <TextInput
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="••••••••"
                  placeholderTextColor={c.faint}
                  secureTextEntry={!showPasswords}
                  autoCapitalize="none"
                  selectionColor={ACCENT}
                  style={[styles.input, { color: c.fg }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: c.muted }]}>Nueva contraseña</Text>
              <View style={[styles.inputBox, { backgroundColor: c.inputBg, borderColor: c.border }]}>
                <Lock size={17} color={c.muted} />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Mínimo 8 caracteres"
                  placeholderTextColor={c.faint}
                  secureTextEntry={!showPasswords}
                  autoCapitalize="none"
                  selectionColor={ACCENT}
                  style={[styles.input, { color: c.fg }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: c.muted }]}>Confirmar nueva contraseña</Text>
              <View style={[styles.inputBox, { backgroundColor: c.inputBg, borderColor: c.border }]}>
                <Lock size={17} color={c.muted} />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Repite la nueva contraseña"
                  placeholderTextColor={c.faint}
                  secureTextEntry={!showPasswords}
                  autoCapitalize="none"
                  selectionColor={ACCENT}
                  style={[styles.input, { color: c.fg }]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleUpdatePassword}
              disabled={savingPassword}
              style={[
                styles.secondaryBtn,
                { backgroundColor: c.inputBg, borderColor: c.border },
              ]}
            >
              {savingPassword ? (
                <ActivityIndicator color={ACCENT} />
              ) : (
                <Text style={[styles.secondaryBtnText, { color: c.fg }]}>
                  Actualizar contraseña
                </Text>
              )}
            </Pressable>
          </Animated.View>

          {/* 3. Zona de peligro: Eliminar cuenta */}
          <Animated.View
            entering={FadeInDown.delay(190).duration(380)}
            style={[
              styles.dangerCard,
              { backgroundColor: c.dangerBg, borderColor: c.dangerBorder },
            ]}
          >
            <View style={styles.dangerHeader}>
              <AlertTriangle size={19} color="#EF4444" />
              <Text style={styles.dangerTitle}>Eliminar cuenta</Text>
            </View>

            <Text style={[styles.dangerDesc, { color: c.muted }]}>
              Esta acción es permanente y eliminará todos tus movimientos, cuentas, categorías y metas de ahorro.
            </Text>

            <Pressable
              onPress={() => {
                setDeletePassword('');
                setDeleteModalVisible(true);
              }}
              style={styles.deleteBtn}
            >
              <Trash2 size={17} color="#FFFFFF" />
              <Text style={styles.deleteBtnText}>Eliminar mi cuenta</Text>
            </Pressable>
          </Animated.View>
        </View>
      </ScrollView>

      {/* ─── Modal de confirmación para eliminar cuenta ─── */}
      <Modal
        visible={deleteModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setDeleteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalContainer, { backgroundColor: c.bg }]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: c.fg }]}>Confirmar eliminación</Text>
            <Pressable
              onPress={() => setDeleteModalVisible(false)}
              style={[styles.modalClose, { backgroundColor: c.card, borderColor: c.border }]}
            >
              <X size={18} color={c.fg} />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[styles.modalWarning, { color: c.muted }]}>
              Por tu seguridad, escribe tu contraseña actual para borrar definitivamente tu cuenta y todos tus registros financieros.
            </Text>

            <Text style={[styles.label, { color: c.muted }]}>Contraseña actual</Text>
            <View style={[styles.inputBox, { backgroundColor: c.card, borderColor: c.border }]}>
              <Lock size={17} color={c.muted} />
              <TextInput
                value={deletePassword}
                onChangeText={setDeletePassword}
                placeholder="Tu contraseña"
                placeholderTextColor={c.faint}
                secureTextEntry
                autoCapitalize="none"
                selectionColor="#EF4444"
                style={[styles.input, { color: c.fg }]}
              />
            </View>

            <Pressable
              onPress={handleDeleteAccount}
              disabled={deletingAccount}
              style={[styles.deleteBtn, { marginTop: 10 }]}
            >
              {deletingAccount ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.deleteBtnText}>Sí, eliminar cuenta para siempre</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heroContainer: {
    paddingHorizontal: 20,
    paddingBottom: 26,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#121214',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0A0A0A',
  },
  avatarSection: {
    alignItems: 'center',
    marginTop: 14,
  },
  avatarLarge: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#121214',
    borderWidth: 2.5,
    borderColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarLargeText: {
    color: '#FAFAFA',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  profileName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0A0A0A',
    letterSpacing: -0.5,
  },
  profileEmail: {
    fontSize: 14,
    fontWeight: '500',
    color: '#27272A',
    marginTop: 2,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 18,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  primaryBtn: {
    marginTop: 4,
    height: 50,
    borderRadius: 15,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: ON_ACCENT,
    fontSize: 15.5,
    fontWeight: '700',
  },
  secondaryBtn: {
    marginTop: 4,
    height: 48,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dangerCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  dangerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dangerTitle: {
    color: '#EF4444',
    fontSize: 16.5,
    fontWeight: '700',
  },
  dangerDesc: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  deleteBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#EF4444',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  deleteBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  modalContainer: {
    flex: 1,
    paddingTop: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    paddingHorizontal: 20,
    gap: 14,
  },
  modalWarning: {
    fontSize: 14.5,
    lineHeight: 21,
    marginBottom: 4,
  },
});
