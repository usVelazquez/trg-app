import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronLeft,
  Clock,
  Plus,
  Search,
  X,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import {
  Account,
  Category,
  PaginatedResponse,
  Transaction,
} from '../types/trg';

const ACCENT = '#F59E0B';
const ON_ACCENT = '#0A0A0A';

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

function formatDisplayDate(dateString: string): string {
  const normalized = dateString.includes('T')
    ? dateString
    : dateString.replace(' ', 'T');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return dateString;

  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Convierte ISO UTC a formato local editable: "YYYY-MM-DD HH:mm" */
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

/** Valida "YYYY-MM-DD HH:mm" y devuelve ISO string para Laravel */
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

export function TransactionsScreen({ onBack }: { onBack: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Create / Edit state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isExpense, setIsExpense] = useState(true);
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [occurredAtInput, setOccurredAtInput] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCatalogs = useCallback(async () => {
    try {
      const [accRes, catRes] = await Promise.all([
        apiRequest<Account[] | { data: Account[] }>('/accounts').catch(() => []),
        apiRequest<Category[] | { data: Category[] }>('/categories').catch(() => []),
      ]);
      const loadedAcc = unwrapList(accRes);
      const loadedCat = unwrapList(catRes);
      setAccounts(loadedAcc);
      setCategories(loadedCat);
      if (loadedAcc.length > 0) {
        setSelectedAccountId((prev) => prev ?? loadedAcc[0].id);
      }
    } catch {
      // Silencioso; se reintenta al abrir modal
    }
  }, []);

  const fetchTransactions = useCallback(
    async (targetPage: number, append: boolean) => {
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          per_page: '15',
        });
        if (filterType !== 'all') params.append('type', filterType);
        if (searchQuery.trim()) params.append('search', searchQuery.trim());

        const res = await apiRequest<PaginatedResponse<Transaction>>(
          `/transactions?${params.toString()}`
        );

        const incoming = Array.isArray(res) ? res : res.data ?? [];
        setTransactions((prev) => (append ? [...prev, ...incoming] : incoming));
        setPage(res.current_page ?? targetPage);
        setLastPage(res.last_page ?? 1);
        setTotalCount(res.total ?? incoming.length);
      } catch (error: any) {
        Alert.alert('Error', error.message || 'No se pudieron cargar los movimientos');
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [filterType, searchQuery]
  );

  useEffect(() => {
    loadCatalogs();
  }, [loadCatalogs]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      fetchTransactions(1, false);
    }, 220);
    return () => clearTimeout(timer);
  }, [fetchTransactions]);

  function handleLoadMore() {
    if (loadingMore || page >= lastPage) return;
    setLoadingMore(true);
    fetchTransactions(page + 1, true);
  }

  function openCreateModal() {
    setEditingTx(null);
    setIsExpense(true);
    setAmount('');
    setConcept('');
    setOccurredAtInput(toEditableDateTime(new Date()));

    const matchingCats = categories.filter((cat) => Boolean(cat.is_expense));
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
    setOccurredAtInput(toEditableDateTime(tx.occurred_at));
    setSelectedAccountId(tx.account_id);
    setSelectedCategoryId(tx.category_id);
    setModalVisible(true);
  }

  function applyQuickDate(offsetDays: number) {
    const target = new Date();
    target.setDate(target.getDate() + offsetDays);
    setOccurredAtInput(toEditableDateTime(target));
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

    const isoOccurredAt = parseEditableDateTime(occurredAtInput);
    if (!isoOccurredAt) {
      Alert.alert(
        'Fecha u hora inválida',
        'Usa el formato AAAA-MM-DD HH:mm (ejemplo: 2026-12-15 18:30).'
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
      fetchTransactions(1, false);
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'No se pudo guardar el movimiento');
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
              fetchTransactions(1, false);
            } catch (error: any) {
              Alert.alert('Error', error.message || 'No se pudo eliminar');
            }
          },
        },
      ]
    );
  }

  const modalCategories = useMemo(() => {
    const filtered = categories.filter((cat) => Boolean(cat.is_expense) === isExpense);
    return filtered.length > 0 ? filtered : categories;
  }, [categories, isExpense]);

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

        <View style={styles.titleCenter}>
          <Text style={[styles.screenTitle, { color: c.fg }]}>Movimientos</Text>
          <Text style={[styles.screenSub, { color: c.muted }]}>
            {totalCount} {totalCount === 1 ? 'registro' : 'registros'}
          </Text>
        </View>

        <Pressable
          onPress={openCreateModal}
          style={[styles.iconBtn, { backgroundColor: ACCENT, borderColor: ACCENT }]}
        >
          <Plus size={20} color={ON_ACCENT} strokeWidth={2.5} />
        </Pressable>
      </View>

      {/* Buscador y Filtros */}
      <View style={styles.controlsWrapper}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: c.card, borderColor: c.border },
          ]}
        >
          <Search size={16} color={c.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar concepto, categoría o cuenta..."
            placeholderTextColor={c.faint}
            selectionColor={ACCENT}
            style={[styles.searchInput, { color: c.fg }]}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <X size={16} color={c.muted} />
            </Pressable>
          )}
        </View>

        <View style={[styles.segmentSwitch, { backgroundColor: c.card, borderColor: c.border }]}>
          {[
            { key: 'all', label: 'Todos' },
            { key: 'expense', label: 'Gastos' },
            { key: 'income', label: 'Ingresos' },
          ].map((item) => {
            const active = filterType === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilterType(item.key as 'all' | 'expense' | 'income')}
                style={[styles.segmentOption, active && { backgroundColor: ACCENT }]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? ON_ACCENT : c.muted },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 96 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchTransactions(1, false);
            }}
            tintColor={ACCENT}
          />
        }
      >
        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={ACCENT} style={{ marginTop: 40 }} />
        ) : transactions.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <Text style={[styles.emptyText, { color: c.muted }]}>
              {searchQuery || filterType !== 'all'
                ? 'No hay movimientos con los filtros seleccionados.'
                : 'Aún no hay movimientos registrados.'}
            </Text>
          </View>
        ) : (
          <>
            {transactions.map((tx, idx) => (
              <Animated.View
                key={tx.id}
                entering={FadeInDown.delay(Math.min(idx, 10) * 35).duration(300)}
              >
                <Pressable
                  onPress={() => openEditModal(tx)}
                  onLongPress={() => confirmDelete(tx)}
                  style={[
                    styles.txCard,
                    { backgroundColor: c.card, borderColor: c.border },
                  ]}
                >
                  <View style={styles.txLeft}>
                    <Text style={[styles.txConcept, { color: c.fg }]}>
                      {tx.concept}
                    </Text>
                    <Text style={[styles.txMeta, { color: c.muted }]}>
                      {tx.category?.name ?? 'Sin categoría'} ·{' '}
                      {tx.account?.name ?? 'Cuenta'}
                    </Text>
                    <Text style={[styles.txDate, { color: c.faint }]}>
                      {formatDisplayDate(tx.occurred_at)}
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
              </Animated.View>
            ))}

            {page < lastPage && (
              <Pressable
                onPress={handleLoadMore}
                disabled={loadingMore}
                style={[
                  styles.loadMoreBtn,
                  { backgroundColor: c.card, borderColor: c.border },
                ]}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={ACCENT} />
                ) : (
                  <Text style={[styles.loadMoreText, { color: c.fg }]}>
                    Cargar más movimientos
                  </Text>
                )}
              </Pressable>
            )}
          </>
        )}
      </ScrollView>

      {/* ─── Modal Crear / Editar Movimiento con DateTime ─── */}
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
              {editingTx ? 'Editar movimiento' : 'Nuevo movimiento'}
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
            {/* Selector Gasto / Ingreso */}
            <View
              style={[
                styles.segmentSwitch,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <Pressable
                onPress={() => setIsExpense(true)}
                style={[styles.segmentOption, isExpense && { backgroundColor: ACCENT }]}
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
                style={[styles.segmentOption, !isExpense && { backgroundColor: ACCENT }]}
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

            <Text style={[styles.caption, { color: c.muted }]}>Monto</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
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

            <Text style={[styles.caption, { color: c.muted }]}>Concepto</Text>
            <TextInput
              value={concept}
              onChangeText={setConcept}
              placeholder="Ej. Café, Supermercado, Nómina..."
              placeholderTextColor={c.faint}
              selectionColor={ACCENT}
              style={[
                styles.input,
                { backgroundColor: c.card, borderColor: c.border, color: c.fg },
              ]}
            />

            {/* Campo Fecha y Hora (DateTime) */}
            <View style={styles.dateHeaderRow}>
              <Text style={[styles.caption, { color: c.muted }]}>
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
                placeholder="2026-12-15 18:30"
                placeholderTextColor={c.faint}
                selectionColor={ACCENT}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.dateTextInput, { color: c.fg }]}
              />
            </View>

            <Text style={[styles.caption, { color: c.muted }]}>Cuenta</Text>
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

            <Text style={[styles.caption, { color: c.muted }]}>Categoría</Text>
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
  titleCenter: {
    alignItems: 'center',
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  screenSub: {
    fontSize: 12,
    marginTop: 1,
  },
  controlsWrapper: {
    paddingHorizontal: 20,
    gap: 10,
    marginBottom: 14,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  segmentSwitch: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
  },
  segmentOption: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  txCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
  },
  txLeft: {
    flex: 1,
    paddingRight: 12,
    gap: 3,
  },
  txConcept: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  txMeta: {
    fontSize: 12.5,
  },
  txDate: {
    fontSize: 11.5,
    marginTop: 1,
  },
  txAmount: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  loadMoreBtn: {
    marginTop: 6,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: '600',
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
    gap: 12,
  },
  caption: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  input: {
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
    marginTop: 2,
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
