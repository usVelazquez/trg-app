import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  PaginatedResponse,
  SummaryResponse,
  Transaction,
} from '../types/trg';

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function formatCurrency(value: number | string): string {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(Number.isNaN(num) ? 0 : num);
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

export function DashboardScreen() {
  const { user, logout } = useAuth();
  const now = new Date();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [summaryRes, txRes] = await Promise.all([
        apiRequest<SummaryResponse>(`/summary?year=${year}&month=${month}`),
        apiRequest<PaginatedResponse>('/transactions'),
      ]);

      setSummary(summaryRes);
      setTransactions(txRes.data);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudo cargar el resumen');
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

  function confirmDelete(tx: Transaction) {
    Alert.alert(
      'Eliminar movimiento',
      `¿Borrar "${tx.concept}" por ${formatCurrency(tx.amount)}?`,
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

  const income = summary?.totals.income ?? 0;
  const expenses = summary?.totals.expense ?? 0;
  const balance = summary?.totals.balance ?? 0;
  const expenseCategories =
    summary?.by_category.filter((item) => item.is_expense) ?? [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#22C55E"
          />
        }
      >
        {/* Encabezado */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hola, {user?.name}</Text>
            <Text style={styles.headerSub}>Resumen financiero TRG</Text>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <Text style={styles.logoutText}>Salir</Text>
          </TouchableOpacity>
        </View>

        {/* Selector de periodo */}
        <View style={styles.periodBar}>
          <TouchableOpacity
            style={styles.periodArrow}
            onPress={() => changeMonth(-1)}
          >
            <Text style={styles.periodArrowText}>Anterior</Text>
          </TouchableOpacity>
          <Text style={styles.periodLabel}>
            {MONTHS[month - 1]} {year}
          </Text>
          <TouchableOpacity
            style={styles.periodArrow}
            onPress={() => changeMonth(1)}
          >
            <Text style={styles.periodArrowText}>Siguiente</Text>
          </TouchableOpacity>
        </View>

        {loading && !refreshing ? (
          <ActivityIndicator
            size="large"
            color="#22C55E"
            style={{ marginVertical: 40 }}
          />
        ) : (
          <>
            {/* Tarjeta principal de balance */}
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Balance del mes</Text>
              <Text
                style={[
                  styles.balanceAmount,
                  { color: balance >= 0 ? '#FAFAFA' : '#EF4444' },
                ]}
              >
                {formatCurrency(balance)}
              </Text>

              <View style={styles.totalsRow}>
                <View style={styles.totalBox}>
                  <Text style={styles.totalBoxLabel}>Ingresos</Text>
                  <Text style={styles.incomeText}>
                    +{formatCurrency(income)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.totalBox}>
                  <Text style={styles.totalBoxLabel}>Gastos</Text>
                  <Text style={styles.expenseText}>
                    -{formatCurrency(expenses)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Desglose por categoría */}
            <Text style={styles.sectionTitle}>Gastos por categoría</Text>
            {expenseCategories.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  Sin gastos registrados en este mes.
                </Text>
              </View>
            ) : (
              <View style={styles.card}>
                {expenseCategories.map((cat) => {
                  const pct =
                    expenses > 0 ? Math.round((cat.total / expenses) * 100) : 0;

                  return (
                    <View key={cat.category_id} style={styles.catRow}>
                      <View style={styles.catHeader}>
                        <Text style={styles.catName}>
                          {cat.category_name}{' '}
                          <Text style={styles.catCount}>
                            ({cat.transactions_count})
                          </Text>
                        </Text>
                        <Text style={styles.catAmount}>
                          {formatCurrency(cat.total)} · {pct}%
                        </Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${Math.min(pct, 100)}%` },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Movimientos recientes */}
            <Text style={styles.sectionTitle}>Movimientos recientes</Text>
            {transactions.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  Aún no hay movimientos. Usa tu Atajo de iOS y desliza para
                  actualizar.
                </Text>
              </View>
            ) : (
              <View style={styles.card}>
                {transactions.map((tx, index) => (
                  <TouchableOpacity
                    key={tx.id}
                    style={[
                      styles.txRow,
                      index === transactions.length - 1 && { borderBottomWidth: 0 },
                    ]}
                    onLongPress={() => confirmDelete(tx)}
                  >
                    <View style={styles.txInfo}>
                      <Text style={styles.txConcept}>{tx.concept}</Text>
                      <Text style={styles.txMeta}>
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
                      {formatCurrency(tx.amount)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  container: {
    padding: 20,
    paddingBottom: 40,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FAFAFA',
  },
  headerSub: {
    fontSize: 13,
    color: '#A1A1AA',
    marginTop: 2,
  },
  logoutBtn: {
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  logoutText: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '600',
  },
  periodBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#18181B',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  periodArrow: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  periodArrowText: {
    color: '#22C55E',
    fontSize: 13,
    fontWeight: '600',
  },
  periodLabel: {
    color: '#FAFAFA',
    fontSize: 15,
    fontWeight: '700',
  },
  balanceCard: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  balanceLabel: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '500',
  },
  balanceAmount: {
    fontSize: 32,
    fontWeight: '800',
    marginTop: 4,
    marginBottom: 18,
  },
  totalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#09090B',
    borderRadius: 12,
    padding: 12,
  },
  totalBox: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: '#27272A',
  },
  totalBoxLabel: {
    color: '#A1A1AA',
    fontSize: 12,
    marginBottom: 4,
  },
  incomeText: {
    color: '#22C55E',
    fontSize: 16,
    fontWeight: '700',
  },
  expenseText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '700',
  },
  sectionTitle: {
    color: '#FAFAFA',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    gap: 14,
  },
  emptyCard: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
  },
  emptyText: {
    color: '#71717A',
    fontSize: 14,
    textAlign: 'center',
  },
  catRow: {
    gap: 6,
  },
  catHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catName: {
    color: '#FAFAFA',
    fontSize: 14,
    fontWeight: '600',
  },
  catCount: {
    color: '#71717A',
    fontWeight: '400',
  },
  catAmount: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#27272A',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#22C55E',
    borderRadius: 999,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  txInfo: {
    flex: 1,
    paddingRight: 12,
  },
  txConcept: {
    color: '#FAFAFA',
    fontSize: 15,
    fontWeight: '600',
  },
  txMeta: {
    color: '#71717A',
    fontSize: 12,
    marginTop: 3,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
});
