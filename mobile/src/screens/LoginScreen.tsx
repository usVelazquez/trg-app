import React, { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native'
import { useAuth } from "../context/AuthContext";

export function LoginScreen() {
    const { login, register } = useAuth();
    const [isRegister, setRegister] = useState(false);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('alex@trg.app');
    const [password, setPassword] = useState('password123');
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit() {
        if(!email.trim() || !password.trim() || (isRegister && !name.trim())) {
            Alert.alert('Campos incompletos', 'Llena todos los campos requeridos.');
            return;
        }

        setSubmitting(true);
        try {
            if(isRegister) {
                await register(name.trim(), email.trim(), password);
            } else{
                await login(email.trim(), password);
            }
        } catch(error: any) {
            Alert.alert('Error de acceso', error.message || 'No se pudo conectar con el servidor');
        } finally {
            setSubmitting(false);
        }
    }

    return(
        <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
        >
            <View style={styles.card}>
                <Text style={styles.brand}>TRG</Text>
                <Text style={styles.subtitle}>Toque . Registra . Gestiona</Text>

                {isRegister && (
                    <TextInput
                    style={styles.input}
                    placeholder="Tu nombre"
                    placeholderTextColor="#71717A"
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    />
                )}

                <TextInput
                style={styles.input}
                placeholder="Correo electrónico"
                placeholderTextColor="#71717A"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                />

                <TextInput
                style={styles.input}
                placeholder="Contraseña"
                placeholderTextColor="#71717A"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                />

                <TouchableOpacity
                style={styles.button}
                onPress={handleSubmit}
                disabled={submitting}
                >
                    {submitting ? (
                        <ActivityIndicator color="09090B"/>
                    ) : (
                        <Text style={styles.buttonText}>
                            {isRegister ? 'Crear cuenata' : 'Entrar'}
                        </Text>
                    )}
                </TouchableOpacity>

                <TouchableOpacity onPress={() => setRegister(!isRegister)}>
                    <Text style={styles.switchText}>
                        {isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿Nuevo en TRG? Registrate'}
                    </Text>
                </TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
    )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09090B',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    gap: 14,
  },
  brand: {
    fontSize: 36,
    fontWeight: '800',
    color: '#FAFAFA',
    letterSpacing: 1.5,
  },
  subtitle: {
    fontSize: 15,
    color: '#A1A1AA',
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#FAFAFA',
  },
  button: {
    backgroundColor: '#22C55E',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  buttonText: {
    color: '#09090B',
    fontSize: 16,
    fontWeight: '700',
  },
  switchText: {
    color: '#A1A1AA',
    textAlign: 'center',
    marginTop: 10,
    fontSize: 14,
  },
});