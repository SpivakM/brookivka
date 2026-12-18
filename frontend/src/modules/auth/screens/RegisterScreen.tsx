import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useAuth } from '../../../shared/context/AuthContext';
import { useAlert } from '../../../shared/context/AlertContext';
import { validateName, validateEmail, validatePassword } from '../utils/authValidation';
import { AuthHeader } from '../components/AuthHeader';
import { AuthInput } from '../components/AuthInput';
import { GoogleButton } from '../components/GoogleButton';
import { ProfileView } from '../components/ProfileView';

export const RegisterScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { user, register, loginWithGoogle, isLoading } = useAuth();
  const { showAlert } = useAlert();
  const scrollRef = useRef<any>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (user) {
    return <ProfileView user={user} onBack={() => navigation.navigate('Entry')} />;
  }

  const handleRegister = async () => {
    const error = validateName(name) || validateEmail(email) || validatePassword(password);
    if (error) {
      showAlert('error', error.title, error.message);
      return;
    }

    try {
      await register(name, email, password);
      showAlert('success', 'Акаунт створено!', `Вітаємо в Brookivka, ${name.trim()}!`, {
        confirmText: 'На головну',
        onConfirm: () => navigation.navigate('Entry'),
      });
    } catch (err: any) {
      showAlert('error', 'Помилка реєстрації', err.message || 'Не вдалося створити акаунт.');
    }
  };

  const handleGoogleRegister = async () => {
    try {
      await loginWithGoogle();
      navigation.navigate('Entry');
    } catch (err: any) {
      if (err.code !== 'SIGN_IN_CANCELLED') {
        showAlert('error', 'Помилка Google Auth', err.message || 'Не вдалося увійти через Google.');
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <AuthHeader onBack={() => navigation.navigate('Entry')} />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 160 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.welcomeBlock}>
          <Text style={[styles.brandTitle, { color: colors.accentGold }]}>BROOKIVKA</Text>
          <Text style={[styles.welcomeSubtitle, { color: colors.textSecondary }]}>
            Створіть профіль мандрівника, щоб зберігати улюблені маршрути та історію AR-сканувань
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          ]}
        >
          <AuthInput
            label="Ім'я"
            placeholder="name"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            editable={!isLoading}
          />

          <AuthInput
            label="Електронна пошта"
            placeholder="name@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            editable={!isLoading}
          />

          <AuthInput
            label="Пароль"
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            isPassword
            editable={!isLoading}
            onFocus={() =>
              setTimeout(() => scrollRef.current?.scrollTo({ y: 160, animated: true }), 150)
            }
          />

          <TouchableOpacity
            style={[styles.submitButton, isLoading && styles.disabled]}
            activeOpacity={0.85}
            onPress={handleRegister}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.submitButtonText}>Зареєструватися</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
          <Text style={[styles.dividerText, { color: colors.textSecondary }]}>або</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
        </View>

        <GoogleButton
          label="Продовжити з Google"
          onPress={handleGoogleRegister}
          disabled={isLoading}
        />

        <View style={styles.footerRow}>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Вже реєструвалися?{' '}
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Login')} activeOpacity={0.7}>
            <Text style={[styles.footerLink, { color: colors.accentGold }]}>Увійти</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  welcomeBlock: {
    alignItems: 'center',
    marginBottom: 22,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 3,
    marginBottom: 8,
  },
  welcomeSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 10,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
  },
  submitButton: {
    backgroundColor: COLORS.buttonBrown,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    marginTop: 4,
  },
  submitButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
    marginHorizontal: 12,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  footerText: {
    fontSize: 14,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  disabled: {
    opacity: 0.7,
  },
});