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
  Pencil,
  Plus,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { Account, Category } from '../types/trg';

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
    badgeBg: dark ? '#26262A' : '#F4F4F5',
    border: dark ? '#26262A' : '#E4E4E7',
  };
}

function formatMoney(value: number | string | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : Number(value ?? 0);
  const safe = Number.isNaN(num) ? 0 : num;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}$ ${formatted}`;
}

function unwrapList<T>(payload: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return [];
}

export function CatalogScreen({ onBack }: { onBack: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();

  const [tab, setTab] = useState<'accounts' | 'categories'>('accounts');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [isExpense, setIsExpense] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCatalogs = useCallback(async () => {
    try {
      const [accRes, catRes] = await Promise.all([
        apiRequest<Account[] | { data: Account[] }>('/accounts'),
        apiRequest<Category[] | { data: Category[] }>('/categories'),
      ]);
      setAccounts(unwrapList(accRes));
      setCategories(unwrapList(catRes));
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudieron cargar los catálogos');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCatalogs();
  }, [loadCatalogs]);

  const totalActiveBalance = useMemo(() => {
    return accounts
      .filter((acc) => Boolean(acc.is_active))
      .reduce((sum, acc) => sum + Number(acc.balance ?? 0), 0);
  }, [accounts]);

  function openCreateModal() {
    setEditingId(null);
    setName('');
    setIsExpense(true);
    setIsActive(true);
    setModalVisible(true);
  }

  function openEditAccount(acc: Account) {
    setTab('accounts');
    setEditingId(acc.id);
    setName(acc.name);
    setIsActive(Boolean(acc.is_active));
    setModalVisible(true);
  }

  function openEditCategory(cat: Category) {
    setTab('categories');
    setEditingId(cat.id);
    setName(cat.name);
    setIsExpense(Boolean(cat.is_expense));
    setModalVisible(true);
  }

  async function handleSave() {
    if (!name.trim()) {
      Alert.alert('Nombre requerido', 'Escribe un nombre válido.');
      return;
    }

    setSaving(true);
    try {
      if (tab === 'accounts') {
        const endpoint = editingId ? `/accounts/${editingId}` : '/accounts';
        const method = editingId ? 'PATCH' : 'POST';
        await apiRequest(endpoint, {
          method,
          body: JSON.stringify({ name: name.trim(), is_active: isActive }),
        });
      } else {
        const endpoint = editingId ? `/categories/${editingId}` : '/categories';
        const method = editingId ? 'PATCH' : 'POST';
        await apiRequest(endpoint, {
          method,
          body: JSON.stringify({ name: name.trim(), is_expense: isExpense }),
        });
      }

      setModalVisible(false);
      loadCatalogs();
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'No se pudo completar la operación');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(id: number, label: string, resource: 'accounts' | 'categories') {
    Alert.alert(
      `Eliminar ${resource === 'accounts' ? 'cuenta' : 'categoría'}`,
      `¿Eliminar "${label}"? Los movimientos pasados conservarán su historial.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/${resource}/${id}`, { method: 'DELETE' });
              loadCatalogs();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'No se pudo eliminar');
            }
          },
        },
      ]
    );
  }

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

        <Text style={[styles.screenTitle, { color: c.fg }]}>Cuentas y Categorías</Text>

        <Pressable
          onPress={openCreateModal}
          style={[styles.iconBtn, { backgroundColor: ACCENT, borderColor: ACCENT }]}
        >
          <Plus size={20} color={ON_ACCENT} strokeWidth={2.5} />
        </Pressable>
      </View>

      {/* Selector de pestaña */}
      <View style={styles.tabWrapper}>
        <View style={[styles.segmentSwitch, { backgroundColor: c.card, borderColor: c.border }]}>
          <Pressable
            onPress={() => setTab('accounts')}
            style={[styles.segmentOption, tab === 'accounts' && { backgroundColor: ACCENT }]}
          >
            <Text style={[styles.segmentText, { color: tab === 'accounts' ? ON_ACCENT : c.muted }]}>
              Cuentas ({accounts.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setTab('categories')}
            style={[styles.segmentOption, tab === 'categories' && { backgroundColor: ACCENT }]}
          >
            <Text style={[styles.segmentText, { color: tab === 'categories' ? ON_ACCENT : c.muted }]}>
              Categorías ({categories.length})
            </Text>
          </Pressable>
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
              loadCatalogs();
            }}
            tintColor={ACCENT}
          />
        }
      >
        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={ACCENT} style={{ marginTop: 40 }} />
        ) : tab === 'accounts' ? (
          <>
            {/* Resumen de saldo total */}
            <Animated.View
              entering={FadeInDown.duration(300)}
              style={[styles.totalCard, { backgroundColor: c.card, borderColor: c.border }]}
            >
              <Text style={[styles.totalLabel, { color: c.muted }]}>
                Saldo en cuentas activas
              </Text>
              <Text
                style={[
                  styles.totalAmount,
                  { color: totalActiveBalance < 0 ? '#EF4444' : c.fg },
                ]}
              >
                {formatMoney(totalActiveBalance)}
              </Text>
            </Animated.View>

            {accounts.length === 0 ? (
              <Text style={[styles.emptyText, { color: c.muted }]}>
                No tienes cuentas registradas. Toca + arriba para crear una.
              </Text>
            ) : (
              accounts.map((acc, idx) => {
                const numericBalance = Number(acc.balance ?? 0);
                return (
                  <Animated.View
                    key={acc.id}
                    entering={FadeInDown.delay(idx * 40).duration(300)}
                    style={[styles.itemCard, { backgroundColor: c.card, borderColor: c.border }]}
                  >
                    <View style={styles.itemLeft}>
                      <View style={[styles.badgeIcon, { backgroundColor: c.badgeBg }]}>
                        <Wallet size={17} color={ACCENT} />
                      </View>
                      <View style={{ flexShrink: 1 }}>
                        <Text numberOfLines={1} style={[styles.itemTitle, { color: c.fg }]}>
                          {acc.name}
                        </Text>
                        <Text
                          style={[
                            styles.itemSub,
                            { color: acc.is_active ? '#22C55E' : c.muted },
                          ]}
                        >
                          {acc.is_active ? 'Activa' : 'Inactiva'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.accountRight}>
                      <Text
                        style={[
                          styles.accountBalance,
                          {
                            color:
                              numericBalance < 0
                                ? '#EF4444'
                                : numericBalance > 0
                                ? '#22C55E'
                                : c.fg,
                          },
                        ]}
                      >
                        {formatMoney(numericBalance)}
                      </Text>

                      <View style={styles.itemActions}>
                        <Pressable
                          onPress={() => openEditAccount(acc)}
                          hitSlop={8}
                          style={styles.miniAction}
                        >
                          <Pencil size={15} color={c.muted} />
                        </Pressable>
                        <Pressable
                          onPress={() => confirmDelete(acc.id, acc.name, 'accounts')}
                          hitSlop={8}
                          style={styles.miniAction}
                        >
                          <Trash2 size={15} color="#EF4444" />
                        </Pressable>
                      </View>
                    </View>
                  </Animated.View>
                );
              })
            )}
          </>
        ) : categories.length === 0 ? (
          <Text style={[styles.emptyText, { color: c.muted }]}>
            No tienes categorías registradas. Toca + arriba para crear una.
          </Text>
        ) : (
          categories.map((cat, idx) => (
            <Animated.View
              key={cat.id}
              entering={FadeInDown.delay(idx * 40).duration(300)}
              style={[styles.itemCard, { backgroundColor: c.card, borderColor: c.border }]}
            >
              <View style={styles.itemLeft}>
                <View style={[styles.badgeIcon, { backgroundColor: c.badgeBg }]}>
                  <Tag size={17} color={cat.is_expense ? '#EF4444' : '#22C55E'} />
                </View>
                <View>
                  <Text style={[styles.itemTitle, { color: c.fg }]}>{cat.name}</Text>
                  <Text style={[styles.itemSub, { color: c.muted }]}>
                    {cat.is_expense ? 'Gasto' : 'Ingreso'}
                  </Text>
                </View>
              </View>

              <View style={styles.itemActions}>
                <Pressable
                  onPress={() => openEditCategory(cat)}
                  hitSlop={8}
                  style={styles.miniAction}
                >
                  <Pencil size={16} color={c.muted} />
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(cat.id, cat.name, 'categories')}
                  hitSlop={8}
                  style={styles.miniAction}
                >
                  <Trash2 size={16} color="#EF4444" />
                </Pressable>
              </View>
            </Animated.View>
          ))
        )}
      </ScrollView>

      {/* Modal Crear / Editar */}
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
              {editingId ? 'Editar' : 'Nueva'} {tab === 'accounts' ? 'cuenta' : 'categoría'}
            </Text>
            <Pressable
              onPress={() => setModalVisible(false)}
              style={[styles.iconBtn, { backgroundColor: c.card, borderColor: c.border }]}
            >
              <X size={18} color={c.fg} />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[styles.caption, { color: c.muted }]}>Nombre</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={
                tab === 'accounts'
                  ? 'Ej. Efectivo, Débito, TDC...'
                  : 'Ej. Comida, Gasolina, Freelance...'
              }
              placeholderTextColor={c.faint}
              selectionColor={ACCENT}
              autoFocus
              style={[styles.input, { backgroundColor: c.card, borderColor: c.border, color: c.fg }]}
            />

            {tab === 'accounts' ? (
              <>
                <Text style={[styles.caption, { color: c.muted }]}>Estado</Text>
                <View style={[styles.segmentSwitch, { backgroundColor: c.card, borderColor: c.border }]}>
                  <Pressable
                    onPress={() => setIsActive(true)}
                    style={[styles.segmentOption, isActive && { backgroundColor: ACCENT }]}
                  >
                    <Text style={[styles.segmentText, { color: isActive ? ON_ACCENT : c.muted }]}>
                      Activa
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setIsActive(false)}
                    style={[styles.segmentOption, !isActive && { backgroundColor: ACCENT }]}
                  >
                    <Text style={[styles.segmentText, { color: !isActive ? ON_ACCENT : c.muted }]}>
                      Inactiva
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.caption, { color: c.muted }]}>Tipo de movimiento</Text>
                <View style={[styles.segmentSwitch, { backgroundColor: c.card, borderColor: c.border }]}>
                  <Pressable
                    onPress={() => setIsExpense(true)}
                    style={[styles.segmentOption, isExpense && { backgroundColor: ACCENT }]}
                  >
                    <Text style={[styles.segmentText, { color: isExpense ? ON_ACCENT : c.muted }]}>
                      Gasto
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setIsExpense(false)}
                    style={[styles.segmentOption, !isExpense && { backgroundColor: ACCENT }]}
                  >
                    <Text style={[styles.segmentText, { color: !isExpense ? ON_ACCENT : c.muted }]}>
                      Ingreso
                    </Text>
                  </Pressable>
                </View>
              </>
            )}

            <Pressable onPress={handleSave} disabled={saving} style={styles.saveBtn}>
              {saving ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.saveBtnText}>Guardar</Text>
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
  tabWrapper: {
    paddingHorizontal: 20,
    marginBottom: 16,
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
    fontSize: 13.5,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  totalCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  totalLabel: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 32,
    fontSize: 14,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
  },
  itemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  itemSub: {
    fontSize: 12,
    marginTop: 2,
  },
  accountRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  accountBalance: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniAction: {
    padding: 4,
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
    marginTop: 12,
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
