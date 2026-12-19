import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  StatusBar,
  Platform,
  TouchableOpacity,
  PermissionsAndroid,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import { HeaderWithFilter } from '../../../shared/components/layout/HeaderWithFilter';
import { FooterNav } from '../../../shared/components/layout/FooterNav';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useAuth } from '../../../shared/context/AuthContext';
import { useRoutes } from '../../../shared/context/RoutesContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { Coordinates, Landmark } from '../../../shared/types/landmark.types';

import { fetchNearbyLandmarksApi } from '../api/routesApi';
import { RouteCard } from '../components/RouteCard';
import { EditRouteModal } from '../components/EditRouteModal';
import { RouteSchemeModal } from '../components/RouteSchemeModal';
import { MapFilterModal } from '../components/MapFilterModal';
import {
  StarIcon,
  InfoBadgeIcon,
  TrashBinIcon,
} from '../components/MapIcons';
import { useWalkingRoute } from '../hooks/useWalkingRoute';
import { useSavedRoutes } from '../hooks/useSavedRoutes';
import { RouteItem } from '../types/route.types';
import {
  extractLandmarkTags,
  getNextRouteNumber,
  isSameWaypoints,
  LandmarkWithMeta,
} from '../utils/routeCalculations';

export type BackendLandmark = Landmark;

const LVIV_INITIAL_REGION = {
  latitude: 49.842957,
  longitude: 24.031111,
  latitudeDelta: 0.015,
  longitudeDelta: 0.015,
};

interface MapScreenProps {
  navigation?: any;
}

