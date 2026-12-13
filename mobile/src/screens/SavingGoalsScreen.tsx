import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Plus, Search, X } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { Account, SavingGoal } from '../types/trg';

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
    track: dark ? '#26262A' : '#E4E4E7',
    border: dark ? '#26262A' : '#E4E4E7',
    bannerGradient: dark
      ? (['#F3E5B5', '#E7D4B5', '#D8C7C4'] as const)
      : (['#FEF3C7', '#FDE68A', '#F59E0B'] as const),
    progressGradient: ['#F5D0FE', '#DCFCE7', '#FEF08A'] as const,
  };
}

function formatMoney(value: number | string): string {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  const safe = Number.isNaN(num) ? 0 : num;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `$${formatted}`;
}

function formatDeadline(deadline: string | null): string {
  if (!deadline) return 'Sin fecha';
  const [y, m, d] = deadline.split('T')[0].split('-');
  if (!y || !m || !d) return deadline;
  return `${d}/${m}/${y}`;
}

function Tap({
  children,
  onPress,
  to = 0.97,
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

function GoalCard({
  goal,
  index,
  onDetails,
  onContribute,
}: {
  goal: SavingGoal;
  index: number;
  onDetails: (g: SavingGoal) => void;
  onContribute: (g: SavingGoal) => void;
}) {
  const c = usePalette();
  const target = Math.max(parseFloat(goal.target_amount) || 0, 1);
  const saved = Math.max(parseFloat(goal.saved_amount) || 0, 0);
  const pct = Math.min(Math.round((saved / target) * 100), 100);

  const widthAnim = useSharedValue(0);
  useEffect(() => {
    widthAnim.value = withTiming(pct, {
      duration: 600,
      easing: Easing.out(Easing.cubic),
    });
  }, [pct, widthAnim]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthAnim.value}%`,
  }));

  return (
    <Animated.View entering={FadeInDown.delay(index * 55).duration(380)}>
      <Tap onPress={() => onContribute(goal)} to={0.985}>
        <View
          style={[
            styles.goalCard,
            { backgroundColor: c.card, borderColor: c.border },
          ]}
        >
          {/* Encabezado: Título + Más detalles */}
          <View style={styles.goalHeader}>
            <Text style={[styles.goalName, { color: c.fg }]}>{goal.name}</Text>
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                onDetails(goal);
              }}
              hitSlop={10}
            >
              <Text style={[styles.detailsLink, { color: c.muted }]}>
                Más detalles
              </Text>
            </Pressable>
          </View>

          {/* Barra de progreso */}
          <View style={styles.progressBlock}>
            <Text style={[styles.progressCaption, { color: c.muted }]}>
              Progreso
            </Text>

            <View style={styles.pctRow}>
              <Text style={[styles.pctText, { color: c.faint }]}>0%</Text>
              <Text style={[styles.pctCurrent, { color: c.fg }]}>{pct}%</Text>
              <Text style={[styles.pctText, { color: c.faint }]}>100%</Text>
            </View>

            <View style={[styles.progressTrack, { backgroundColor: c.track }]}>
              <Animated.View style={[styles.progressFillWrap, fillStyle]}>
                <LinearGradient
                  colors={c.progressGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.progressGradient}
                />
              </Animated.View>
            </View>
          </View>

          {/* Métricas inferiores: Meta | Ahorrado | Fecha límite */}
          <View style={styles.metricsRow}>
            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: c.muted }]}>Meta</Text>
              <Text style={[styles.metricValue, { color: c.fg }]}>
                {formatMoney(target)}
              </Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: c.muted }]}>
                Ahorrado
              </Text>
              <Text style={[styles.metricValue, { color: c.fg }]}>
                {formatMoney(saved)}
              </Text>
            </View>

            <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
              <Text style={[styles.metricLabel, { color: c.muted }]}>
                Fecha límite
              </Text>
              <Text style={[styles.metricValue, { color: c.fg }]}>
                {formatDeadline(goal.deadline)}
              </Text>
            </View>
          </View>
        </View>
      </Tap>
    </Animated.View>
  );
}

export function SavingGoalsScreen({ onBack }: { onBack: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();

  const [goals, setGoals] = useState<SavingGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectAccountId] = useState<number | null>(null);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Goal Modal
  const [formVisible, setFormVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingGoal | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // Quick Contribute Modal
  const [contributeGoal, setContributeGoal] = useState<SavingGoal | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositing, setDepositing] = useState(false);
  const depositInputRef = useRef<TextInput>(null);

  const loadGoals = useCallback(async () => {
  try {
    const [goalsRes, accRes] = await Promise.all([
      apiRequest<{ data: SavingGoal[] }>('/saving-goals'),
      apiRequest<Account[] | { data: Account[] }>('/accounts').catch(() => []),
    ]);
    setGoals(Array.isArray(goalsRes) ? goalsRes : goalsRes.data ?? []);
    const loadedAccounts = Array.isArray(accRes) ? accRes : accRes?.data ?? [];
    setAccounts(loadedAccounts);
  } catch (error: any) {
    Alert.alert('Error', error.message || 'No se pudieron cargar las metas');
  } finally {
    setLoading(false);
    setRefreshing(false);
  }
}, []);


  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  function openCreateModal() {
    setEditingGoal(null);
    setName('');
    setTargetAmount('');
    setSavedAmount('0');
    setDeadline('');
    setFormVisible(true);
  }

  function openEditModal(goal: SavingGoal) {
    setEditingGoal(goal);
    setName(goal.name);
    setTargetAmount(String(goal.target_amount));
    setSavedAmount(String(goal.saved_amount));
    setDeadline(goal.deadline ? goal.deadline.split('T')[0] : '');
    setFormVisible(true);
  }

  async function handleSaveGoal() {
    const targetNum = parseFloat(targetAmount.replace(',', '.'));
    const savedNum = parseFloat(savedAmount.replace(',', '.') || '0');

    if (!name.trim()) {
      Alert.alert('Nombre requerido', 'Escribe un nombre para tu meta.');
      return;
    }
    if (Number.isNaN(targetNum) || targetNum <= 0) {
      Alert.alert('Meta inválida', 'Ingresa un monto objetivo mayor a cero.');
      return;
    }

    setSavingForm(true);
    try {
      const endpoint = editingGoal
        ? `/saving-goals/${editingGoal.id}`
        : '/saving-goals';
      const method = editingGoal ? 'PATCH' : 'POST';

      await apiRequest(endpoint, {
        method,
        body: JSON.stringify({
          name: name.trim(),
          target_amount: targetNum,
          saved_amount: Number.isNaN(savedNum) ? 0 : savedNum,
          deadline: deadline.trim() || null,
        }),
      });

      setFormVisible(false);
      loadGoals();
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'Verifica los datos');
    } finally {
      setSavingForm(false);
    }
  }

  function confirmDeleteGoal(goal: SavingGoal) {
    Alert.alert(
      'Eliminar meta',
      `¿Eliminar "${goal.name}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/saving-goals/${goal.id}`, { method: 'DELETE' });
              setFormVisible(false);
              loadGoals();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'No se pudo eliminar');
            }
          },
        },
      ]
    );
  }

  async function handleContribute() {
    if (!contributeGoal) return;
    const amountNum = parseFloat(depositAmount.replace(',', '.'));
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      Alert.alert('Monto inválido', 'Ingresa una cantidad mayor a cero.');
      return;
    }

    setDepositing(true);
    try {
      await apiRequest(`/saving-goals/${contributeGoal.id}/contribute`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amountNum ,
          account_id: selectedAccountId,
        }),
      });
      setContributeGoal(null);
      setDepositAmount('');
      loadGoals();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudo registrar el abono');
    } finally {
      setDepositing(false);
    }
  }

  const filteredGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return goals;
    return goals.filter((g) => g.name.toLowerCase().includes(q));
  }, [goals, searchQuery]);

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + 8 }]}>
      {/* Barra superior */}
      <View style={styles.topBar}>
        <Tap onPress={onBack} to={0.9}>
          <View
            style={[
              styles.circleBtn,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <ChevronLeft size={21} color={c.fg} />
          </View>
        </Tap>

        <Tap onPress={() => setSearchOpen((prev) => !prev)} to={0.92}>
          <View
            style={[
              styles.searchPill,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <Search size={18} color={c.fg} strokeWidth={2.1} />
          </View>
        </Tap>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 36 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadGoals();
            }}
            tintColor={ACCENT}
          />
        }
      >
        {/* Título principal */}
        <Animated.Text
          entering={FadeInDown.duration(360)}
          style={[styles.pageTitle, { color: c.fg }]}
        >
          Mis metas de ahorro
        </Animated.Text>

        {/* Buscador desplegable */}
        {searchOpen && (
          <View
            style={[
              styles.searchBox,
              { backgroundColor: c.card, borderColor: ACCENT },
            ]}
          >
            <Search size={16} color={c.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar meta de ahorro..."
              placeholderTextColor={c.faint}
              style={[styles.searchInput, { color: c.fg }]}
              autoFocus
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')}>
                <X size={16} color={c.muted} />
              </Pressable>
            )}
          </View>
        )}

        {/* Tarjeta destacada: Agregar Nueva meta */}
        <Animated.View entering={FadeInDown.delay(60).duration(400)}>
          <Tap onPress={openCreateModal} to={0.975}>
            <LinearGradient
              colors={c.bannerGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.newGoalBanner}
            >
              <View style={styles.bannerTop}>
                <View style={styles.bannerPlusCircle}>
                  <Plus size={18} color="#0A0A0A" strokeWidth={2.2} />
                </View>
              </View>
              <View>
                <Text style={styles.bannerSub}>Agregar</Text>
                <Text style={styles.bannerTitle}>Nueva meta</Text>
              </View>
            </LinearGradient>
          </Tap>
        </Animated.View>

        {/* Lista de metas */}
        <Text style={[styles.sectionTitle, { color: c.fg }]}>
          Lista de metas
        </Text>

        {loading && !refreshing ? (
          <ActivityIndicator
            size="large"
            color={ACCENT}
            style={{ marginVertical: 32 }}
          />
        ) : filteredGoals.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <Text style={[styles.emptyText, { color: c.muted }]}>
              {searchQuery
                ? 'No hay metas que coincidan con tu búsqueda.'
                : 'Aún no tienes metas de ahorro. Toca "Nueva meta" para crear la primera.'}
            </Text>
          </View>
        ) : (
          filteredGoals.map((goal, idx) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              index={idx}
              onDetails={openEditModal}
              onContribute={(g) => {
                setContributeGoal(g);
                setDepositAmount('');
              }}
            />
          ))
        )}
      </ScrollView>

      {/* Modal: Crear o Editar Meta */}
      <Modal
        visible={formVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setFormVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalContainer, { backgroundColor: c.bg }]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: c.fg }]}>
              {editingGoal ? 'Detalles de la meta' : 'Nueva meta de ahorro'}
            </Text>
            <Pressable
              onPress={() => setFormVisible(false)}
              style={[
                styles.circleBtn,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <X size={18} color={c.fg} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.modalBody}
          >
            <Text style={[styles.caption, { color: c.muted }]}>
              Nombre de la meta
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Ej. Viaje a Japón, Fondo de emergencia..."
              placeholderTextColor={c.faint}
              selectionColor={ACCENT}
              style={[
                styles.input,
                { backgroundColor: c.card, borderColor: c.border, color: c.fg },
              ]}
            />

            <Text style={[styles.caption, { color: c.muted }]}>
              Monto objetivo
            </Text>
            <TextInput
              value={targetAmount}
              onChangeText={setTargetAmount}
              placeholder="5000.00"
              placeholderTextColor={c.faint}
              keyboardType="decimal-pad"
              selectionColor={ACCENT}
              style={[
                styles.input,
                { backgroundColor: c.card, borderColor: c.border, color: c.fg },
              ]}
            />

            <Text style={[styles.caption, { color: c.muted }]}>
              Monto ahorrado actual
            </Text>
            <TextInput
              value={savedAmount}
              onChangeText={setSavedAmount}
              placeholder="0.00"
              placeholderTextColor={c.faint}
              keyboardType="decimal-pad"
              selectionColor={ACCENT}
              style={[
                styles.input,
                { backgroundColor: c.card, borderColor: c.border, color: c.fg },
              ]}
            />

            <Text style={[styles.caption, { color: c.muted }]}>
              Fecha límite (AAAA-MM-DD, opcional)
            </Text>
            <TextInput
              value={deadline}
              onChangeText={setDeadline}
              placeholder="2027-06-15"
              placeholderTextColor={c.faint}
              selectionColor={ACCENT}
              style={[
                styles.input,
                { backgroundColor: c.card, borderColor: c.border, color: c.fg },
              ]}
            />

            <Pressable
              onPress={handleSaveGoal}
              disabled={savingForm}
              style={styles.saveBtn}
            >
              {savingForm ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.saveBtnText}>Guardar meta</Text>
              )}
            </Pressable>

            {editingGoal && (
              <Pressable
                onPress={() => confirmDeleteGoal(editingGoal)}
                style={{ paddingVertical: 12, alignItems: 'center' }}
              >
                <Text style={{ color: '#EF4444', fontWeight: '600', fontSize: 15 }}>
                  Eliminar meta
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal rápido: Abonar a una meta */}
      <Modal
        visible={Boolean(contributeGoal)}
        animationType="slide"
        presentationStyle="pageSheet"
        onShow={() => setTimeout(() => depositInputRef.current?.focus(),120)}
        onRequestClose={() => setContributeGoal(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalContainer, { backgroundColor: c.bg }]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: c.fg }]}>
              Abonar a {contributeGoal?.name}
            </Text>
            <Pressable
              onPress={() => setContributeGoal(null)}
              style={[
                styles.circleBtn,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <X size={18} color={c.fg} />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[styles.caption, { color: c.muted }]}>
              Cantidad a abonar
            </Text>
            <TextInput
              ref={depositInputRef}
              value={depositAmount}
              onChangeText={(text) => {
                const sanitized = text.replace(',', '.').replace(/[^0-9.]/g, '');
                setDepositAmount(sanitized);
              }}
              placeholder="0.00"
              placeholderTextColor={c.faint}
              keyboardType="decimal-pad"
              selectionColor={ACCENT}
              style={[
                styles.input,
                {
                  backgroundColor: c.card,
                  borderColor: c.border,
                  color: c.fg,
                  fontSize: 24,
                  fontWeight: '700',
                },
              ]}
            />

            <Text style={[styles.caption, {color: c.muted}]}>
              Descontar de una cuenta (opcional)
            </Text>
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap:8}}>
              <Pressable
              onPress={() => setSelectAccountId(null)}
              style={[
                styles.accountChip,
                {
                  backgroundColor: selectedAccountId === null ? ACCENT: c.card,
                  borderBlockColor: selectedAccountId === null ? ACCENT: c.border,
                },
              ]}>
                <Text
                style={{
                  color: selectedAccountId === null ? ON_ACCENT : c.fg,
                  fontWeight: '600',
                  fontSize: 13,
                }}>
                  No descontar
                </Text>
              </Pressable>

              {accounts.map((acc) => {
                const active = acc.id === selectedAccountId;
                return(
                  <Pressable
                  key={acc.id}
                  onPress={() => setSelectAccountId(acc.id)}
                  style={[
                    styles.accountChip,
                    {
                      backgroundColor: active ? ACCENT : c.card,
                      borderColor: active ? ACCENT : c.border,
                    },
                  ]}>
                    <Text
                    style={{
                      color: active ? ON_ACCENT : c.fg,
                      fontWeight: '600',
                      fontSize: 13,
                    }}>
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={handleContribute}
              disabled={depositing}
              style={styles.saveBtn}
            >
              {depositing ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.saveBtnText}>Sumar al ahorro</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: {
    width: 58,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 20,
    gap: 18,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '400',
    letterSpacing: -0.6,
    marginTop: 4,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
  },
  newGoalBanner: {
    borderRadius: 24,
    padding: 20,
    minHeight: 118,
    justifyContent: 'space-between',
  },
  bannerTop: {
    alignItems: 'flex-end',
  },
  bannerPlusCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#0A0A0A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerSub: {
    fontSize: 13,
    fontWeight: '500',
    color: '#27272A',
  },
  bannerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0A0A0A',
    letterSpacing: -0.4,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '500',
    letterSpacing: -0.3,
    marginTop: 4,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  goalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalName: {
    fontSize: 16,
    fontWeight: '700',
  },
  detailsLink: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  progressBlock: {
    gap: 6,
  },
  progressCaption: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  pctRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pctText: {
    fontSize: 11,
    fontWeight: '500',
  },
  pctCurrent: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 11,
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressFillWrap: {
    height: '100%',
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressGradient: {
    flex: 1,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  metricCol: {
    flex: 1,
    gap: 3,
  },
  metricLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 14.5,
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
    paddingBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  modalBody: {
    paddingHorizontal: 20,
    gap: 14,
  },
  caption: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  saveBtn: {
    marginTop: 10,
    height: 54,
    borderRadius: 16,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: ON_ACCENT,
    fontSize: 16,
    fontWeight: '700',
  },
  accountChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1
  }
});
