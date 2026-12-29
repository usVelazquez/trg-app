import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  X,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import {
  BudgetItem,
  BudgetStatus,
  BudgetsResponse,
  Category,
} from '../types/trg';

const ACCENT = '#F59E0B';
const ON_ACCENT = '#0A0A0A';
const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

const MONTHS_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

function usePalette() {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#000000' : '#FAFAFA',
    fg: dark ? '#FAFAFA' : '#0A0A0A',
    muted: dark ? '#8E8E93' : '#71717A',
    faint: dark ? '#5A5A60' : '#A1A1AA',
    card: dark ? '#141416' : '#FFFFFF',
    heroCard: '#121214',
    track: dark ? '#26262A' : '#E4E4E7',
    border: dark ? '#26262A' : '#E4E4E7',
  };
}

function formatMoney(value: number | string): string {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  const safe = Number.isNaN(num) ? 0 : num;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}$ ${formatted}`;
}

function sanitizeDecimal(text: string): string {
  const normalized = text.replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
}

function getStatusMeta(status: BudgetStatus) {
  if (status === 'exceeded') {
    return {
      color: '#EF4444',
      bg: 'rgba(239, 68, 68, 0.14)',
      label: 'Excedido',
      Icon: AlertTriangle,
    };
  }
  if (status === 'warning') {
    return {
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.14)',
      label: 'Alerta',
      Icon: AlertTriangle,
    };
  }
  return {
    color: '#22C55E',
    bg: 'rgba(34, 197, 94, 0.14)',
    label: 'En orden',
    Icon: CheckCircle2,
  };
}

function unwrapList<T>(payload: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return [];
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

function ProgressBar({
  percentage,
  color,
  trackColor,
}: {
  percentage: number;
  color: string;
  trackColor: string;
}) {
  const widthAnim = useSharedValue(0);

  useEffect(() => {
    const clamped = Math.min(Math.max(percentage, 0), 100);
    widthAnim.value = withTiming(clamped, {
      duration: 550,
      easing: Easing.out(Easing.cubic),
    });
  }, [percentage, widthAnim]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthAnim.value}%`,
  }));

  return (
    <View style={[styles.progressTrack, { backgroundColor: trackColor }]}>
      <Animated.View
        style={[
          styles.progressFill,
          { backgroundColor: color },
          fillStyle,
        ]}
      />
    </View>
  );
}

function BudgetCard({
  item,
  index,
  onPress,
}: {
  item: BudgetItem;
  index: number;
  onPress: (budget: BudgetItem) => void;
}) {
  const c = usePalette();
  const meta = getStatusMeta(item.status);
  const StatusIcon = meta.Icon;
  const isOver = item.remaining_amount < 0;

  return (
    <Animated.View entering={FadeInDown.delay(index * 45).duration(320)}>
      <Tap onPress={() => onPress(item)} to={0.985}>
        <View
          style={[
            styles.budgetCard,
            { backgroundColor: c.card, borderColor: c.border },
          ]}
        >
          <View style={styles.budgetHeader}>
            <Text numberOfLines={1} style={[styles.budgetName, { color: c.fg }]}>
              {item.category_name}
            </Text>

            <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
              <StatusIcon size={12} color={meta.color} strokeWidth={2.4} />
              <Text style={[styles.statusText, { color: meta.color }]}>
                {meta.label} · {Math.round(item.percentage)}%
              </Text>
            </View>
          </View>

          <ProgressBar
            percentage={item.percentage}
            color={meta.color}
            trackColor={c.track}
          />

          <View style={styles.metricsRow}>
            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: c.muted }]}>Gastado</Text>
              <Text style={[styles.metricValue, { color: c.fg }]}>
                {formatMoney(item.spent_amount)}
              </Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: c.muted }]}>Límite</Text>
              <Text style={[styles.metricValue, { color: c.fg }]}>
                {formatMoney(item.limit_amount)}
              </Text>
            </View>

            <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
              <Text style={[styles.metricLabel, { color: c.muted }]}>
                {isOver ? 'Excedido' : 'Disponible'}
              </Text>
              <Text
                style={[
                  styles.metricValue,
                  { color: isOver ? '#EF4444' : '#22C55E' },
                ]}
              >
                {formatMoney(Math.abs(item.remaining_amount))}
              </Text>
            </View>
          </View>
        </View>
      </Tap>
    </Animated.View>
  );
}

