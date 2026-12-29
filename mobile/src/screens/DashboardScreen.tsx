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
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MinusCircle,
  PlusCircle,
  Search,
  X,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Account,
  BudgetsResponse,
  Category,
  CategorySummary,
  PaginatedResponse,
  SummaryResponse,
  Transaction,
} from '../types/trg';

// ─── Brand & Palette ────────────────────────────────────────────────────────

const ACCENT = '#F59E0B';
const ON_ACCENT = '#0A0A0A';
const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

const BAR_SWATCHES = [
  '#F5D0FE',
  '#DCFCE7',
  '#FEF08A',
  '#FDE68A',
  '#E0E7FF',
];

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
    chipBg: dark ? '#1E1E22' : '#F4F4F5',
    heroCard: '#121214',
    border: dark ? '#26262A' : '#E4E4E7',
    heroGradient: dark
      ? (['#F3E5B5', '#E7D4B5', '#D8C7C4'] as const)
      : (['#FEF3C7', '#FDE68A', '#F59E0B'] as const),
  };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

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

function formatDate(dateString: string): string {
  const normalized = dateString.includes('T')
    ? dateString
    : dateString.replace(' ', 'T');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return dateString;

  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toEditableDateTime(dateInput?: string | Date): string {
  const date =
    dateInput instanceof Date
      ? dateInput
      : dateInput
      ? new Date(dateInput.includes('T') ? dateInput : dateInput.replace(' ', 'T'))
      : new Date();

  if (Number.isNaN(date.getTime())) return '';

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseEditableDateTime(value: string): string | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    trimmed
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? 0);

  const parsed = new Date(year, month - 1, day, hour, minute, second);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    return null;
  }

  return parsed.toISOString();
}

function unwrapList<T>(payload: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return [];
}

// ─── Spring Pressable ───────────────────────────────────────────────────────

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

// ─── Vertical Bar Column ────────────────────────────────────────────────────

function ChartColumn({
  percentage,
  ratio,
  color,
  borderColor,
  textColor,
}: {
  percentage: number;
  ratio: number;
  color: string;
  borderColor: string;
  textColor: string;
}) {
  const height = useSharedValue(0);

  useEffect(() => {
    const target = percentage > 0 ? Math.max(12, Math.round(ratio * 84)) : 4;
    height.value = withTiming(target, {
      duration: 550,
      easing: Easing.out(Easing.cubic),
    });
  }, [percentage, ratio, height]);

  const barStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  return (
    <View style={styles.barCol}>
      <Text style={[styles.barPct, { color: textColor }]}>{percentage}%</Text>
      <View style={[styles.barTrack, { borderBottomColor: borderColor }]}>
        <Animated.View
          style={[
            styles.barFill,
            { backgroundColor: color },
            barStyle,
          ]}
        />
      </View>
    </View>
  );
}

// ─── Main Screen ────────────────────────────────────────────────────────────

