import React, { useState, useEffect, useRef } from 'react';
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
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useAuth, UserProfile } from '../../../shared/context/AuthContext';
import { useAlert } from '../../../shared/context/AlertContext';
import { validateName, validateEmail, validatePassword } from '../utils/authValidation';
import { AuthHeader } from './AuthHeader';
import { AuthInput } from './AuthInput';

interface ProfileViewProps {
  user: UserProfile;
  onBack: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ user, onBack }) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { updateProfile, deleteAccount, logout, isLoading } = useAuth();
  const { showAlert } = useAlert();
  const scrollRef = useRef<any>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editEmail, setEditEmail] = useState(user.email);
  const [editPassword, setEditPassword] = useState('');

  useEffect(() => {
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPassword('');
  }, [user]);

  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const resetForm = () => {
    setIsEditing(false);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPassword('');
  };

  const handleSave = async () => {
    const error =
      validateName(editName, 'Порожнє імʼя') ||
      validateEmail(editEmail, 'Порожня пошта') ||
      validatePassword(editPassword, false);

    if (error) {
      showAlert('error', error.title, error.message);
      return;
    }

    try {
      await updateProfile({
        name: editName.trim(),
        email: editEmail.trim(),
        newPassword: editPassword || undefined,
      });
      setIsEditing(false);
      setEditPassword('');
      showAlert('success', 'Профіль оновлено', 'Усі зміни успішно збережено.');
    } catch (err: any) {
      showAlert('error', 'Помилка збереження', err.message || 'Не вдалося оновити профіль.');
    }
  };

  const handleLogout = () => {
    showAlert('confirm', 'Вихід із акаунта', 'Ви дійсно хочете вийти з поточного профілю?', {
      confirmText: 'Вийти',
      cancelText: 'Залишитись',
      onConfirm: async () => {
        setIsEditing(false);
        await logout();
      },
    });
  };

  const handleDelete = () => {
    showAlert(
      'confirm',
      'Видалення акаунта',
      'Ви дійсно хочете назавжди видалити свій профіль? Цю дію неможливо скасувати.',
      {
        confirmText: 'Видалити',
        cancelText: 'Скасувати',
        onConfirm: async () => {
          try {
            await deleteAccount();
            setIsEditing(false);
            showAlert('success', 'Акаунт видалено', 'Ваш профіль було остаточно видалено.');
          } catch (err: any) {
            showAlert('error', 'Помилка видалення', err.message || 'Не вдалося видалити акаунт.');
          }
        },
      }
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <AuthHeader onBack={onBack} />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 180 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || '👤'}</Text>
          </View>
          <Text style={[styles.name, { color: colors.accentGold }]}>{user.name}</Text>
          <Text style={[styles.email, { color: colors.textSecondary }]}>{user.email}</Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          ]}
        >
          {!isEditing ? (
            <>
              <Text style={[styles.sectionTitle, { color: colors.accentGold }]}>
                Статус профілю мандрівника
              </Text>
              <Text style={[styles.description, { color: colors.textPrimary }]}>
                Ваш акаунт активний. Усі збережені маршрути та AR-відкриття синхронізуються з вашим профілем.
              </Text>

              <TouchableOpacity
                style={[styles.primaryButton, styles.spacingBottom]}
                activeOpacity={0.85}
                onPress={() => setIsEditing(true)}
                disabled={isLoading}
              >
                <Text style={styles.primaryButtonText}>Редагувати профіль</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: colors.borderSubtle }]}
                activeOpacity={0.85}
                onPress={handleLogout}
                disabled={isLoading}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                  Вийти з акаунта
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dangerButton}
                activeOpacity={0.85}
                onPress={handleDelete}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.dangerButtonText}>Видалити акаунт</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={[styles.sectionTitle, { color: colors.accentGold, marginBottom: 14 }]}>
                Редагування даних профілю
              </Text>

              <AuthInput
                label="Ім'я"
                placeholder="Ваше ім'я"
                value={editName}
                onChangeText={setEditName}
                autoCapitalize="words"
                editable={!isLoading}
              />

              <AuthInput
                label="Електронна пошта"
                placeholder="name@example.com"
                value={editEmail}
                onChangeText={setEditEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!isLoading}
                onFocus={() =>
                  setTimeout(() => scrollRef.current?.scrollTo({ y: 120, animated: true }), 150)
                }
              />

              <AuthInput
                label="Новий пароль (залиште порожнім, якщо не змінюєте)"
                placeholder="••••••••"
                value={editPassword}
                onChangeText={setEditPassword}
                autoCapitalize="none"
                isPassword
                editable={!isLoading}
                onFocus={() =>
                  setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150)
                }
              />

              <TouchableOpacity
                style={[styles.primaryButton, isLoading && styles.disabled]}
                activeOpacity={0.85}
                onPress={handleSave}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryButtonText}>Зберегти зміни</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: colors.borderSubtle, marginTop: 10, marginBottom: 0 }]}
                activeOpacity={0.85}
                onPress={resetForm}
                disabled={isLoading}
              >
                <Text style={[styles.secondaryButtonText, { color: colors.textPrimary }]}>
                  Скасувати
                </Text>
              </TouchableOpacity>
            </>
          )}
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
  headerBlock: {
    alignItems: 'center',
    marginBottom: 22,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.primaryGreen,
    borderWidth: 2,
    borderColor: COLORS.borderBronze,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatarText: {
    color: '#E0D0B0',
    fontSize: 26,
    fontWeight: '800',
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  email: {
    fontSize: 13,
    textAlign: 'center',
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 20,
  },
  primaryButton: {
    backgroundColor: COLORS.buttonBrown,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    marginTop: 4,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  secondaryButton: {
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: 12,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dangerButton: {
    backgroundColor: '#8B322C',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
  },
  dangerButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  spacingBottom: {
    marginBottom: 12,
  },
  disabled: {
    opacity: 0.7,
  },
});