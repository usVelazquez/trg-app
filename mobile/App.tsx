import React from 'react'
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { AuthProvider, useAuth } from './src/context/AuthContext'
import { LoginScreen } from './src/screens/LoginScreen'

function RootNavigator () {
  const { user, isLoading, logout } = useAuth();

  if(isLoading) {
    return(
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#22C55E"/>
      </View>
    );
  }

  if(!user) {
    return <LoginScreen/>;
  }

  return (
    <SafeAreaView style={styles.center}>
      <Text style={styles.welcome}>Hola, {user.name}</Text>
      <Text style={styles.info}>Conectado a Laravel Herd Correctamente</Text>
      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Cerrar sesión</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

export default function App() {
  return(
    <AuthProvider>
      <StatusBar style="light"/>
      <RootNavigator/>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  welcome: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FAFAFA',
  },
  info: {
    fontSize: 14,
    color: '#A1A1AA',
    marginTop: 6,
    marginBottom: 24,
  },
  logoutBtn: {
    backgroundColor: '#27272A',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  logoutText: {
    color: '#FAFAFA',
    fontWeight: '600',
  },
});