export function DashboardScreen({
  refreshTrigger = 0,
  onOpenTransactions,
  onOpenBudgets,
  onOpenCatalog,
  onOpenProfile,
}: {
  refreshTrigger?: number;
  onOpenTransactions?: () => void;
  onOpenBudgets?: () => void;
  onOpenCatalog?: () => void;
  onOpenGoals?: () => void;
  onOpenProfile?: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const scrollRef = useRef<ScrollView>(null);
  const prevRefreshTriggerRef = useRef(refreshTrigger);

  const [bodyY, setBodyY] = useState(0);
  const [txOffsetY, setTxOffsetY] = useState(0);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [budgetTotals, setBudgetTotals] = useState<BudgetsResponse['totals'] | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Add / Edit Transaction Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isExpense, setIsExpense] = useState(true);
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [occurredAtInput, setOccurredAtInput] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Transfer Modal state
  const [transferVisible, setTransferVisible] = useState(false);
  const [fromAccountId, setFromAccountId] = useState<number | null>(null);
  const [toAccountId, setToAccountId] = useState<number | null>(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferConcept, setTransferConcept] = useState('');
  const [transferring, setTransferring] = useState(false);

  const activeAccounts = useMemo(
    () => accounts.filter((acc) => Boolean(acc.is_active)),
    [accounts]
  );

  // Cuentas seleccionables en el modal (incluye la cuenta actual si se edita un movimiento viejo de cuenta inactiva)
  const modalAccounts = useMemo(() => {
    if (!editingTx) return activeAccounts;
    if (activeAccounts.some((a) => a.id === editingTx.account_id)) {
      return activeAccounts;
    }
    const currentAcc = accounts.find((a) => a.id === editingTx.account_id);
    return currentAcc ? [currentAcc, ...activeAccounts] : activeAccounts;
  }, [activeAccounts, accounts, editingTx]);

  // Saldo disponible REAL acumulado en cuentas activas
  const availableBalance = useMemo(() => {
    return activeAccounts.reduce((sum, acc) => sum + Number(acc.balance ?? 0), 0);
  }, [activeAccounts]);

  const loadDashboard = useCallback(async () => {
    try {
      const [summaryRes, txRes, accRes, catRes, budgetRes] = await Promise.all([
        apiRequest<SummaryResponse>(`/summary?year=${year}&month=${month}`),
        apiRequest<PaginatedResponse<Transaction>>('/transactions?per_page=15'),
        apiRequest<Account[] | { data: Account[] }>('/accounts').catch(() => []),
        apiRequest<Category[] | { data: Category[] }>('/categories').catch(() => []),
        apiRequest<BudgetsResponse>(`/budgets?year=${year}&month=${month}`).catch(() => null),
      ]);

      setSummary(summaryRes);
      setBudgetTotals(budgetRes?.totals ?? null);
      setTransactions(Array.isArray(txRes) ? txRes : txRes.data ?? []);

      const loadedAccounts = unwrapList(accRes);
      const loadedCategories = unwrapList(catRes);
      setAccounts(loadedAccounts);
      setCategories(loadedCategories);

      const firstActive = loadedAccounts.find((a) => Boolean(a.is_active));
      if (firstActive) {
        setSelectedAccountId((prev) => prev ?? firstActive.id);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudo cargar el dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [year, month]);

  useEffect(() => {
    setLoading(true);
    loadDashboard();
  }, [loadDashboard]);

  // Recarga silenciosa al volver a la pestaña Inicio
  useEffect(() => {
    if (refreshTrigger !== prevRefreshTriggerRef.current) {
      prevRefreshTriggerRef.current = refreshTrigger;
      loadDashboard();
    }
  }, [refreshTrigger, loadDashboard]);

  function handleRefresh() {
    setRefreshing(true);
    loadDashboard();
  }

  function scrollToTransactions() {
    scrollRef.current?.scrollTo({
      y: Math.max(0, bodyY + txOffsetY - 16),
      animated: true,
    });
  }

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

  function applyQuickDate(offsetDays: number) {
    const target = new Date();
    target.setDate(target.getDate() + offsetDays);
    setOccurredAtInput(toEditableDateTime(target));
  }

  function openQuickModal(expense: boolean) {
    if (activeAccounts.length === 0) {
      Alert.alert(
        'Sin cuentas activas',
        'Activa o crea al menos una cuenta en Catálogos antes de registrar movimientos.',
        [
          { text: 'Ir a Catálogos', onPress: onOpenCatalog },
          { text: 'Cancelar', style: 'cancel' },
        ]
      );
      return;
    }

    setEditingTx(null);
    setIsExpense(expense);
    setAmount('');
    setConcept('');
    setOccurredAtInput(toEditableDateTime(new Date()));

    const matchingCats = categories.filter(
      (cat) => Boolean(cat.is_expense) === expense && cat.name !== 'Transferencia'
    );
    setSelectedCategoryId(matchingCats[0]?.id ?? null);
    if (!selectedAccountId || !activeAccounts.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId(activeAccounts[0].id);
    }
    setModalVisible(true);
  }

  function openEditModal(tx: Transaction) {
    if (Boolean(tx.is_transfer)) {
      Alert.alert(
        'Transferencia entre cuentas',
        `${tx.concept}\nMonto: ${formatMoney(tx.amount)}\n\nPara revertirla, puedes eliminarla y volver a registrar el traspaso.`,
        [
          { text: 'Cerrar', style: 'cancel' },
          {
            text: 'Eliminar transferencia',
            style: 'destructive',
            onPress: () => confirmDelete(tx),
          },
        ]
      );
      return;
    }

    setEditingTx(tx);
    setIsExpense(Boolean(tx.is_expense));
    setAmount(String(tx.amount));
    setConcept(tx.concept);
    setOccurredAtInput(toEditableDateTime(tx.occurred_at));
    setSelectedAccountId(tx.account_id);
    setSelectedCategoryId(tx.category_id);
    setModalVisible(true);
  }

  function openTransferModal() {
    if (activeAccounts.length < 2) {
      Alert.alert(
        'Se requieren 2 cuentas activas',
        'Necesitas al menos dos cuentas activas (por ejemplo, Débito y Efectivo) para transferir dinero entre ellas.',
        [
          { text: 'Ir a Catálogos', onPress: onOpenCatalog },
          { text: 'Cerrar', style: 'cancel' },
        ]
      );
      return;
    }

    setFromAccountId(activeAccounts[0].id);
    setToAccountId(activeAccounts[1].id);
    setTransferAmount('');
    setTransferConcept('');
    setTransferVisible(true);
  }

  async function handleSaveTransfer() {
    const numericAmount = parseFloat(transferAmount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      Alert.alert('Monto inválido', 'Ingresa una cantidad mayor a cero.');
      return;
    }
    if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
      Alert.alert('Cuentas inválidas', 'Elige una cuenta origen y una cuenta destino distintas.');
      return;
    }

    setTransferring(true);
    try {
      await apiRequest('/transfers', {
        method: 'POST',
        body: JSON.stringify({
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: numericAmount,
          concept: transferConcept.trim() || null,
        }),
      });
      setTransferVisible(false);
      loadDashboard();
    } catch (error: any) {
      Alert.alert('Error al transferir', error.message || 'No se pudo completar la transferencia');
    } finally {
      setTransferring(false);
    }
  }

  async function handleSaveTransaction() {
    const numericAmount = parseFloat(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      Alert.alert('Monto inválido', 'Ingresa una cantidad mayor a cero.');
      return;
    }
    if (!concept.trim()) {
      Alert.alert('Concepto requerido', 'Escribe en qué consistió el movimiento.');
      return;
    }
    if (!selectedAccountId || !selectedCategoryId) {
      Alert.alert('Faltan datos', 'Selecciona una cuenta y una categoría.');
      return;
    }

    const isoOccurredAt = parseEditableDateTime(occurredAtInput);
    if (!isoOccurredAt) {
      Alert.alert(
        'Fecha u hora inválida',
        'Usa el formato AAAA-MM-DD HH:mm (ejemplo: 2026-12-28 15:30).'
      );
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingTx ? `/transactions/${editingTx.id}` : '/transactions';
      const method = editingTx ? 'PATCH' : 'POST';

      await apiRequest(endpoint, {
        method,
        body: JSON.stringify({
          account_id: selectedAccountId,
          category_id: selectedCategoryId,
          is_expense: isExpense,
          amount: numericAmount,
          concept: concept.trim(),
          occurred_at: isoOccurredAt,
        }),
      });
      setModalVisible(false);
      setEditingTx(null);
      loadDashboard();
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'No se pudo registrar el movimiento');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(tx: Transaction) {
    Alert.alert(
      Boolean(tx.is_transfer) ? 'Eliminar transferencia' : 'Eliminar movimiento',
      `¿Borrar "${tx.concept}" por ${formatMoney(tx.amount)}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/transactions/${tx.id}`, { method: 'DELETE' });
              loadDashboard();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'No se pudo eliminar');
            }
          },
        },
      ]
    );
  }

  // Flujo mensual (solo ingresos y gastos reales del mes seleccionado)
  const income = Number(summary?.totals?.income ?? 0);
  const expenses = Number(
    summary?.totals?.expenses ??
      (summary?.totals as { expense?: number } | undefined)?.expense ??
      0
  );

  // Mensaje de alertas de presupuestos del mes
  const alertHeadline = useMemo(() => {
    if (!budgetTotals) return '';
    const { exceeded_count: exceeded, warning_count: warning } = budgetTotals;
    if (exceeded > 0 && warning > 0) {
      return `${exceeded} excedida${exceeded > 1 ? 's' : ''} y ${warning} en alerta`;
    }
    if (exceeded > 0) {
      return `${exceeded} categoría${exceeded > 1 ? 's' : ''} excedi${
        exceeded > 1 ? 'eron' : 'ó'
      } su límite`;
    }
    return `${warning} categoría${warning > 1 ? 's' : ''} cerca del límite`;
  }, [budgetTotals]);

  // Barras verticales del informe financiero
  const chartItems = useMemo(() => {
    const rawExpenses = (summary?.by_category ?? []).filter(
      (item) => Boolean(item.is_expense) && Number(item.total) > 0
    );
    if (rawExpenses.length === 0) return [];

    const totalExpensesSum = rawExpenses.reduce(
      (acc, item) => acc + Number(item.total),
      0
    );

    let grouped: CategorySummary[] = [];
    if (rawExpenses.length <= 5) {
      grouped = rawExpenses.map((item) => ({
        ...item,
        total: Number(item.total),
      }));
    } else {
      const topFour = rawExpenses.slice(0, 4).map((item) => ({
        ...item,
        total: Number(item.total),
      }));
      const rest = rawExpenses.slice(4);
      const othersTotal = rest.reduce((acc, item) => acc + Number(item.total), 0);
      const othersCount = rest.reduce(
        (acc, item) => acc + Number(item.transactions_count),
        0
      );
      grouped = [
        ...topFour,
        {
          category_id: -1,
          category_name: 'Otros',
          is_expense: true,
          transactions_count: othersCount,
          total: othersTotal,
        },
      ];
    }

    const maxTotal = Math.max(...grouped.map((g) => g.total), 1);

    return grouped.map((item, idx) => ({
      ...item,
      percentage:
        totalExpensesSum > 0
          ? Math.round((item.total / totalExpensesSum) * 100)
          : 0,
      ratio: item.total / maxTotal,
      color: BAR_SWATCHES[idx % BAR_SWATCHES.length],
    }));
  }, [summary]);

  // Últimos 5 movimientos recientes
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? transactions.filter(
          (tx) =>
            tx.concept.toLowerCase().includes(q) ||
            (tx.category?.name ?? '').toLowerCase().includes(q) ||
            (tx.account?.name ?? '').toLowerCase().includes(q)
        )
      : transactions;

    return list.slice(0, 5);
  }, [transactions, searchQuery]);

  // Categorías estrictamente filtradas por Gasto o Ingreso
  const modalCategories = useMemo(() => {
    return categories.filter(
      (cat) => Boolean(cat.is_expense) === isExpense && cat.name !== 'Transferencia'
    );
  }, [categories, isExpense]);

  const firstName = (user?.name ?? 'Usuario').split(' ')[0];
  const initials = (user?.name ?? 'TR')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
          />
        }
      >
        {/* ─── 1. Cabecera curva luminosa + Saldo disponible real ─── */}
        <LinearGradient
          colors={c.heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroContainer, { paddingTop: insets.top + 10 }]}
        >
          <Animated.View entering={FadeInDown.duration(380)} style={styles.topBar}>
            <Tap onPress={openTransferModal} to={0.9}>
              <View style={styles.transferTopBtn}>
                <ArrowLeftRight size={17} color={ACCENT} strokeWidth={2.2} />
                <Text style={styles.transferTopText}>Transferir</Text>
              </View>
            </Tap>

            <Tap onPress={onOpenProfile} to={0.9}>
              <View style={styles.avatarRing}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            </Tap>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.delay(60).duration(420)}
            style={styles.greetingRow}
          >
            <View>
              <Text style={styles.greetingLight}>Bienvenido</Text>
              <Text style={styles.greetingBold}>{firstName}!</Text>
            </View>

            <Tap
              onPress={() => {
                setSearchOpen((prev) => !prev);
                scrollToTransactions();
              }}
              to={0.92}
            >
              <View style={styles.searchPill}>
                <Search size={18} color="#FAFAFA" strokeWidth={2.2} />
              </View>
            </Tap>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.delay(120).duration(450)}
            style={[styles.balanceCard, { backgroundColor: c.heroCard }]}
          >
            <View style={styles.balanceHeaderRow}>
              <Text style={styles.balanceLabel}>Saldo disponible</Text>
              <Text style={styles.balanceAccountsCount}>
                {activeAccounts.length}{' '}
                {activeAccounts.length === 1 ? 'cuenta activa' : 'cuentas activas'}
              </Text>
            </View>
            <Text style={styles.balanceValue}>{formatMoney(availableBalance)}</Text>
          </Animated.View>
        </LinearGradient>

        {/* ─── 2. Cuerpo principal ─── */}
        <View
          onLayout={(e) => setBodyY(e.nativeEvent.layout.y)}
          style={styles.body}
        >
          <Animated.View
            entering={FadeInDown.delay(170).duration(420)}
            style={styles.summaryRows}
          >
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: c.muted }]}>
                Ingresos ({MONTHS_SHORT[month - 1]})
              </Text>
              <Text style={[styles.summaryValue, { color: c.fg }]}>
                {formatMoney(income)}
              </Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: c.muted }]}>
                Gastos ({MONTHS_SHORT[month - 1]})
              </Text>
              <Text style={[styles.summaryValue, { color: c.fg }]}>
                {formatMoney(expenses)}
              </Text>
            </View>
          </Animated.View>

          {/* 3 Tarjetas de acción rápida */}
          <Animated.View
            entering={FadeInDown.delay(220).duration(420)}
            style={styles.actionsRow}
          >
            <Tap style={styles.actionFlex} onPress={() => openQuickModal(true)}>
              <View
                style={[
                  styles.actionCard,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <View style={styles.actionIconTop}>
                  <MinusCircle size={20} color={c.fg} strokeWidth={1.9} />
                </View>
                <View>
                  <Text style={[styles.actionSub, { color: c.muted }]}>
                    Agregar
                  </Text>
                  <Text style={[styles.actionTitle, { color: c.fg }]}>
                    Gasto
                  </Text>
                </View>
              </View>
            </Tap>

            <Tap style={styles.actionFlex} onPress={() => openQuickModal(false)}>
              <View
                style={[
                  styles.actionCard,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <View style={styles.actionIconTop}>
                  <PlusCircle size={20} color={c.fg} strokeWidth={1.9} />
                </View>
                <View>
                  <Text style={[styles.actionSub, { color: c.muted }]}>
                    Agregar
                  </Text>
                  <Text style={[styles.actionTitle, { color: c.fg }]}>
                    Ingreso
                  </Text>
                </View>
              </View>
            </Tap>

            <Tap
              style={styles.actionFlex}
              onPress={() =>
                onOpenTransactions ? onOpenTransactions() : scrollToTransactions()
              }
            >
              <View
                style={[
                  styles.actionCard,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <View style={styles.actionIconTop}>
                  <CheckCircle2 size={20} color={c.fg} strokeWidth={1.9} />
                </View>
                <View>
                  <Text style={[styles.actionSub, { color: c.muted }]}>
                    Ver
                  </Text>
                  <Text style={[styles.actionTitle, { color: c.fg }]}>
                    Transacción
                  </Text>
                </View>
              </View>
            </Tap>
          </Animated.View>

          {/* ─── 3. Informe financiero ─── */}
          <Animated.View
            entering={FadeInDown.delay(270).duration(420)}
            style={styles.reportSection}
          >
            <View style={styles.reportHeader}>
              <Text style={[styles.sectionTitle, { color: c.fg }]}>
                Informe financiero
              </Text>

              <View
                style={[
                  styles.monthPill,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <Pressable onPress={() => changeMonth(-1)} hitSlop={8}>
                  <ChevronLeft size={15} color={ACCENT} />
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
                <Pressable onPress={() => changeMonth(1)} hitSlop={8}>
                  <ChevronRight size={15} color={ACCENT} />
                </Pressable>
              </View>
            </View>

            {loading && !refreshing ? (
              <ActivityIndicator
                size="small"
                color={ACCENT}
                style={{ marginVertical: 32 }}
              />
            ) : chartItems.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <Text style={[styles.emptyText, { color: c.muted }]}>
                  Sin gastos en {MONTHS_SHORT[month - 1]} {year} para graficar.
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.barsContainer}>
                  {chartItems.map((item) => (
                    <ChartColumn
                      key={item.category_id}
                      percentage={item.percentage}
                      ratio={item.ratio}
                      color={item.color}
                      borderColor={c.border}
                      textColor={c.muted}
                    />
                  ))}
                </View>

                <View style={styles.legendGrid}>
                  {chartItems.map((item) => (
                    <View key={item.category_id} style={styles.legendItem}>
                      <View
                        style={[
                          styles.legendDot,
                          { backgroundColor: item.color },
                        ]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.legendLabel, { color: c.muted }]}
                      >
                        {item.category_name}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </Animated.View>

          {/* ─── Banner de alerta de presupuestos ─── */}
          {budgetTotals &&
            (budgetTotals.warning_count > 0 || budgetTotals.exceeded_count > 0) && (
              <Tap onPress={onOpenBudgets} to={0.98}>
                <View
                  style={[
                    styles.budgetAlertCard,
                    {
                      backgroundColor:
                        budgetTotals.exceeded_count > 0
                          ? 'rgba(239, 68, 68, 0.12)'
                          : 'rgba(245, 158, 11, 0.12)',
                      borderColor:
                        budgetTotals.exceeded_count > 0 ? '#EF4444' : ACCENT,
                    },
                  ]}
                >
                  <AlertTriangle
                    size={19}
                    color={budgetTotals.exceeded_count > 0 ? '#EF4444' : ACCENT}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.budgetAlertTitle, { color: c.fg }]}>
                      {alertHeadline}
                    </Text>
                    <Text style={[styles.budgetAlertSub, { color: c.muted }]}>
                      Toca para revisar tus presupuestos de {MONTHS_SHORT[month - 1]}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={c.muted} />
                </View>
              </Tap>
            )}

          {/* ─── 4. Movimientos recientes (Últimos 5) ─── */}
          <View
            onLayout={(e) => setTxOffsetY(e.nativeEvent.layout.y)}
            style={styles.txSection}
          >
            <View style={styles.reportHeader}>
              <Text style={[styles.sectionTitle, { color: c.fg }]}>
                Movimientos recientes
              </Text>
              {searchOpen && (
                <Pressable
                  onPress={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                >
                  <Text style={{ color: ACCENT, fontSize: 13, fontWeight: '600' }}>
                    Cerrar filtro
                  </Text>
                </Pressable>
              )}
            </View>

            {searchOpen && (
              <View
                style={[
                  styles.searchInputBox,
                  { backgroundColor: c.card, borderColor: ACCENT },
                ]}
              >
                <Search size={16} color={c.muted} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Buscar por concepto, categoría o cuenta..."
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

            {filteredTransactions.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <Text style={[styles.emptyText, { color: c.muted }]}>
                  {searchQuery
                    ? 'No hay movimientos que coincidan con tu búsqueda.'
                    : 'Aún no hay movimientos. Usa "Agregar Gasto" o tu Atajo de iOS.'}
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.txListCard,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                {filteredTransactions.map((tx, idx) => {
                  const isTransfer = Boolean(tx.is_transfer);
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => openEditModal(tx)}
                      onLongPress={() => confirmDelete(tx)}
                      style={[
                        styles.txRow,
                        { borderBottomColor: c.border },
                        idx === filteredTransactions.length - 1 && {
                          borderBottomWidth: 0,
                          paddingBottom: 0,
                        },
                      ]}
                    >
                      <View style={styles.txLeft}>
                        <Text style={[styles.txConcept, { color: c.fg }]}>
                          {tx.concept}
                        </Text>
                        <Text style={[styles.txMeta, { color: c.muted }]}>
                          {isTransfer
                            ? 'Transferencia'
                            : tx.category?.name ?? 'Sin categoría'}{' '}
                          · {tx.account?.name ?? 'Cuenta'} ·{' '}
                          {formatDate(tx.occurred_at)}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.txAmount,
                          {
                            color: isTransfer
                              ? ACCENT
                              : tx.is_expense
                              ? '#EF4444'
                              : '#22C55E',
                          },
                        ]}
                      >
                        {isTransfer ? '⇄ ' : tx.is_expense ? '-' : '+'}
                        {formatMoney(tx.amount)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* ─── Modal: Transferencia entre cuentas ─── */}
      <Modal
        visible={transferVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setTransferVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalContainer, { backgroundColor: c.bg }]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: c.fg }]}>
              Transferir entre cuentas
            </Text>
            <Pressable
              onPress={() => setTransferVisible(false)}
              style={[
                styles.modalClose,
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
            <Text style={[styles.fieldCaption, { color: c.muted }]}>
              Cuenta origen (de donde sale el dinero)
            </Text>
            <View style={styles.chipWrap}>
              {activeAccounts.map((acc) => {
                const active = acc.id === fromAccountId;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => {
                      setFromAccountId(acc.id);
                      if (acc.id === toAccountId) {
                        const other = activeAccounts.find((a) => a.id !== acc.id);
                        setToAccountId(other?.id ?? null);
                      }
                    }}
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
                      {acc.name} ({formatMoney(acc.balance ?? 0)})
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.transferArrowWrap}>
              <View
                style={[
                  styles.transferArrowBadge,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                <ArrowDown size={16} color={ACCENT} />
              </View>
            </View>

            <Text style={[styles.fieldCaption, { color: c.muted }]}>
              Cuenta destino (a donde entra el dinero)
            </Text>
            <View style={styles.chipWrap}>
              {activeAccounts.map((acc) => {
                const active = acc.id === toAccountId;
                const disabled = acc.id === fromAccountId;
                return (
                  <Pressable
                    key={acc.id}
                    disabled={disabled}
                    onPress={() => setToAccountId(acc.id)}
                    style={[
                      styles.chip,
                      {
                        opacity: disabled ? 0.35 : 1,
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
                      {acc.name} ({formatMoney(acc.balance ?? 0)})
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldCaption, { color: c.muted }]}>
              Monto a transferir
            </Text>
            <TextInput
              value={transferAmount}
              onChangeText={(text) => setTransferAmount(sanitizeDecimal(text))}
              placeholder="0.00"
              placeholderTextColor={c.faint}
              keyboardType="decimal-pad"
              selectionColor={ACCENT}
              style={[
                styles.modalInput,
                {
                  backgroundColor: c.card,
                  borderColor: c.border,
                  color: c.fg,
                  fontSize: 24,
                  fontWeight: '700',
                },
              ]}
            />

            <Text style={[styles.fieldCaption, { color: c.muted }]}>
              Nota (opcional)
            </Text>
            <TextInput
              value={transferConcept}
              onChangeText={setTransferConcept}
              placeholder="Ej. Retiro en cajero, Pago de TDC..."
              placeholderTextColor={c.faint}
              selectionColor={ACCENT}
              style={[
                styles.modalInput,
                { backgroundColor: c.card, borderColor: c.border, color: c.fg },
              ]}
            />

            <Pressable
              onPress={handleSaveTransfer}
              disabled={transferring}
              style={styles.saveBtn}
            >
              {transferring ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.saveBtnText}>Confirmar transferencia</Text>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── Modal rápido para Agregar / Editar Movimiento ─── */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalContainer, { backgroundColor: c.bg }]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: c.fg }]}>
              {editingTx
                ? 'Editar movimiento'
                : isExpense
                ? 'Nuevo gasto'
                : 'Nuevo ingreso'}
            </Text>
            <Pressable
              onPress={() => setModalVisible(false)}
              style={[
                styles.modalClose,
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
            <View
              style={[
                styles.segmentSwitch,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <Pressable
                onPress={() => {
                  setIsExpense(true);
                  const firstCat = categories.find(
                    (cat) => Boolean(cat.is_expense) && cat.name !== 'Transferencia'
                  );
                  setSelectedCategoryId(firstCat?.id ?? null);
                }}
                style={[
                  styles.segmentOption,
                  isExpense && { backgroundColor: ACCENT },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: isExpense ? ON_ACCENT : c.muted },
                  ]}
                >
                  Gasto
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setIsExpense(false);
                  const firstCat = categories.find(
                    (cat) => !Boolean(cat.is_expense) && cat.name !== 'Transferencia'
                  );
                  setSelectedCategoryId(firstCat?.id ?? null);
                }}
                style={[
                  styles.segmentOption,
                  !isExpense && { backgroundColor: ACCENT },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: !isExpense ? ON_ACCENT : c.muted },
                  ]}
                >
                  Ingreso
                </Text>
              </Pressable>
            </View>

            <Text style={[styles.fieldCaption, { color: c.muted }]}>Monto</Text>
            <TextInput
              value={amount}
              onChangeText={(text) => setAmount(sanitizeDecimal(text))}
              placeholder="0.00"
              placeholderTextColor={c.faint}
              keyboardType="decimal-pad"
              selectionColor={ACCENT}
              style={[
                styles.modalInput,
                {
                  backgroundColor: c.card,
                  borderColor: c.border,
                  color: c.fg,
                  fontSize: 24,
                  fontWeight: '700',
                },
              ]}
            />

            <Text style={[styles.fieldCaption, { color: c.muted }]}>
              Concepto
            </Text>
            <TextInput
              value={concept}
              onChangeText={setConcept}
              placeholder="Ej. Café, Supermercado, Nómina..."
              placeholderTextColor={c.faint}
              selectionColor={ACCENT}
              style={[
                styles.modalInput,
                {
                  backgroundColor: c.card,
                  borderColor: c.border,
                  color: c.fg,
                },
              ]}
            />

            <View style={styles.dateHeaderRow}>
              <Text style={[styles.fieldCaption, { color: c.muted }]}>
                Fecha y hora (AAAA-MM-DD HH:mm)
              </Text>
              <View style={styles.quickDateGroup}>
                <Pressable
                  onPress={() => applyQuickDate(-1)}
                  style={[styles.miniPill, { backgroundColor: c.chipBg }]}
                >
                  <Text style={[styles.miniPillText, { color: c.fg }]}>Ayer</Text>
                </Pressable>
                <Pressable
                  onPress={() => applyQuickDate(0)}
                  style={[styles.miniPill, { backgroundColor: c.chipBg }]}
                >
                  <Text style={[styles.miniPillText, { color: ACCENT }]}>Ahora</Text>
                </Pressable>
              </View>
            </View>

            <View
              style={[
                styles.dateInputRow,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <Clock size={17} color={ACCENT} />
              <TextInput
                value={occurredAtInput}
                onChangeText={setOccurredAtInput}
                placeholder="2026-12-28 15:30"
                placeholderTextColor={c.faint}
                selectionColor={ACCENT}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.dateTextInput, { color: c.fg }]}
              />
            </View>

            <Text style={[styles.fieldCaption, { color: c.muted }]}>Cuenta</Text>
            <View style={styles.chipWrap}>
              {modalAccounts.map((acc) => {
                const active = acc.id === selectedAccountId;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setSelectedAccountId(acc.id)}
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
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldCaption, { color: c.muted }]}>
              Categoría
            </Text>
            {modalCategories.length === 0 ? (
              <Text style={{ color: c.muted, fontSize: 13 }}>
                No tienes categorías de {isExpense ? 'gasto' : 'ingreso'}. Créala en Catálogos.
              </Text>
            ) : (
              <View style={styles.chipWrap}>
                {modalCategories.map((cat) => {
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

            <Pressable
              onPress={handleSaveTransaction}
              disabled={saving}
              style={styles.saveBtn}
            >
              {saving ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.saveBtnText}>Guardar movimiento</Text>
              )}
            </Pressable>

            {editingTx && (
              <Pressable
                onPress={() => {
                  setModalVisible(false);
                  confirmDelete(editingTx);
                }}
                style={{ paddingVertical: 12, alignItems: 'center' }}
              >
                <Text style={{ color: '#EF4444', fontWeight: '600', fontSize: 15 }}>
                  Eliminar movimiento
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heroContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  transferTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 42,
    paddingHorizontal: 15,
    borderRadius: 21,
    backgroundColor: '#121214',
  },
  transferTopText: {
    color: '#FAFAFA',
    fontSize: 13.5,
    fontWeight: '700',
  },
  avatarRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#121214',
    borderWidth: 1.5,
    borderColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FAFAFA',
    fontSize: 14,
    fontWeight: '700',
  },
  greetingRow: {
    marginTop: 22,
    marginBottom: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greetingLight: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '400',
    color: '#0A0A0A',
    letterSpacing: -0.6,
  },
  greetingBold: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: '#0A0A0A',
    letterSpacing: -0.8,
  },
  searchPill: {
    width: 60,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#121214',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceCard: {
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 20,
    minHeight: 118,
    justifyContent: 'space-between',
  },
  balanceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: {
    color: '#A1A1AA',
    fontSize: 13.5,
    fontWeight: '500',
  },
  balanceAccountsCount: {
    color: '#71717A',
    fontSize: 12,
    fontWeight: '500',
  },
  balanceValue: {
    color: '#FAFAFA',
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    textAlign: 'right',
    marginTop: 18,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 24,
  },
  summaryRows: {
    gap: 12,
    paddingHorizontal: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionFlex: {
    flex: 1,
  },
  actionCard: {
    height: 108,
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
  },
  actionIconTop: {
    alignItems: 'flex-end',
  },
  actionSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 1,
  },
  reportSection: {
    gap: 16,
  },
  reportHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  monthText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    paddingTop: 8,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  barPct: {
    fontSize: 12,
    fontWeight: '600',
  },
  barTrack: {
    width: '100%',
    height: 88,
    justifyContent: 'flex-end',
    borderBottomWidth: 1.5,
  },
  barFill: {
    width: '100%',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  legendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: '28%',
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 2.5,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '500',
    maxWidth: 96,
  },
  budgetAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  budgetAlertTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  budgetAlertSub: {
    fontSize: 12,
    marginTop: 2,
  },
  txSection: {
    gap: 14,
    marginTop: 4,
  },
  searchInputBox: {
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
  emptyBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  txListCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  txLeft: {
    flex: 1,
    paddingRight: 12,
  },
  txConcept: {
    fontSize: 15,
    fontWeight: '600',
  },
  txMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  txAmount: {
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
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 12,
  },
  segmentSwitch: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
  },
  segmentOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
  },
  fieldCaption: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  modalInput: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  dateHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  quickDateGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  dateTextInput: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '500',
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
  transferArrowWrap: {
    alignItems: 'center',
    marginVertical: 2,
  },
  transferArrowBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    marginTop: 14,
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