export const MapScreen: React.FC<MapScreenProps> = ({ navigation }) => {
  const { colors, themeMode } = useTheme();
  const { t, language } = useLanguage();
  const isDark = themeMode === 'dark';
  const { token, user } = useAuth();
  const isAuthenticated = Boolean(user && token);

  const estimateWalkStats = useCallback(
    (points: LandmarkWithMeta[]) => {
      if (points.length < 2) {
        return { distance: `0.5 ${t.map.km}`, duration: `10 ${t.map.min}` };
      }

      let totalKm = 0;
      for (let i = 0; i < points.length - 1; i++) {
        const dLat = (points[i + 1].latitude - points[i].latitude) * 111;
        const dLng =
          (points[i + 1].longitude - points[i].longitude) *
          111 *
          Math.cos((points[i].latitude * Math.PI) / 180);
        totalKm += Math.sqrt(dLat * dLat + dLng * dLng) * 1.25;
      }

      const minutes = Math.max(5, Math.round((totalKm / 4.5) * 60));
      return {
        distance: `${totalKm.toFixed(1)} ${t.map.km}`,
        duration: `${minutes} ${t.map.min}`,
      };
    },
    [t.map.km, t.map.min]
  );

  const buildPresetRoutes = useCallback(
    (allLandmarks: LandmarkWithMeta[]): RouteItem[] => {
      if (allLandmarks.length < 2) return [];

      const presets: RouteItem[] = [];

      const classicWaypoints = allLandmarks.slice(0, Math.min(4, allLandmarks.length));
      if (classicWaypoints.length >= 2) {
        const stats = estimateWalkStats(classicWaypoints);
        presets.push({
          id: 'preset-classic',
          title: t.map.presetClassic,
          distance: stats.distance,
          duration: stats.duration,
          rating: '4.9',
          waypoints: classicWaypoints,
          isPreset: true,
        });
      }

      const historicPool = allLandmarks.filter((l) => l.buildYear || l.architectureStyle);
      const historicWaypoints = (historicPool.length >= 2 ? historicPool : allLandmarks.slice(1)).slice(
        0,
        Math.min(3, allLandmarks.length)
      );
      if (historicWaypoints.length >= 2) {
        const stats = estimateWalkStats(historicWaypoints);
        presets.push({
          id: 'preset-architecture',
          title: t.map.presetArchitecture,
          distance: stats.distance,
          duration: stats.duration,
          rating: '4.8',
          waypoints: historicWaypoints,
          isPreset: true,
        });
      }

      const shortWaypoints =
        allLandmarks.length >= 4
          ? [allLandmarks[allLandmarks.length - 1], allLandmarks[0], allLandmarks[1]]
          : allLandmarks.slice(-2);
      if (shortWaypoints.length >= 2) {
        const stats = estimateWalkStats(shortWaypoints);
        presets.push({
          id: 'preset-express',
          title: t.map.presetExpress,
          distance: stats.distance,
          duration: stats.duration,
          rating: '4.8',
          waypoints: shortWaypoints,
          isPreset: true,
        });
      }

      return presets;
    },
    [estimateWalkStats, t.map.presetClassic, t.map.presetArchitecture, t.map.presetExpress]
  );

  const {
    pickedRoutes,
    setPickedRoutes,
    customWaypoints,
    setCustomWaypoints,
    isOptimalMode,
    setIsOptimalMode,
  } = useRoutes();

  const [searchQuery, setSearchQuery] = useState('');
  const [isRoutesOpen, setIsRoutesOpen] = useState(false);
  const [isSavedOpen, setIsSavedOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const [landmarks, setLandmarks] = useState<LandmarkWithMeta[]>([]);
  const [isLoadingLandmarks, setIsLoadingLandmarks] = useState(false);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);

  const [editingRoute, setEditingRoute] = useState<RouteItem | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [inspectingRoute, setInspectingRoute] = useState<RouteItem | null>(null);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [onlySelectedOnMap, setOnlySelectedOnMap] = useState(false);

  const mapRef = useRef<MapView>(null);

  const fitMapToCoordinates = useCallback((coords: Coordinates[]) => {
    mapRef.current?.fitToCoordinates(coords, {
      edgePadding: { top: 80, right: 40, bottom: 145, left: 40 },
      animated: true,
    });
  }, []);

  const {
    routeStats,
    setRouteStats,
    routeCoordinates,
    clearRouteData,
  } = useWalkingRoute({
    waypoints: customWaypoints,
    userLocation,
    isOptimalMode,
    onRouteReady: fitMapToCoordinates,
  });

  const handleCloseSavedDropdown = useCallback(() => {
    setIsSavedOpen(false);
  }, []);

  const {
    savedRoutes,
    isLoadingSaved,
    isRouteBookmarked,
    persistRouteToAccount,
    deleteBookmarkedRoute,
  } = useSavedRoutes(token, handleCloseSavedDropdown);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    landmarks.forEach((item) => {
      extractLandmarkTags(item).forEach((tag) => set.add(tag));
    });
    return Array.from(set);
  }, [landmarks]);

  const activeFilterCount = selectedCategories.length + (onlySelectedOnMap ? 1 : 0);

  const toggleCategoryFilter = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const resetFilters = () => {
    setSelectedCategories([]);
    setOnlySelectedOnMap(false);
  };

  const suggestedRoutes = useMemo(() => {
    const presets = buildPresetRoutes(landmarks);

    return presets.filter((route) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        route.title.toLowerCase().includes(q) ||
        route.waypoints?.some((wp) => wp.name.toLowerCase().includes(q));

      const matchesCategory =
        selectedCategories.length === 0 ||
        route.waypoints?.some((wp) => {
          const wpTags = extractLandmarkTags(wp as LandmarkWithMeta);
          return selectedCategories.some((cat) => wpTags.includes(cat));
        });

      return matchesSearch && matchesCategory;
    });
  }, [landmarks, searchQuery, selectedCategories, buildPresetRoutes]);

  useEffect(() => {
    const initLocationAndData = async () => {
      if (Platform.OS === 'android') {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
      }

      try {
        setIsLoadingLandmarks(true);
        const data = await fetchNearbyLandmarksApi(
          LVIV_INITIAL_REGION.latitude,
          LVIV_INITIAL_REGION.longitude,
          3000,
          language
        );
        setLandmarks(data);
      } catch (error) {
        console.error('Не вдалося завантажити пам’ятки:', error);
      } finally {
        setIsLoadingLandmarks(false);
      }
    };

    initLocationAndData();
  }, [language]);

  const toggleWaypoint = (landmark: LandmarkWithMeta) => {
    setCustomWaypoints((prev) => {
      const exists = prev.some((item) => item.id === landmark.id);
      if (exists) {
        const updated = prev.filter((item) => item.id !== landmark.id);
        if (updated.length === 0) setRouteStats(null);
        return updated;
      }
      return [...prev, landmark];
    });
  };

  const clearCustomRoute = () => {
    setCustomWaypoints([]);
    clearRouteData();
  };

  const matchedPickedRoute = useMemo(
    () =>
      customWaypoints.length > 0
        ? pickedRoutes.find((r) => isSameWaypoints(r.waypoints, customWaypoints))
        : undefined,
    [pickedRoutes, customWaypoints]
  );

  const matchedSavedRoute = useMemo(
    () =>
      customWaypoints.length > 0
        ? savedRoutes.find((r) => isSameWaypoints(r.waypoints, customWaypoints))
        : undefined,
    [savedRoutes, customWaypoints]
  );

  const isCurrentRouteSaved = Boolean(matchedPickedRoute);
  const isCurrentRouteBookmarked = Boolean(matchedSavedRoute);

  const activeRouteTitle = useMemo(() => {
    if (customWaypoints.length === 0) return '';
    if (matchedSavedRoute) return matchedSavedRoute.title;
    if (matchedPickedRoute) return matchedPickedRoute.title;
    if (customWaypoints.length === 1) return customWaypoints[0].name;
    return `${customWaypoints[0].name} → ${customWaypoints[customWaypoints.length - 1].name}`;
  }, [customWaypoints, matchedSavedRoute, matchedPickedRoute]);

  const handleSaveCustomRoute = () => {
    if (customWaypoints.length === 0 || isCurrentRouteSaved) return;

    const distanceStr = routeStats ? `${routeStats.distance.toFixed(1)} ${t.map.km}` : '—';
    const durationStr = routeStats ? `${Math.round(routeStats.duration)} ${t.map.min}` : '—';

    setPickedRoutes((prev) => {
      const nextNum = getNextRouteNumber(prev);
      const newRoute: RouteItem = {
        id: `custom-${Date.now()}`,
        title: `${t.map.routeNumberPrefix}${nextNum}`,
        distance: distanceStr,
        duration: durationStr,
        waypoints: [...customWaypoints],
        isPreset: false,
      };
      return [newRoute, ...prev];
    });
    setIsSavedOpen(false);
    setIsRoutesOpen(true);
  };

  const handleSaveCurrentCustomToAccount = async () => {
    if (!isAuthenticated || customWaypoints.length === 0 || isCurrentRouteBookmarked) return;

    const distanceStr = routeStats ? `${routeStats.distance.toFixed(1)} ${t.map.km}` : '—';
    const durationStr = routeStats ? `${Math.round(routeStats.duration)} ${t.map.min}` : '—';
    const nextNum = getNextRouteNumber([...savedRoutes, ...pickedRoutes]);

    const routeToSave: RouteItem = {
      id: matchedPickedRoute ? matchedPickedRoute.id : `saved-${Date.now()}`,
      title: matchedPickedRoute ? matchedPickedRoute.title : `${t.map.routeNumberPrefix}${nextNum}`,
      distance: distanceStr,
      duration: durationStr,
      waypoints: [...customWaypoints],
      isPreset: Boolean(matchedPickedRoute?.isPreset),
    };

    await persistRouteToAccount(routeToSave);
    setIsRoutesOpen(false);
    setIsSavedOpen(true);
  };

  const handlePickSuggestedRoute = (route: RouteItem) => {
    if (!route.waypoints || route.waypoints.length === 0) return;

    setCustomWaypoints(route.waypoints);
    setPickedRoutes((prev) => {
      const alreadyExists = prev.some((r) => r.id === route.id);
      if (alreadyExists) return prev;
      return [{ ...route }, ...prev];
    });
    setIsSearchOpen(false);
    setIsSavedOpen(false);
    setIsRoutesOpen(true);
    Keyboard.dismiss();
  };

  const handleSelectSavedRoute = (route: RouteItem) => {
    if (route.waypoints && route.waypoints.length > 0) {
      setCustomWaypoints(route.waypoints);
      setIsRoutesOpen(false);
      setIsSavedOpen(false);
    }
  };

  const handleOpenEditRoute = (route: RouteItem) => {
    setEditingRoute(route);
    setEditingTitle(route.title);
  };

  const handleConfirmEditTitle = () => {
    if (!editingRoute) return;
    const trimmed = editingTitle.trim();
    if (!trimmed) return;

    setPickedRoutes((prev) =>
      prev.map((item) => (item.id === editingRoute.id ? { ...item, title: trimmed } : item))
    );
    setEditingRoute(null);
    setEditingTitle('');
  };

  const handleDeletePickedRoute = (id: string) => {
    setPickedRoutes((prev) => prev.filter((item) => item.id !== id));
  };

  const filteredLandmarks = landmarks.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.category && item.category.toLowerCase().includes(searchQuery.toLowerCase()));

    const itemTags = extractLandmarkTags(item);
    const matchesCategory =
      selectedCategories.length === 0 ||
      selectedCategories.some((cat) => itemTags.includes(cat));

    const matchesSelectedOnly =
      !onlySelectedOnMap || customWaypoints.some((wp) => wp.id === item.id);

    return matchesSearch && matchesCategory && matchesSelectedOnly;
  });

  const barBg = isDark ? 'rgba(19, 42, 30, 0.96)' : 'rgba(245, 240, 225, 0.97)';
  const barTitleColor = isDark ? '#F5F0E1' : COLORS.buttonBrown;
  const barSubColor = isDark ? '#B9C4BC' : '#5A4A3A';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle="light-content"
        {...(Platform.OS === 'android' ? { backgroundColor: COLORS.primaryGreen } : {})}
      />
      <HeaderWithFilter
        searchQuery={searchQuery}
        onSearchChange={(text) => {
          setSearchQuery(text);
          if (!isSearchOpen) setIsSearchOpen(true);
        }}
        placeholder={t.map.searchPlaceholder}
        onFocus={() => {
          setIsSearchOpen(true);
          setIsRoutesOpen(false);
          setIsSavedOpen(false);
        }}
        onFilterPress={() => {
          setIsFilterOpen(true);
          setIsSearchOpen(false);
          setIsRoutesOpen(false);
          setIsSavedOpen(false);
        }}
        activeFilterCount={activeFilterCount}
      />

      <View style={styles.body}>
        {isSearchOpen && (
          <View
            style={[
              styles.searchDropdown,
              {
                backgroundColor: isDark
                  ? 'rgba(15, 33, 24, 0.98)'
                  : 'rgba(245, 240, 225, 0.98)',
              },
            ]}
          >
            <View style={styles.searchDropdownHeader}>
              <Text style={styles.searchDropdownTitle}>{t.map.recommendedRoutes}</Text>
              <TouchableOpacity
                onPress={() => {
                  setIsSearchOpen(false);
                  Keyboard.dismiss();
                }}
              >
                <Text style={styles.closeSearchText}>✕ {t.map.close}</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={suggestedRoutes}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <RouteCard
                  item={item}
                  onPress={handlePickSuggestedRoute}
                  onInspect={(route) => {
                    setIsSearchOpen(false);
                    Keyboard.dismiss();
                    setInspectingRoute(route);
                  }}
                  onSaveBookmark={isAuthenticated ? persistRouteToAccount : undefined}
                  isBookmarked={isAuthenticated ? isRouteBookmarked(item) : false}
                />
              )}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.routesList}
            />
          </View>
        )}

        <View style={styles.mapContainer}>
          <MapView
            ref={mapRef}
            provider={PROVIDER_GOOGLE}
            style={styles.mapImage}
            initialRegion={LVIV_INITIAL_REGION}
            showsUserLocation={true}
            showsMyLocationButton={true}
            showsCompass={false}
            onUserLocationChange={(event) => {
              const coord = event.nativeEvent.coordinate;
              if (coord) {
                setUserLocation({
                  latitude: coord.latitude,
                  longitude: coord.longitude,
                });
              }
            }}
          >
            {filteredLandmarks.map((landmark) => {
              const selectedIndex = customWaypoints.findIndex((w) => w.id === landmark.id);
              const isSelected = selectedIndex !== -1;

              return (
                <Marker
                  key={landmark.id.toString()}
                  coordinate={{
                    latitude: landmark.latitude,
                    longitude: landmark.longitude,
                  }}
                  title={
                    isSelected
                      ? `#${selectedIndex + 1}: ${landmark.name}`
                      : `${landmark.name}${landmark.buildYear ? ` (${landmark.buildYear})` : ''}`
                  }
                  description={landmark.description}
                  pinColor={isSelected ? '#2E7D32' : '#B8860B'}
                  onPress={() => toggleWaypoint(landmark)}
                />
              );
            })}

            {routeCoordinates.length > 0 && (
              <Polyline
                coordinates={routeCoordinates}
                strokeWidth={5}
                strokeColor="#FF9800"
                zIndex={5}
              />
            )}
          </MapView>

          {isLoadingLandmarks && (
            <View style={styles.loaderBadge}>
              <ActivityIndicator size="small" color={COLORS.buttonBrown} />
              <Text style={styles.loaderText}>{t.map.loadingLandmarks}</Text>
            </View>
          )}

          <View style={styles.routesHeader}>
            <TouchableOpacity
              style={styles.routesHeaderMainBtn}
              activeOpacity={0.85}
              onPress={() => {
                setIsRoutesOpen((prev) => !prev);
                setIsSavedOpen(false);
                setIsSearchOpen(false);
              }}
            >
              <Text style={styles.routesTitle}>{t.map.pickedRoutes}</Text>
              <Text style={styles.arrowIcon}>{isRoutesOpen ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {isAuthenticated && (
              <TouchableOpacity
                style={[styles.bookmarkTabBtn, isSavedOpen && styles.bookmarkTabBtnActive]}
                activeOpacity={0.85}
                onPress={() => {
                  setIsSavedOpen((prev) => !prev);
                  setIsRoutesOpen(false);
                  setIsSearchOpen(false);
                }}
                accessibilityLabel={t.map.savedRoutes}
              >
                <StarIcon
                  color={isSavedOpen ? '#D4AF37' : '#F5F0E1'}
                  size={18}
                  filled={isSavedOpen || savedRoutes.length > 0}
                />
              </TouchableOpacity>
            )}
          </View>

          {isRoutesOpen && (
            <View
              style={[
                styles.dropdownContainer,
                {
                  backgroundColor: isDark
                    ? 'rgba(15, 33, 24, 0.96)'
                    : 'rgba(245, 240, 225, 0.96)',
                },
              ]}
            >
              <FlatList
                data={pickedRoutes}
                renderItem={({ item }) => (
                  <RouteCard
                    item={item}
                    onPress={handleSelectSavedRoute}
                    onInspect={(route) => {
                      setIsRoutesOpen(false);
                      setInspectingRoute(route);
                    }}
                    onSaveBookmark={isAuthenticated ? persistRouteToAccount : undefined}
                    isBookmarked={isAuthenticated ? isRouteBookmarked(item) : false}
                    onEdit={handleOpenEditRoute}
                    onDelete={handleDeletePickedRoute}
                  />
                )}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.routesList}
                showsVerticalScrollIndicator={true}
                ListEmptyComponent={
                  <Text
                    style={{
                      textAlign: 'center',
                      color: colors.textSecondary,
                      paddingVertical: 14,
                      fontSize: 13,
                    }}
                  >
                    {t.map.noPickedRoutes}
                  </Text>
                }
              />
            </View>
          )}

          {isAuthenticated && isSavedOpen && (
            <View
              style={[
                styles.dropdownContainer,
                {
                  backgroundColor: isDark
                    ? 'rgba(15, 33, 24, 0.96)'
                    : 'rgba(245, 240, 225, 0.96)',
                },
              ]}
            >
              <Text style={styles.savedDropdownLabel}>{t.map.savedRoutes}</Text>
              {isLoadingSaved ? (
                <ActivityIndicator
                  size="small"
                  color={COLORS.buttonBrown}
                  style={{ paddingVertical: 14 }}
                />
              ) : (
                <FlatList
                  data={savedRoutes}
                  renderItem={({ item }) => (
                    <RouteCard
                      item={item}
                      onPress={handleSelectSavedRoute}
                      onInspect={(route) => {
                        setIsSavedOpen(false);
                        setInspectingRoute(route);
                      }}
                      onDelete={deleteBookmarkedRoute}
                    />
                  )}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={styles.routesList}
                  showsVerticalScrollIndicator={true}
                  ListEmptyComponent={
                    <Text
                      style={{
                        textAlign: 'center',
                        color: colors.textSecondary,
                        paddingVertical: 14,
                        fontSize: 13,
                      }}
                    >
                      {t.map.noSavedRoutes}
                    </Text>
                  }
                />
              )}
            </View>
          )}

          {customWaypoints.length > 0 && (
            <View style={[styles.customRouteBar, { backgroundColor: barBg }]}>
              <View style={styles.customRouteTopRow}>
                <TouchableOpacity
                  style={styles.customRouteHeaderLeft}
                  activeOpacity={0.75}
                  onPress={() =>
                    setInspectingRoute({
                      id: 'current-preview',
                      title: activeRouteTitle,
                      distance: routeStats ? `${routeStats.distance.toFixed(1)} ${t.map.km}` : '—',
                      duration: routeStats ? `${Math.round(routeStats.duration)} ${t.map.min}` : '—',
                      waypoints: customWaypoints,
                    })
                  }
                >
                  <Text
                    style={[styles.customRouteTitle, { color: barTitleColor }]}
                    numberOfLines={1}
                  >
                    {activeRouteTitle}
                  </Text>
                  <View style={styles.pointsPill}>
                    <Text style={styles.pointsPillText}>
                      {customWaypoints.length} {t.map.pointsShort}
                    </Text>
                  </View>
                  {routeStats && (
                    <Text style={[styles.customRouteSub, { color: barSubColor }]}>
                      {routeStats.distance.toFixed(1)} {t.map.km} • {Math.round(routeStats.duration)} {t.map.min}
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.infoIconBtn}
                  onPress={() =>
                    setInspectingRoute({
                      id: 'current-preview',
                      title: activeRouteTitle,
                      distance: routeStats ? `${routeStats.distance.toFixed(1)} ${t.map.km}` : '—',
                      duration: routeStats ? `${Math.round(routeStats.duration)} ${t.map.min}` : '—',
                      waypoints: customWaypoints,
                    })
                  }
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityLabel="Route scheme"
                >
                  <InfoBadgeIcon color={isDark ? '#D4AF37' : COLORS.buttonBrown} size={20} />
                </TouchableOpacity>
              </View>

              <View style={styles.customRouteBottomRow}>
                {customWaypoints.length >= 2 ? (
                  <TouchableOpacity
                    style={styles.optimalToggle}
                    activeOpacity={0.8}
                    onPress={() => setIsOptimalMode((prev) => !prev)}
                  >
                    <View
                      style={[
                        styles.customCheckbox,
                        isOptimalMode && styles.customCheckboxChecked,
                      ]}
                    >
                      {isOptimalMode && <View style={styles.customCheckboxDot} />}
                    </View>
                    <Text style={[styles.optimalToggleText, { color: barSubColor }]}>
                      {t.map.optimal}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.hintText, { color: barSubColor }]}>
                    {t.map.pickOneMore}
                  </Text>
                )}

                <View style={styles.routeActions}>
                  {isAuthenticated && (
                    <TouchableOpacity
                      style={[
                        styles.iconActionBtn,
                        isCurrentRouteBookmarked && styles.iconActionBtnActive,
                      ]}
                      onPress={handleSaveCurrentCustomToAccount}
                      disabled={isCurrentRouteBookmarked}
                      accessibilityLabel={t.map.savedRoutes}
                    >
                      <StarIcon
                        color={
                          isCurrentRouteBookmarked
                            ? '#D4AF37'
                            : isDark
                              ? '#E6DEC8'
                              : COLORS.buttonBrown
                        }
                        size={17}
                        filled={isCurrentRouteBookmarked}
                      />
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.selectBtn,
                      (!routeStats || isCurrentRouteSaved) && styles.selectBtnDisabled,
                    ]}
                    onPress={handleSaveCustomRoute}
                    disabled={!routeStats || isCurrentRouteSaved}
                  >
                    <Text style={styles.clearBtnText}>
                      {isCurrentRouteSaved ? t.map.selected : t.map.select}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.trashBtn}
                    onPress={clearCustomRoute}
                    accessibilityLabel="Clear route"
                  >
                    <TrashBinIcon color={isDark ? '#E09A92' : '#9E473E'} size={15} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </View>

      <EditRouteModal
        visible={Boolean(editingRoute)}
        title={editingTitle}
        onChangeTitle={setEditingTitle}
        onClose={() => setEditingRoute(null)}
        onConfirm={handleConfirmEditTitle}
      />

      <RouteSchemeModal
        route={inspectingRoute}
        onClose={() => setInspectingRoute(null)}
        onApplyRoute={(route) => {
          if (route.id !== 'current-preview') {
            if (route.isPreset) {
              handlePickSuggestedRoute(route);
            } else {
              handleSelectSavedRoute(route);
            }
          }
        }}
      />

      <MapFilterModal
        visible={isFilterOpen}
        activeFilterCount={activeFilterCount}
        onlySelectedOnMap={onlySelectedOnMap}
        availableCategories={availableCategories}
        selectedCategories={selectedCategories}
        onToggleOnlySelected={() => setOnlySelectedOnMap((prev) => !prev)}
        onToggleCategory={toggleCategoryFilter}
        onReset={resetFilters}
        onClose={() => setIsFilterOpen(false)}
      />

      <FooterNav
        navigation={navigation}
        rightTabLabel="SITES"
        rightTabTarget="Landmarks"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.backgroundPergament,
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  searchDropdown: {
    position: 'absolute',
    top: 6,
    left: 16,
    right: 16,
    maxHeight: 280,
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    borderRadius: 14,
    padding: 10,
    zIndex: 25,
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  searchDropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  searchDropdownTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.buttonBrown,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  closeSearchText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.buttonBrown,
  },
  mapContainer: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    borderRadius: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  mapImage: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
  },
  routesHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.buttonBrown,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(218, 165, 32, 0.6)',
    zIndex: 10,
    shadowColor: COLORS.buttonBrown,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.5,
    shadowRadius: 7,
    elevation: 10,
  },
  routesHeaderMainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  routesTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  arrowIcon: {
    position: 'absolute',
    right: 12,
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  bookmarkTabBtn: {
    width: 44,
    height: 44,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkTabBtnActive: {
    backgroundColor: 'rgba(19, 42, 30, 0.35)',
  },
  savedDropdownLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.buttonBrown,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  dropdownContainer: {
    position: 'absolute',
    top: 46,
    left: 0,
    right: 0,
    maxHeight: 290,
    backgroundColor: 'rgba(245, 240, 225, 0.96)',
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: COLORS.borderBronze,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    padding: 10,
    zIndex: 9,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 12,
  },
  routesList: {
    gap: 10,
  },
  loaderBadge: {
    position: 'absolute',
    top: 56,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 240, 225, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    gap: 8,
    elevation: 5,
  },
  loaderText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.buttonBrown,
  },
  customRouteBar: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    gap: 9,
  },
  customRouteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  customRouteHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  customRouteTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    maxWidth: '62%',
  },
  pointsPill: {
    backgroundColor: 'rgba(139, 90, 43, 0.2)',
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  pointsPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D4AF37',
  },
  customRouteSub: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  infoIconBtn: {
    paddingLeft: 8,
  },
  customRouteBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(139, 90, 43, 0.22)',
    paddingTop: 8,
  },
  optimalToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  customCheckbox: {
    width: 17,
    height: 17,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  customCheckboxChecked: {
    backgroundColor: COLORS.buttonBrown,
    borderColor: '#D4AF37',
  },
  customCheckboxDot: {
    width: 7,
    height: 7,
    borderRadius: 2,
    backgroundColor: '#F5F0E1',
  },
  optimalToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  routeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    backgroundColor: 'rgba(139, 90, 43, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionBtnActive: {
    borderColor: '#D4AF37',
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
  },
  selectBtn: {
    backgroundColor: COLORS.buttonBrown,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  selectBtnDisabled: {
    opacity: 0.55,
  },
  clearBtnText: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  trashBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(169, 68, 66, 0.55)',
    backgroundColor: 'rgba(169, 68, 66, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});