export function BudgetsScreen({ onBack }: { onBack: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const limitInputRef = useRef<TextInput>(null);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [response, setResponse] = useState<BudgetsResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copying, setCopying] = useState(false);

  // Modal Crear / Editar
  const [modalVisible, setModalVisible] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [limitInput, setLimitInput] = useState('');
  const [saving, setSaving] = useState(false);

  const loadBudgets = useCallback(async () => {
    try {
      const [budgetRes, catRes] = await Promise.all([
        apiRequest<BudgetsResponse>(`/budgets?year=${year}&month=${month}`),
        apiRequest<Category[] | { data: Category[] }>('/categories').catch(() => []),
      ]);
      setResponse(budgetRes);
      setCategories(unwrapList(catRes));
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudieron cargar los presupuestos');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [year, month]);

  useEffect(() => {
    setLoading(true);
    loadBudgets();
  }, [loadBudgets]);

  function changeMonth(delta: number) {
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    } else if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    }
    setMonth(nextMonth);
    setYear(nextYear);
  }

  const budgets = useMemo(() => response?.data ?? [], [response]);

  const availableCategories = useMemo(() => {
    const usedIds = new Set(budgets.map((b) => b.category_id));
    return categories.filter(
      (cat) =>
        Boolean(cat.is_expense) &&
        cat.name !== 'Transferencia' &&
        !usedIds.has(cat.id)
    );
  }, [categories, budgets]);

  function openCreateModal() {
    if (availableCategories.length === 0) {
      Alert.alert(
        'Sin categorías disponibles',
        'Todas tus categorías de gasto ya tienen un presupuesto este mes, o aún no has creado categorías de gasto en Catálogos.'
      );
      return;
    }
    setEditingBudget(null);
    setSelectedCategoryId(availableCategories[0].id);
    setLimitInput('');
    setModalVisible(true);
  }

  function openEditModal(budget: BudgetItem) {
    setEditingBudget(budget);
    setSelectedCategoryId(budget.category_id);
    setLimitInput(String(budget.limit_amount));
    setModalVisible(true);
  }

  async function handleSave() {
    const numericLimit = parseFloat(limitInput);
    if (Number.isNaN(numericLimit) || numericLimit <= 0) {
      Alert.alert('Límite inválido', 'Ingresa un monto mensual mayor a cero.');
      return;
    }

    setSaving(true);
    try {
      if (editingBudget) {
        await apiRequest(`/budgets/${editingBudget.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ limit_amount: numericLimit }),
        });
      } else {
        if (!selectedCategoryId) {
          Alert.alert('Categoría requerida', 'Selecciona una categoría de gasto.');
          setSaving(false);
          return;
        }
        await apiRequest('/budgets', {
          method: 'POST',
          body: JSON.stringify({
            category_id: selectedCategoryId,
            year,
            month,
            limit_amount: numericLimit,
          }),
        });
      }

      setModalVisible(false);
      setEditingBudget(null);
      loadBudgets();
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'Verifica los datos');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(budget: BudgetItem) {
    Alert.alert(
      'Eliminar presupuesto',
      `¿Eliminar el límite mensual de "${budget.category_name}" en ${MONTHS_SHORT[month - 1]} ${year}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/budgets/${budget.id}`, { method: 'DELETE' });
              setModalVisible(false);
              setEditingBudget(null);
              loadBudgets();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'No se pudo eliminar');
            }
          },
        },
      ]
    );
  }

  async function handleCopyPrevious() {
    setCopying(true);
    try {
      const res = await apiRequest<{ message: string; copied_count: number }>(
        '/budgets/copy-previous',
        {
          method: 'POST',
          body: JSON.stringify({ year, month }),
        }
      );
      Alert.alert('Listo', res.message || 'Operación completada.');
      if ((res.copied_count ?? 0) > 0) {
        loadBudgets();
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudieron copiar los presupuestos');
    } finally {
      setCopying(false);
    }
  }

  const totalLimit = response?.totals?.total_limit ?? 0;
  const totalSpent = response?.totals?.total_spent ?? 0;
  const totalRemaining = response?.totals?.total_remaining ?? 0;
  const totalPct = response?.totals?.percentage ?? 0;
  const warningCount = response?.totals?.warning_count ?? 0;
  const exceededCount = response?.totals?.exceeded_count ?? 0;

  const overallColor =
    totalPct > 100 ? '#EF4444' : totalPct >= 80 ? ACCENT : '#22C55E';

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + 8 }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={onBack}
          style={[styles.iconBtn, { backgroundColor: c.card, borderColor: c.border }]}
        >
          <ChevronLeft size={21} color={c.fg} />
        </Pressable>

        <Text style={[styles.screenTitle, { color: c.fg }]}>Presupuestos</Text>

        <Pressable
          onPress={openCreateModal}
          style={[styles.iconBtn, { backgroundColor: ACCENT, borderColor: ACCENT }]}
        >
          <Plus size={20} color={ON_ACCENT} strokeWidth={2.5} />
        </Pressable>
      </View>

      {/* Selector de mes */}
      <View style={styles.monthBarWrap}>
        <View style={[styles.monthPill, { backgroundColor: c.card, borderColor: c.border }]}>
          <Pressable onPress={() => changeMonth(-1)} hitSlop={10}>
            <ChevronLeft size={18} color={ACCENT} />
          </Pressable>
          <Pressable
            onPress={() => {
              const d = new Date();
              setYear(d.getFullYear());
              setMonth(d.getMonth() + 1);
            }}
          >
            <Text style={[styles.monthText, { color: c.fg }]}>
              {MONTHS_SHORT[month - 1]} {year}
            </Text>
          </Pressable>
          <Pressable onPress={() => changeMonth(1)} hitSlop={10}>
            <ChevronRight size={18} color={ACCENT} />
          </Pressable>
        </View>

        <Pressable
          onPress={handleCopyPrevious}
          disabled={copying}
          style={[styles.copyBtn, { backgroundColor: c.card, borderColor: c.border }]}
        >
          {copying ? (
            <ActivityIndicator size="small" color={ACCENT} />
          ) : (
            <>
              <Copy size={14} color={ACCENT} />
              <Text style={[styles.copyBtnText, { color: c.fg }]}>Copiar mes ant.</Text>
            </>
          )}
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 96 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadBudgets();
            }}
            tintColor={ACCENT}
          />
        }
      >
        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={ACCENT} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* Resumen total del mes */}
            <Animated.View
              entering={FadeInDown.duration(320)}
              style={[styles.summaryCard, { backgroundColor: c.heroCard }]}
            >
              <View style={styles.summaryTopRow}>
                <Text style={styles.summaryLabel}>Consumido del límite mensual</Text>
                <Text style={[styles.summaryPct, { color: overallColor }]}>
                  {Math.round(totalPct)}%
                </Text>
              </View>

              <Text style={styles.summarySpent}>
                {formatMoney(totalSpent)}{' '}
                <Text style={styles.summaryLimit}>/ {formatMoney(totalLimit)}</Text>
              </Text>

              <ProgressBar
                percentage={totalPct}
                color={overallColor}
                trackColor="#26262A"
              />

              <View style={styles.summaryFooter}>
                <Text style={styles.summarySub}>
                  {totalRemaining < 0
                    ? `Excedido por ${formatMoney(Math.abs(totalRemaining))}`
                    : `Te quedan ${formatMoney(totalRemaining)}`}
                </Text>

                <View style={styles.alertPills}>
                  {warningCount > 0 && (
                    <Text style={[styles.miniCount, { color: ACCENT }]}>
                      {warningCount} alerta{warningCount > 1 ? 's' : ''}
                    </Text>
                  )}
                  {exceededCount > 0 && (
                    <Text style={[styles.miniCount, { color: '#EF4444' }]}>
                      {exceededCount} excedido{exceededCount > 1 ? 's' : ''}
                    </Text>
                  )}
                </View>
              </View>
            </Animated.View>

            {/* Lista de presupuestos */}
            {budgets.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <Text style={[styles.emptyText, { color: c.muted }]}>
                  No hay presupuestos definidos para {MONTHS_SHORT[month - 1]} {year}. Toca + para asignar tu primer límite o usa "Copiar mes ant.".
                </Text>
              </View>
            ) : (
              budgets.map((item, idx) => (
                <BudgetCard
                  key={item.id}
                  item={item}
                  index={idx}
                  onPress={openEditModal}
                />
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* Modal Crear / Editar Presupuesto */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onShow={() => setTimeout(() => limitInputRef.current?.focus(), 120)}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalContainer, { backgroundColor: c.bg }]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: c.fg }]}>
              {editingBudget ? 'Editar presupuesto' : 'Nuevo presupuesto'}
            </Text>
            <Pressable
              onPress={() => setModalVisible(false)}
              style={[styles.iconBtn, { backgroundColor: c.card, borderColor: c.border }]}
            >
              <X size={18} color={c.fg} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.modalBody}
          >
            <Text style={[styles.caption, { color: c.muted }]}>
              Periodo: {MONTHS_SHORT[month - 1]} {year}
            </Text>

            <Text style={[styles.caption, { color: c.muted }]}>Categoría de gasto</Text>
            {editingBudget ? (
              <View
                style={[
                  styles.lockedCategory,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <Text style={[styles.lockedCategoryText, { color: c.fg }]}>
                  {editingBudget.category_name}
                </Text>
              </View>
            ) : (
              <View style={styles.chipWrap}>
                {availableCategories.map((cat) => {
                  const active = cat.id === selectedCategoryId;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setSelectedCategoryId(cat.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? ACCENT : c.card,
                          borderColor: active ? ACCENT : c.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? ON_ACCENT : c.fg,
                          fontWeight: '600',
                          fontSize: 13,
                        }}
                      >
                        {cat.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Text style={[styles.caption, { color: c.muted }]}>Límite mensual</Text>
            <TextInput
              ref={limitInputRef}
              value={limitInput}
              onChangeText={(text) => setLimitInput(sanitizeDecimal(text))}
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

            <Pressable onPress={handleSave} disabled={saving} style={styles.saveBtn}>
              {saving ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.saveBtnText}>Guardar límite</Text>
              )}
            </Pressable>

            {editingBudget && (
              <Pressable
                onPress={() => confirmDelete(editingBudget)}
                style={{ paddingVertical: 12, alignItems: 'center' }}
              >
                <Text style={{ color: '#EF4444', fontWeight: '600', fontSize: 15 }}>
                  Eliminar presupuesto
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  monthBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
    gap: 10,
  },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
  },
  monthText: {
    fontSize: 14,
    fontWeight: '700',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  summaryCard: {
    borderRadius: 24,
    padding: 20,
    gap: 12,
    marginBottom: 4,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '500',
  },
  summaryPct: {
    fontSize: 14,
    fontWeight: '800',
  },
  summarySpent: {
    color: '#FAFAFA',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  summaryLimit: {
    color: '#71717A',
    fontSize: 16,
    fontWeight: '600',
  },
  summaryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summarySub: {
    color: '#D4D4D8',
    fontSize: 13,
    fontWeight: '500',
  },
  alertPills: {
    flexDirection: 'row',
    gap: 10,
  },
  miniCount: {
    fontSize: 12,
    fontWeight: '700',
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
    lineHeight: 20,
  },
  budgetCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  budgetName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  progressTrack: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricCol: {
    flex: 1,
    gap: 2,
  },
  metricLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 13.5,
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
  modalBody: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 14,
  },
  caption: {
    fontSize: 13,
    fontWeight: '600',
  },
  lockedCategory: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  lockedCategoryText: {
    fontSize: 16,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  saveBtn: {
    marginTop: 8,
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
});
