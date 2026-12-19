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
import { useLanguage } from '../../../shared/context/LanguageContext';
import { validateEmail } from '../utils/authValidation';
import { AuthHeader } from '../components/AuthHeader';
import { AuthInput } from '../components/AuthInput';
import { GoogleButton } from '../components/GoogleButton';

export const LoginScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const { login, loginWithGoogle, isLoading } = useAuth();
  const { showAlert } = useAlert();
  const { t } = useLanguage();
  const scrollRef = useRef<any>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async () => {
    const emailError = validateEmail(email);
    if (emailError) {
      showAlert('error', emailError.title, emailError.message);
      return;
    }
    if (!password.trim()) {
      showAlert('error', t.auth.errors.emptyPasswordTitle, t.auth.errors.emptyPasswordBody);
      return;
    }

    try {
      await login(email, password);
      navigation.navigate('Entry');
    } catch (err: any) {
      showAlert('error', t.auth.errors.loginFailedTitle, err.message || t.auth.errors.loginFailedBody);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await loginWithGoogle();
      navigation.navigate('Entry');
    } catch (err: any) {
      if (err.code !== 'SIGN_IN_CANCELLED') {
        showAlert('error', t.auth.errors.googleFailedTitle, err.message || t.auth.errors.googleFailedBody);
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <AuthHeader onBack={() => navigation.goBack()} />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 140 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.welcomeBlock}>
          <Text style={[styles.brandTitle, { color: colors.accentGold }]}>BROOKIVKA</Text>
          <Text style={[styles.welcomeSubtitle, { color: colors.textSecondary }]}>
            {t.auth.loginSubtitle}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          ]}
        >
          <AuthInput
            label={t.auth.email}
            placeholder="name@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            editable={!isLoading}
          />

          <AuthInput
            label={t.auth.password}
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            isPassword
            editable={!isLoading}
            onFocus={() =>
              setTimeout(() => scrollRef.current?.scrollTo({ y: 120, animated: true }), 150)
            }
          />

          <TouchableOpacity
            style={styles.forgotBtn}
            onPress={() => showAlert('success', t.auth.forgotTitle, t.auth.forgotBody)}
          >
            <Text style={[styles.forgotText, { color: colors.accentGold }]}>
              {t.auth.forgotPassword}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.submitButton, isLoading && styles.disabled]}
            activeOpacity={0.85}
            onPress={handleLogin}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.submitButtonText}>{t.auth.loginButton}</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
          <Text style={[styles.dividerText, { color: colors.textSecondary }]}>
            {t.auth.orContinueWith}
          </Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
        </View>

        <GoogleButton
          label={t.auth.googleLogin}
          onPress={handleGoogleLogin}
          disabled={isLoading}
        />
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
    marginBottom: 24,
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
    paddingHorizontal: 12,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: 18,
  },
  forgotText: {
    fontSize: 13,
    textDecorationLine: 'underline',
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
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
    marginHorizontal: 12,
  },
  disabled: {
    opacity: 0.7,
  },
});