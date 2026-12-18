import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  StatusBar,
  Platform,
  ActivityIndicator,
  Text,
  TouchableOpacity,
} from 'react-native';
import { HeaderWithFilter } from '../../../shared/components/layout/HeaderWithFilter';
import { FooterNav } from '../../../shared/components/layout/FooterNav';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useAlert } from '../../../shared/context/AlertContext';
import { Landmark } from '../types/landmark.types';
import { fetchNearbyLandmarks } from '../api/landmarksApi';
import { LandmarkCard } from '../components/LandmarkCard';
import { LandmarkDetailModal } from '../components/LandmarkDetailModal';
import { LandmarkFilterModal } from '../components/LandmarkFilterModal';
import {
  INITIAL_FILTER_STATE,
  LandmarkFilterState,
  applyLandmarkFiltersAndSort,
  countActiveFilters,
  extractUniqueTags,
} from '../utils/landmarkFilters';

export const LandmarksScreen: React.FC = () => {
  const { colors } = useTheme();
  const { showAlert } = useAlert();
  const [searchQuery, setSearchQuery] = useState('');
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filters, setFilters] = useState<LandmarkFilterState>(INITIAL_FILTER_STATE);
  const [selectedLandmark, setSelectedLandmark] = useState<Landmark | null>(null);

  const loadLandmarks = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchNearbyLandmarks();
      setLandmarks(data);
    } catch (err: any) {
      const message = err.message || 'Network error';
      setError(message);
      showAlert(
        'error',
        'Помилка завантаження',
        `Не вдалося отримати список памʼяток (${message}).`
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLandmarks();
  }, []);

  const availableCategories = useMemo(
    () => extractUniqueTags(landmarks, (item) => item.category),
    [landmarks]
  );

  const availableStyles = useMemo(
    () => extractUniqueTags(landmarks, (item) => item.architectureStyle),
    [landmarks]
  );

  const filteredLandmarks = useMemo(
    () => applyLandmarkFiltersAndSort(landmarks, searchQuery, filters),
    [landmarks, searchQuery, filters]
  );

  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle="light-content"
        {...(Platform.OS === 'android'
          ? { backgroundColor: COLORS.primaryGreen }
          : {})}
      />
      <HeaderWithFilter
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="Search Landmarks..."
        onFilterPress={() => setIsFilterOpen(true)}
        activeFilterCount={activeFilterCount}
      />
      <LandmarkFilterModal
        visible={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filters={filters}
        onChangeFilters={setFilters}
        availableCategories={availableCategories}
        availableStyles={availableStyles}
        resultsCount={filteredLandmarks.length}
      />
      <LandmarkDetailModal
        landmark={selectedLandmark}
        onClose={() => setSelectedLandmark(null)}
      />
      <View style={styles.body}>
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={COLORS.buttonBrown} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Завантаження...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.centerContainer}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadLandmarks}>
              <Text style={styles.retryText}>Спробувати ще</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filteredLandmarks}
            renderItem={({ item }) => (
              <LandmarkCard
                item={item}
                onPress={() => setSelectedLandmark(item)}
              />
            )}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.listPadding}
            showsVerticalScrollIndicator
            ListEmptyComponent={
              <View style={styles.centerContainer}>
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  Нічого не знайдено
                </Text>
              </View>
            }
          />
        )}
      </View>
      <FooterNav rightTabLabel="MAP" rightTabTarget="Map" />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    marginTop: 40,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
  },
  errorText: {
    color: 'crimson',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: COLORS.buttonBrown,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  listPadding: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 12,
  },
});