import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { BackendLandmark } from '../screens/MapScreen';
import {
  MapPinIcon,
  StarIcon,
  WaypointsListIcon,
  EditPencilIcon,
  TrashBinIcon,
} from './MapIcons';

export type RouteItem = {
  id: string;
  title: string;
  distance: string;
  duration: string;
  rating?: string;
  waypoints?: BackendLandmark[];
  isPreset?: boolean;
};

interface RouteCardProps {
  item: RouteItem;
  onPress?: (item: RouteItem) => void;
  onInspect?: (item: RouteItem) => void;
  onSaveBookmark?: (item: RouteItem) => void;
  isBookmarked?: boolean;
  onEdit?: (item: RouteItem) => void;
  onDelete?: (id: string) => void;
}

export const RouteCard = React.memo(
  ({
    item,
    onPress,
    onInspect,
    onSaveBookmark,
    isBookmarked = false,
    onEdit,
    onDelete,
  }: RouteCardProps) => {
    const { colors, themeMode } = useTheme();
    const isDark = themeMode === 'dark';
    const iconTint = isDark ? '#E6DEC8' : COLORS.buttonBrown;

    return (
      <TouchableOpacity
        style={[
          styles.routeItem,
          { backgroundColor: isDark ? colors.card : COLORS.backgroundPergament },
        ]}
        activeOpacity={0.85}
        onPress={() => onPress?.(item)}
      >
        {/* Пін на карті замість компаса */}
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: isDark ? 'rgba(212, 175, 55, 0.12)' : 'rgba(139, 90, 43, 0.14)',
            },
          ]}
        >
          <MapPinIcon
            accentColor={isDark ? '#D4AF37' : COLORS.buttonBrown}
            innerColor={isDark ? '#132A1E' : COLORS.backgroundPergament}
          />
        </View>

        <View style={styles.routeInfo}>
          <Text style={[styles.routeTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={styles.routeMeta}>
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>{item.distance}</Text>
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>• {item.duration}</Text>
            {item.waypoints && (
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                • {item.waypoints.length} точок
              </Text>
            )}
            {item.rating && (
              <Text style={[styles.metaText, { color: '#C99A2E' }]}>★ {item.rating}</Text>
            )}
          </View>
        </View>

        <View style={styles.actionsRow}>
          {onSaveBookmark && (
            <TouchableOpacity
              style={[
                styles.actionBtn,
                isBookmarked && styles.actionBtnActive,
              ]}
              onPress={() => onSaveBookmark(item)}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              accessibilityLabel="Зберегти маршрут"
            >
              <StarIcon
                color={isBookmarked ? '#D4AF37' : iconTint}
                size={17}
                filled={isBookmarked}
              />
            </TouchableOpacity>
          )}

          {onInspect && item.waypoints && item.waypoints.length > 0 && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onInspect(item)}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              accessibilityLabel="Схема маршруту"
            >
              <WaypointsListIcon color={iconTint} size={15} />
            </TouchableOpacity>
          )}

          {onEdit && !item.isPreset && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onEdit(item)}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              accessibilityLabel="Перейменувати маршрут"
            >
              <EditPencilIcon color={iconTint} size={15} />
            </TouchableOpacity>
          )}

          {onDelete && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => onDelete(item.id)}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              accessibilityLabel="Видалити маршрут"
            >
              <TrashBinIcon color={isDark ? '#D98A82' : '#9E473E'} size={15} />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  });

const styles = StyleSheet.create({
  routeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.backgroundPergament,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    borderRadius: 12,
    padding: 9,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeInfo: {
    flex: 1,
    marginLeft: 10,
    paddingRight: 4,
  },
  routeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 3,
  },
  routeMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaText: {
    fontSize: 12,
    color: '#555555',
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
  },
});