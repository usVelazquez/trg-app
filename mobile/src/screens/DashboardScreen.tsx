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
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Menu,
  MinusCircle,
  PlusCircle,
  Search,
  X,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Account,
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
  onOpenTransactions,
  onOpenCatalog,
  onOpenGoals,
  onOpenProfile,
}: {
  onOpenTransactions? : () => void;
  onOpenCatalog?: () => void;
  onOpenGoals?: () => void;
  onOpenProfile?: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const scrollRef = useRef<ScrollView>(null);
  const [txSectionY, setTxSectionY] = useState(0);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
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
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [summaryRes, txRes, accRes, catRes] = await Promise.all([
        apiRequest<SummaryResponse>(`/summary?year=${year}&month=${month}`),
        apiRequest<PaginatedResponse<Transaction>>('/transactions'),
        apiRequest<Account[] | { data: Account[] }>('/accounts').catch(() => []),
        apiRequest<Category[] | { data: Category[] }>('/categories').catch(() => []),
      ]);

      setSummary(summaryRes);
      setTransactions(Array.isArray(txRes) ? txRes : txRes.data ?? []);

      const loadedAccounts = unwrapList(accRes);
      const loadedCategories = unwrapList(catRes);
      setAccounts(loadedAccounts);
      setCategories(loadedCategories);

      if (loadedAccounts.length > 0) {
        setSelectedAccountId((prev) => prev ?? loadedAccounts[0].id);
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

  function handleRefresh() {
    setRefreshing(true);
    loadDashboard();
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

  function openQuickModal(expense: boolean) {
    setEditingTx(null);
    setIsExpense(expense);
    setAmount('');
    setConcept('');

    const matchingCats = categories.filter((cat) => Boolean(cat.is_expense) === expense);
    const pool = matchingCats.length > 0 ? matchingCats : categories;
    setSelectedCategoryId(pool[0]?.id ?? null);
    if (!selectedAccountId && accounts[0]) {
      setSelectedAccountId(accounts[0].id);
    }
    setModalVisible(true);
  }

  function openEditModal(tx: Transaction) {
    setEditingTx(tx);
    setIsExpense(Boolean(tx.is_expense));
    setAmount(String(tx.amount));
    setConcept(tx.concept);
    setSelectedAccountId(tx.account_id);
    setSelectedCategoryId(tx.category_id);
    setModalVisible(true);
  }

  async function handleSaveTransaction() {
    const numericAmount = parseFloat(amount.replace(',', '.'));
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
      'Eliminar movimiento',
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

  function openMenu() {
    Alert.alert(
      user?.name ?? 'Cuenta TRG',
      user?.email ?? '',
      [
        { text: 'Mis metas de ahorro', onPress: onOpenGoals },
        { text: 'Cuentas y categorías', onPress: onOpenCatalog },
        {
          text: 'Mes actual',
          onPress: () => {
            const current = new Date();
            setYear(current.getFullYear());
            setMonth(current.getMonth() + 1);
          },
        },
        { text: 'Actualizar datos', onPress: handleRefresh },
        { text: 'Cerrar sesión', style: 'destructive', onPress: logout },
        { text: 'Cancelar', style: 'cancel' },
      ]
    );
  }

  // Totales del mes (soporta "expenses" y "expense")
  const income = Number(summary?.totals?.income ?? 0);
  const expenses = Number(
    summary?.totals?.expenses ?? (summary?.totals as any)?.expense ?? 0
  );
  const balance = Number(summary?.totals?.balance ?? income - expenses);

  // Barras verticales del informe financiero calculadas desde by_category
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

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return transactions.slice(0,5);
    return transactions.filter(
      (tx) =>
        tx.concept.toLowerCase().includes(q) ||
        (tx.category?.name ?? '').toLowerCase().includes(q) ||
        (tx.account?.name ?? '').toLowerCase().includes(q)
    ).slice(0,5);
  }, [transactions, searchQuery]);

  const modalCategories = useMemo(() => {
    const filtered = categories.filter((cat) => Boolean(cat.is_expense) === isExpense);
    return filtered.length > 0 ? filtered : categories;
  }, [categories, isExpense]);

  const firstName = (user?.name ?? 'Usuario').split(' ')[0];
  const initials = (user?.name ?? 'TR')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 36 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
          />
        }
      >
        {/* ─── 1. Cabecera curva luminosa + Saldo disponible ─── */}
        <LinearGradient
          colors={c.heroGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroContainer, { paddingTop: insets.top + 10 }]}
        >
          <Animated.View entering={FadeInDown.duration(380)} style={styles.topBar}>
            {/**
            <Tap onPress={openMenu} to={0.9}>
              <View style={styles.circleBtn}>
                <Menu size={19} color="#FAFAFA" strokeWidth={2.2} />
              </View>
            </Tap>
            */}
            <Tap onPress={onOpenProfile} to={0.9}>
              <View style={styles.avatarRing}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            </Tap>

            <Tap
              onPress={() => {
                setSearchOpen((prev) => !prev);
                scrollRef.current?.scrollTo({ y: txSectionY, animated: true });
              }}
              to={0.92}
            >
              <View style={styles.searchPill}>
                <Search size={18} color="#FAFAFA" strokeWidth={2.2} />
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
          </Animated.View>

          <Animated.View
            entering={FadeInDown.delay(120).duration(450)}
            style={[styles.balanceCard, { backgroundColor: c.heroCard }]}
          >
            <Text style={styles.balanceLabel}>Saldo disponible</Text>
            <Text style={styles.balanceValue}>{formatMoney(balance)}</Text>
          </Animated.View>
        </LinearGradient>

        {/* ─── 2. Cuerpo principal ─── */}
        <View style={styles.body}>
          <Animated.View
            entering={FadeInDown.delay(170).duration(420)}
            style={styles.summaryRows}
          >
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: c.muted }]}>
                Ingresos recientes
              </Text>
              <Text style={[styles.summaryValue, { color: c.fg }]}>
                {formatMoney(income)}
              </Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: c.muted }]}>
                Gastos recientes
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
                onOpenTransactions ? onOpenTransactions() : scrollRef.current?.scrollTo({y: txSectionY, animated: true})
                //scrollRef.current?.scrollTo({ y: txSectionY, animated: true })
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
            style={[styles.reportSection, {backgroundColor: c.card, borderColor: c.border}]}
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
                <Text style={[styles.monthText, { color: c.fg }]}>
                  {MONTHS_SHORT[month - 1]} {year}
                </Text>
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

          {/* ─── 4. Movimientos recientes ─── */}
          <View
            onLayout={(e) => setTxSectionY(e.nativeEvent.layout.y + 280)}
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
                {filteredTransactions.map((tx, idx) => (
                  <Pressable
                    key={tx.id}
                    onPress={() => openEditModal(tx)}
                    onLongPress={() => confirmDelete(tx)}
                    style={[
                      styles.txRow,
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
                        {tx.category?.name ?? 'Sin categoría'} ·{' '}
                        {tx.account?.name ?? 'Cuenta'} ·{' '}
                        {formatDate(tx.occurred_at)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmount,
                        { color: tx.is_expense ? '#EF4444' : '#22C55E' },
                      ]}
                    >
                      {tx.is_expense ? '-' : '+'}
                      {formatMoney(tx.amount)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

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
                onPress={() => setIsExpense(true)}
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
                onPress={() => setIsExpense(false)}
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
              onChangeText={setAmount}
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

            <Text style={[styles.fieldCaption, { color: c.muted }]}>Cuenta</Text>
            <View style={styles.chipWrap}>
              {accounts.map((acc) => {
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
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#121214',
    alignItems: 'center',
    justifyContent: 'center',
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
  balanceLabel: {
    color: '#A1A1AA',
    fontSize: 13.5,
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
    fontSize: 10.8,
    fontWeight: '500',
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 1,
  },
  reportSection: {
    gap: 16,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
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
    borderBottomColor: '#e8e8e9',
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
