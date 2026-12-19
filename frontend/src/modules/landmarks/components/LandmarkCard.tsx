import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { Landmark } from '../types/landmark.types';

interface LandmarkCardProps {
  item: Landmark;
  onPress?: () => void;
}

export const LandmarkCard = React.memo(({ item, onPress }: LandmarkCardProps) => {
  const { colors, themeMode } = useTheme();
  const { t } = useLanguage();
  const [imageError, setImageError] = useState(false);

  const normalizedUri = useMemo(() => {
    const raw = item.photoUrl?.trim();
    if (!raw) return null;
    if (
      raw.startsWith('http://') &&
      !raw.includes('localhost') &&
      !raw.includes('10.0.2.2')
    ) {
      return raw.replace(/^http:\/\//i, 'https://');
    }
    return raw;
  }, [item.photoUrl]);

  const hasValidPhoto = Boolean(normalizedUri && !imageError);

  return (
    <TouchableOpacity
      style={[
        styles.card,
        {
          backgroundColor:
            themeMode === 'dark' ? colors.card : COLORS.backgroundPergament,
        },
      ]}
      activeOpacity={0.88}
      onPress={onPress}
    >
      {hasValidPhoto ? (
        <Image
          source={{
            uri: normalizedUri!,
            headers: {
              'User-Agent': 'BrookivkaApp/1.0 (Android)',
              Accept: 'image/*,*/*;q=0.8',
            },
          }}
          style={styles.cardImage}
          resizeMode="cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <View style={[styles.cardImage, styles.placeholderContainer]}>
          <Text style={styles.placeholderText}>{t.landmarks.noPhoto}</Text>
        </View>
      )}

      <View style={styles.cardContent}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {item.name}
        </Text>

        {(item.category || item.buildYear) && (
          <Text
            style={[
              styles.cardSubTitle,
              {
                color:
                  themeMode === 'dark' ? colors.accentGold : COLORS.buttonBrown,
              },
            ]}
          >
            {item.category ? item.category : ''}
            {item.category && item.buildYear ? ' • ' : ''}
            {item.buildYear
              ? t.landmarks.yearSuffix
                ? `${item.buildYear} ${t.landmarks.yearSuffix}`
                : `${item.buildYear}`
              : ''}
          </Text>
        )}

        {item.architectureStyle && (
          <Text
            style={[
              styles.cardTag,
              {
                color:
                  themeMode === 'dark'
                    ? colors.accentGold
                    : COLORS.borderBronze,
              },
            ]}
          >
            {t.landmarks.stylePrefix} {item.architectureStyle}
          </Text>
        )}

        <Text
          style={[styles.cardDescription, { color: colors.textSecondary }]}
          numberOfLines={2}
        >
          {item.description}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    shadowColor: COLORS.borderBronze,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  cardImage: {
    width: 95,
    height: 95,
    borderRadius: 14,
    backgroundColor: '#E5DEC9',
  },
  placeholderContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    padding: 6,
  },
  placeholderText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontWeight: '600',
  },
  cardContent: {
    flex: 1,
    marginLeft: 14,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  cardSubTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  cardTag: {
    fontSize: 11,
    fontStyle: 'italic',
    marginBottom: 4,
  },
  cardDescription: {
    fontSize: 13,
    lineHeight: 17,
  },
});