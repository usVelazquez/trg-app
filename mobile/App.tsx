import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomNav, type AppTab } from './src/components/BottomNav';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { SavingGoalsScreen } from './src/screens/SavingGoalsScreen';
import { TransactionsScreen } from './src/screens/TransactionsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { BudgetsScreen } from './src/screens/BudgetsScreen';

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const [authScreen, setAuthScreen] = useState<'login' | 'register'>('login');
  const [appScreen, setAppScreen] = useState<AppTab | 'profile'>('dashboard');
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

  function handleNavigate(next: AppTab | 'profile') {
    if(next === 'dashboard') {
      setDashboardRefreshKey((k) => k + 1);
    }
    setAppScreen(next);
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#F59E0B" />
      </View>
    );
  }

  if (user) {
    return (
      <View style={styles.appShell}>
        {appScreen === 'dashboard' && (
          <DashboardScreen
            refreshTrigger={dashboardRefreshKey}
            onOpenTransactions={() => handleNavigate('transactions')}
            onOpenBudgets={() => handleNavigate('budgets')}
            onOpenCatalog={() => handleNavigate('catalog')}
            onOpenGoals={() => handleNavigate('goals')}
            onOpenProfile={() => handleNavigate('profile')}
          />
        )}
        {appScreen === 'transactions' && (
          <TransactionsScreen onBack={() => handleNavigate('dashboard')} />
        )}
        {appScreen === 'budgets' && (
          <BudgetsScreen onBack={() => handleNavigate('dashboard')} />
        )}
        {appScreen === 'goals' && (
          <SavingGoalsScreen onBack={() => handleNavigate('dashboard')} />
        )}
        {appScreen === 'catalog' && (
          <CatalogScreen onBack={() => handleNavigate('dashboard')} />
        )}
        {appScreen === 'profile' && (
        <ProfileScreen onBack={() => handleNavigate('dashboard')} />
        )}

        {appScreen !== 'profile' && (
          <BottomNav active={appScreen} onChange={handleNavigate} />
        )}
      </View>
    );
  }

  return authScreen === 'login' ? (
    <LoginScreen onNavigateToRegister={() => setAuthScreen('register')} />
  ) : (
    <RegisterScreen onBackToLogin={() => setAuthScreen('login')} />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="auto" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appShell: {
    flex: 1,
  },
});
