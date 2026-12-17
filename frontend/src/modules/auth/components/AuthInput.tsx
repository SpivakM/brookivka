import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  TextInputProps,
} from 'react-native';
import { useTheme } from '../../../shared/context/ThemeContext';

interface AuthInputProps extends TextInputProps {
  label: string;
  isPassword?: boolean;
}

export const AuthInput: React.FC<AuthInputProps> = ({
  label,
  isPassword = false,
  ...inputProps
}) => {
  const { colors, themeMode } = useTheme();
  const [hidden, setHidden] = useState(isPassword);
  const placeholderColor = themeMode === 'dark' ? '#7D8F84' : '#8A8275';

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.accentGold }]}>{label}</Text>
      <View
        style={[
          styles.wrapper,
          {
            backgroundColor: colors.inputBg,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.textPrimary }]}
          placeholderTextColor={placeholderColor}
          secureTextEntry={isPassword && hidden}
          {...inputProps}
        />
        {isPassword && (
          <TouchableOpacity onPress={() => setHidden((prev) => !prev)} style={styles.toggle}>
            <Text style={[styles.toggleText, { color: colors.accentGold }]}>
              {hidden ? 'Показати' : 'Сховати'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
  },
  input: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  toggle: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
});