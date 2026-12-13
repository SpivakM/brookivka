import React, { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL } from '../../../shared/constants/apiConfig';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  StatusBar,
  Platform,
  TouchableOpacity,
  PermissionsAndroid,
  Alert,
  ActivityIndicator,
  Keyboard,
  Modal,
  TextInput,
  Image,
  ScrollView,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import polyline from '@mapbox/polyline';

import { HeaderWithFilter } from '../../../shared/components/HeaderWithFilter';
import { FooterNav } from '../../../shared/components/FooterNav';
import { RouteCard, RouteItem } from '../components/RouteCard';
import {
  StarIcon,
  InfoBadgeIcon,
  TrashBinIcon,
  MapPinIcon,
} from '../components/MapIcons';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useAuth } from '../../../shared/context/AuthContext';
import { useRoutes } from '../../../shared/context/RoutesContext';
import { API_CONFIG } from '../../../config/api.config';

export interface BackendLandmark {
  id: number;
  name: string;
  description: string;
  fullDescription?: string;
  architectureStyle?: string;
  buildYear?: number;
  photoUrl?: string;
  category?: string;
  latitude: number;
  longitude: number;
}

interface Coordinate {
  latitude: number;
  longitude: number;
}

const LVIV_INITIAL_REGION = {
  latitude: 49.842957,
  longitude: 24.031111,
  latitudeDelta: 0.015,
  longitudeDelta: 0.015,
};

const BACKEND_URL = API_BASE_URL;

const estimateWalkStats = (points: BackendLandmark[]) => {
  if (points.length < 2) return { distance: '0.5 км', duration: '10 хв' };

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
    distance: `${totalKm.toFixed(1)} км`,
    duration: `${minutes} хв`,
  };
};

const buildPresetRoutes = (allLandmarks: BackendLandmark[]): RouteItem[] => {
  if (allLandmarks.length < 2) return [];

  const presets: RouteItem[] = [];

  const classicWaypoints = allLandmarks.slice(0, Math.min(4, allLandmarks.length));
  if (classicWaypoints.length >= 2) {
    const stats = estimateWalkStats(classicWaypoints);
    presets.push({
      id: 'preset-classic',
      title: 'Класична прогулянка Львовом',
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
      title: 'Архітектурна спадщина',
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
      title: 'Швидке знайомство з містом',
      distance: stats.distance,
      duration: stats.duration,
      rating: '4.8',
      waypoints: shortWaypoints,
      isPreset: true,
    });
  }

  return presets;
};

interface MapScreenProps {
  navigation?: any;
}

export const MapScreen: React.FC<MapScreenProps> = ({ navigation }) => {
  const { colors, themeMode } = useTheme();
  const isDark = themeMode === 'dark';
  const { token, user } = useAuth();
  const isAuthenticated = Boolean(user && token);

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

  const [landmarks, setLandmarks] = useState<BackendLandmark[]>([]);
  const [isLoadingLandmarks, setIsLoadingLandmarks] = useState(false);
  const [userLocation, setUserLocation] = useState<Coordinate | null>(null);

  const [routeStats, setRouteStats] = useState<{ distance: number; duration: number } | null>(null);
  const [routeCoordinates, setRouteCoordinates] = useState<Coordinate[]>([]);
  const [savedRoutes, setSavedRoutes] = useState<RouteItem[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);

  const [editingRoute, setEditingRoute] = useState<RouteItem | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [inspectingRoute, setInspectingRoute] = useState<RouteItem | null>(null);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [onlySelectedOnMap, setOnlySelectedOnMap] = useState(false);

  const mapRef = useRef<MapView>(null);

  const fetchSavedRoutes = useCallback(async () => {
    if (!token) {
      setSavedRoutes([]);
      setIsSavedOpen(false);
      return;
    }

    try {
      setIsLoadingSaved(true);
      const response = await fetch(`${BACKEND_URL}/api/routes/saved`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        return;
      }
      const data: RouteItem[] = await response.json();
      setSavedRoutes(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Не вдалося завантажити збережені маршрути:', error);
    } finally {
      setIsLoadingSaved(false);
    }
  }, [token]);

  useEffect(() => {
    fetchSavedRoutes();
  }, [fetchSavedRoutes]);

  const extractLandmarkTags = (item: BackendLandmark): string[] => {
    const rawValues = [item.category, item.architectureStyle].filter(Boolean) as string[];
    const tags: string[] = [];

    rawValues.forEach((raw) => {
      raw
        .split(/[/,;]+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((cleanTag) => {
          if (!tags.includes(cleanTag)) {
            tags.push(cleanTag);
          }
        });
    });

    return tags;
  };

  const availableCategories = React.useMemo(() => {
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

  const suggestedRoutes = React.useMemo(() => {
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
          const wpTags = extractLandmarkTags(wp);
          return selectedCategories.some((cat) => wpTags.includes(cat));
        });

      return matchesSearch && matchesCategory;
    });
  }, [landmarks, searchQuery, selectedCategories]);

  const fetchNearbyLandmarks = async (lat: number, lng: number, radius = 3000) => {
    try {
      setIsLoadingLandmarks(true);
      const response = await fetch(
        `${BACKEND_URL}/api/landmarks/nearby?lat=${lat}&lng=${lng}&radius=${radius}`
      );
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data: BackendLandmark[] = await response.json();
      setLandmarks(data);
    } catch (error) {
      console.error('Не вдалося завантажити пам’ятки:', error);
    } finally {
      setIsLoadingLandmarks(false);
    }
  };

  useEffect(() => {
    const initLocationAndData = async () => {
      if (Platform.OS === 'android') {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
      }
      fetchNearbyLandmarks(LVIV_INITIAL_REGION.latitude, LVIV_INITIAL_REGION.longitude, 3000);
    };

    initLocationAndData();
  }, []);

  useEffect(() => {
    const fetchWalkingRoute = async () => {
      if (customWaypoints.length === 0) {
        setRouteCoordinates([]);
        setRouteStats(null);
        return;
      }

      const origin = userLocation || {
        latitude: customWaypoints[0].latitude,
        longitude: customWaypoints[0].longitude,
      };

      const destinationPoint = customWaypoints[customWaypoints.length - 1];
      const destination = {
        latitude: destinationPoint.latitude,
        longitude: destinationPoint.longitude,
      };

      const intermediatesList = userLocation
        ? customWaypoints.slice(0, -1)
        : customWaypoints.slice(1, -1);

      if (
        origin.latitude === destination.latitude &&
        origin.longitude === destination.longitude &&
        intermediatesList.length === 0
      ) {
        setRouteCoordinates([]);
        setRouteStats(null);
        return;
      }

      try {
        const requestBody: any = {
          origin: {
            location: {
              latLng: { latitude: origin.latitude, longitude: origin.longitude },
            },
          },
          destination: {
            location: {
              latLng: { latitude: destination.latitude, longitude: destination.longitude },
            },
          },
          travelMode: 'WALK',
          computeAlternativeRoutes: false,
        };

        if (intermediatesList.length > 0) {
          requestBody.intermediates = intermediatesList.map((wp) => ({
            location: {
              latLng: { latitude: wp.latitude, longitude: wp.longitude },
            },
          }));
          requestBody.optimizeWaypointOrder = isOptimalMode;
        }

        const response = await fetch(
          'https://routes.googleapis.com/directions/v2:computeRoutes',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': API_CONFIG.googleMapsApiKey,
              'X-Goog-FieldMask':
                'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.optimizedIntermediateWaypointIndex',
            },
            body: JSON.stringify(requestBody),
          }
        );

        const data = await response.json();

        if (!response.ok || !data.routes || data.routes.length === 0) {
          const errMsg = data.error?.message || 'Не вдалося побудувати пішохідний маршрут';
          throw new Error(errMsg);
        }

        const route = data.routes[0];
        const encodedPolyline = route.polyline.encodedPolyline;

        const decodedPoints = polyline.decode(encodedPolyline).map(([lat, lng]) => ({
          latitude: lat,
          longitude: lng,
        }));

        setRouteCoordinates(decodedPoints);

        const distanceKm = (route.distanceMeters || 0) / 1000;
        const durationSeconds = parseInt((route.duration || '0s').replace('s', ''), 10);
        const durationMinutes = Math.round(durationSeconds / 60);

        setRouteStats({
          distance: distanceKm,
          duration: durationMinutes,
        });

        if (decodedPoints.length > 0) {
          mapRef.current?.fitToCoordinates(decodedPoints, {
            edgePadding: { top: 80, right: 40, bottom: 145, left: 40 },
            animated: true,
          });
        }
      } catch (error: any) {
        console.error('Routes API error:', error);
        Alert.alert('Помилка маршруту', error.message || 'Не вдалося прокласти маршрут');
      }
    };

    fetchWalkingRoute();
  }, [customWaypoints, userLocation, isOptimalMode]);

  const toggleWaypoint = (landmark: BackendLandmark) => {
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
    setRouteStats(null);
    setRouteCoordinates([]);
  };

  const isSameWaypoints = (a?: BackendLandmark[], b?: BackendLandmark[]) => {
    if (!a || !b || a.length !== b.length) return false;
    return a.every((wp, index) => wp.id === b[index].id);
  };

  const matchedPickedRoute = React.useMemo(
    () =>
      customWaypoints.length > 0
        ? pickedRoutes.find((r) => isSameWaypoints(r.waypoints, customWaypoints))
        : undefined,
    [pickedRoutes, customWaypoints]
  );

  const matchedSavedRoute = React.useMemo(
    () =>
      customWaypoints.length > 0
        ? savedRoutes.find((r) => isSameWaypoints(r.waypoints, customWaypoints))
        : undefined,
    [savedRoutes, customWaypoints]
  );

  const isCurrentRouteSaved = Boolean(matchedPickedRoute);
  const isCurrentRouteBookmarked = Boolean(matchedSavedRoute);

  // Динамічний заголовок нижньої панелі замість статичного «Мій маршрут»
  const activeRouteTitle = React.useMemo(() => {
    if (customWaypoints.length === 0) return '';
    if (matchedSavedRoute) return matchedSavedRoute.title;
    if (matchedPickedRoute) return matchedPickedRoute.title;
    if (customWaypoints.length === 1) return customWaypoints[0].name;
    return `${customWaypoints[0].name} → ${customWaypoints[customWaypoints.length - 1].name}`;
  }, [customWaypoints, matchedSavedRoute, matchedPickedRoute]);

  const isRouteBookmarked = useCallback(
    (route: RouteItem) => savedRoutes.some((saved) => saved.id === route.id),
    [savedRoutes]
  );

  const persistRouteToAccount = async (routeToSave: RouteItem) => {
    if (!token) return;

    try {
      const response = await fetch(`${BACKEND_URL}/api/routes/saved`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: routeToSave.id,
          title: routeToSave.title,
          distance: routeToSave.distance,
          duration: routeToSave.duration,
          rating: routeToSave.rating,
          isPreset: Boolean(routeToSave.isPreset),
          waypoints: routeToSave.waypoints || [],
        }),
      });

      if (!response.ok) {
        throw new Error('Не вдалося зберегти маршрут в акаунт');
      }

      const savedItem: RouteItem = await response.json();
      setSavedRoutes((prev) => {
        const filtered = prev.filter((r) => r.id !== savedItem.id);
        return [savedItem, ...filtered];
      });
    } catch (error: any) {
      Alert.alert('Помилка збереження', error.message || 'Спробуйте ще раз');
    }
  };

  const handleDeleteBookmarkedRoute = async (routeId: string) => {
    setSavedRoutes((prev) => prev.filter((r) => r.id !== routeId));
    if (!token) return;

    try {
      await fetch(`${BACKEND_URL}/api/routes/saved/${encodeURIComponent(routeId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (error) {
      console.error('Помилка видалення збереженого маршруту:', error);
    }
  };

  const getNextRouteNumber = (routes: RouteItem[]) => {
    let maxNumber = 0;

    routes.forEach((r) => {
      const match = r.title.trim().match(/^Маршрут №(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNumber) {
          maxNumber = num;
        }
      }
    });

    return maxNumber + 1;
  };

  const handleSaveCustomRoute = () => {
    if (customWaypoints.length === 0 || isCurrentRouteSaved) return;

    const distanceStr = routeStats ? `${routeStats.distance.toFixed(1)} км` : '—';
    const durationStr = routeStats ? `${Math.round(routeStats.duration)} хв` : '—';

    setPickedRoutes((prev) => {
      const nextNum = getNextRouteNumber(prev);
      const newRoute: RouteItem = {
        id: `custom-${Date.now()}`,
        title: `Маршрут №${nextNum}`,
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

    const distanceStr = routeStats ? `${routeStats.distance.toFixed(1)} км` : '—';
    const durationStr = routeStats ? `${Math.round(routeStats.duration)} хв` : '—';
    const nextNum = getNextRouteNumber([...savedRoutes, ...pickedRoutes]);

    const routeToSave: RouteItem = {
      id: matchedPickedRoute ? matchedPickedRoute.id : `saved-${Date.now()}`,
      title: matchedPickedRoute ? matchedPickedRoute.title : `Маршрут №${nextNum}`,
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

  const handleDeleteSavedRoute = (id: string) => {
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
        placeholder="Search sites, routes, or areas..."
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
              <Text style={styles.searchDropdownTitle}>Рекомендовані маршрути</Text>
              <TouchableOpacity
                onPress={() => {
                  setIsSearchOpen(false);
                  Keyboard.dismiss();
                }}
              >
                <Text style={styles.closeSearchText}>✕ Закрити</Text>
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
              <Text style={styles.loaderText}>Завантаження пам'яток...</Text>
            </View>
          )}

          {/* Верхня панель PICKED ROUTES із золотою зіркою збережених */}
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
              <Text style={styles.routesTitle}>PICKED ROUTES</Text>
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
                accessibilityLabel="Збережені маршрути"
              >
                <StarIcon
                  color={isSavedOpen ? '#D4AF37' : '#F5F0E1'}
                  size={18}
                  filled={isSavedOpen || savedRoutes.length > 0}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* Випадаючий список PICKED ROUTES */}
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
                    onDelete={handleDeleteSavedRoute}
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
                    Маршрутів ще не обрано!
                  </Text>
                }
              />
            </View>
          )}

          {/* Випадаючий список збережених маршрутів акаунту */}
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
              <Text style={styles.savedDropdownLabel}>Збережені маршрути</Text>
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
                      onDelete={handleDeleteBookmarkedRoute}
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
                      Збережених маршрутів ще немає!
                    </Text>
                  }
                />
              )}
            </View>
          )}

          {/* Компактна дворядкова панель керування активним маршрутом із динамічною назвою */}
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
                      distance: routeStats ? `${routeStats.distance.toFixed(1)} км` : '—',
                      duration: routeStats ? `${Math.round(routeStats.duration)} хв` : '—',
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
                    <Text style={styles.pointsPillText}>{customWaypoints.length} т.</Text>
                  </View>
                  {routeStats && (
                    <Text style={[styles.customRouteSub, { color: barSubColor }]}>
                      {routeStats.distance.toFixed(1)} км • {Math.round(routeStats.duration)} хв
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.infoIconBtn}
                  onPress={() =>
                    setInspectingRoute({
                      id: 'current-preview',
                      title: activeRouteTitle,
                      distance: routeStats ? `${routeStats.distance.toFixed(1)} км` : '—',
                      duration: routeStats ? `${Math.round(routeStats.duration)} хв` : '—',
                      waypoints: customWaypoints,
                    })
                  }
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityLabel="Схема поточного маршруту"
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
                      Оптимальний
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.hintText, { color: barSubColor }]}>
                    Оберіть ще локацію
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
                      accessibilityLabel="Зберегти в акаунт"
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
                      {isCurrentRouteSaved ? 'Обрано' : 'Обрати'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.trashBtn}
                    onPress={clearCustomRoute}
                    accessibilityLabel="Очистити маршрут"
                  >
                    <TrashBinIcon color={isDark ? '#E09A92' : '#9E473E'} size={15} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Модальне вікно редагування назви маршруту */}
      <Modal
        visible={Boolean(editingRoute)}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditingRoute(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: isDark ? colors.card : COLORS.backgroundPergament,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Назва маршруту
            </Text>
            <TextInput
              style={[
                styles.modalInput,
                {
                  color: colors.textPrimary,
                  borderColor: COLORS.borderBronze,
                },
              ]}
              value={editingTitle}
              onChangeText={setEditingTitle}
              placeholder="Введіть назву маршруту..."
              placeholderTextColor={COLORS.borderBronze}
              autoFocus={true}
              selectTextOnFocus={true}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditingRoute(null)}
              >
                <Text style={styles.modalCancelText}>Скасувати</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleConfirmEditTitle}
              >
                <Text style={styles.modalSaveText}>Зберегти</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Модальне вікно міні-схеми маршруту */}
      <Modal
        visible={Boolean(inspectingRoute)}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setInspectingRoute(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.schemeModalCard,
              {
                backgroundColor: isDark ? colors.card : COLORS.backgroundPergament,
              },
            ]}
          >
            <View style={styles.schemeHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[styles.schemeTitle, { color: colors.textPrimary }]} numberOfLines={2}>
                  {inspectingRoute?.title}
                </Text>
                <Text style={styles.schemeSubtitle}>
                  {inspectingRoute?.distance} • {inspectingRoute?.duration} •{' '}
                  {inspectingRoute?.waypoints?.length || 0} локацій
                </Text>
              </View>
              <TouchableOpacity
                style={styles.schemeCloseBtn}
                onPress={() => setInspectingRoute(null)}
              >
                <Text style={styles.schemeCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.schemeScroll}
              showsVerticalScrollIndicator={true}
              contentContainerStyle={styles.schemeListContent}
            >
              {inspectingRoute?.waypoints?.map((wp, index, arr) => {
                const isLast = index === arr.length - 1;
                return (
                  <View key={`${wp.id}-${index}`} style={styles.stepRow}>
                    <View style={styles.stepTimelineCol}>
                      <View style={styles.stepCircle}>
                        <Text style={styles.stepCircleText}>{index + 1}</Text>
                      </View>
                      {!isLast && <View style={styles.stepConnectorLine} />}
                    </View>

                    <View
                      style={[
                        styles.stepCard,
                        {
                          backgroundColor: isDark
                            ? 'rgba(255, 255, 255, 0.05)'
                            : 'rgba(139, 90, 43, 0.08)',
                        },
                      ]}
                    >
                      {wp.photoUrl ? (
                        <Image source={{ uri: wp.photoUrl }} style={styles.stepThumb} />
                      ) : (
                        <View style={[styles.stepThumb, styles.stepThumbFallback]}>
                          <MapPinIcon
                            accentColor={COLORS.buttonBrown}
                            innerColor="#E5DEC9"
                          />
                        </View>
                      )}

                      <View style={styles.stepInfo}>
                        <Text style={[styles.stepName, { color: colors.textPrimary }]}>
                          {wp.name}
                        </Text>
                        {(wp.buildYear || wp.architectureStyle) && (
                          <Text style={[styles.stepMeta, { color: colors.textSecondary }]}>
                            {[wp.architectureStyle, wp.buildYear ? `${wp.buildYear} р.` : null]
                              .filter(Boolean)
                              .join(' • ')}
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.schemeApplyBtn}
              onPress={() => {
                if (inspectingRoute && inspectingRoute.id !== 'current-preview') {
                  if (inspectingRoute.isPreset) {
                    handlePickSuggestedRoute(inspectingRoute);
                  } else {
                    handleSelectSavedRoute(inspectingRoute);
                  }
                }
                setInspectingRoute(null);
              }}
            >
              <Text style={styles.schemeApplyText}>Показати на карті</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Модальне вікно фільтрації */}
      <Modal
        visible={isFilterOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsFilterOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: isDark ? colors.card : COLORS.backgroundPergament,
              },
            ]}
          >
            <View style={styles.filterHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary, marginBottom: 0 }]}>
                Фільтр локацій
              </Text>
              {activeFilterCount > 0 && (
                <TouchableOpacity onPress={resetFilters}>
                  <Text style={styles.resetFilterText}>Скинути все</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[
                styles.filterToggleRow,
                onlySelectedOnMap && styles.filterToggleRowActive,
              ]}
              onPress={() => setOnlySelectedOnMap((prev) => !prev)}
            >
              <View style={styles.filterToggleInner}>
                <View
                  style={[
                    styles.customCheckbox,
                    onlySelectedOnMap && styles.customCheckboxChecked,
                  ]}
                >
                  {onlySelectedOnMap && <View style={styles.customCheckboxDot} />}
                </View>
                <Text style={[styles.filterToggleText, { color: colors.textPrimary }]}>
                  Показувати на карті лише точки мого маршруту
                </Text>
              </View>
            </TouchableOpacity>

            {availableCategories.length > 0 && (
              <>
                <Text style={[styles.filterSectionLabel, { color: colors.textSecondary }]}>
                  Категорії та стилі:
                </Text>
                <View style={styles.chipsWrap}>
                  {availableCategories.map((cat) => {
                    const isActive = selectedCategories.includes(cat);
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.filterChip, isActive && styles.filterChipActive]}
                        onPress={() => toggleCategoryFilter(cat)}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            isActive && styles.filterChipTextActive,
                          ]}
                        >
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            <View style={[styles.modalButtons, { marginTop: 16 }]}>
              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={() => setIsFilterOpen(false)}
              >
                <Text style={styles.modalSaveText}>Застосувати</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    padding: 18,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 14,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
  },
  modalCancelText: {
    color: COLORS.buttonBrown,
    fontWeight: '700',
    fontSize: 13,
  },
  modalSaveBtn: {
    backgroundColor: COLORS.buttonBrown,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  modalSaveText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 13,
  },
  schemeModalCard: {
    width: '100%',
    maxHeight: '80%',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.borderBronze,
    padding: 16,
  },
  schemeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(139, 90, 43, 0.25)',
    paddingBottom: 10,
    marginBottom: 12,
  },
  schemeTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  schemeSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.buttonBrown,
    marginTop: 3,
  },
  schemeCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(139, 90, 43, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  schemeCloseText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.buttonBrown,
  },
  schemeScroll: {
    maxHeight: 380,
  },
  schemeListContent: {
    paddingVertical: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  stepTimelineCol: {
    width: 32,
    alignItems: 'center',
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.buttonBrown,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  stepCircleText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },
  stepConnectorLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#FF9800',
    marginVertical: 2,
  },
  stepCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(139, 90, 43, 0.35)',
    borderRadius: 12,
    padding: 8,
    marginLeft: 8,
    marginBottom: 10,
  },
  stepThumb: {
    width: 54,
    height: 54,
    borderRadius: 8,
    backgroundColor: '#E5DEC9',
  },
  stepThumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepInfo: {
    flex: 1,
    marginLeft: 10,
  },
  stepName: {
    fontSize: 14,
    fontWeight: '700',
  },
  stepMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  schemeApplyBtn: {
    marginTop: 12,
    backgroundColor: COLORS.buttonBrown,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  schemeApplyText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  filterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  resetFilterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#A94442',
  },
  filterToggleRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
    marginBottom: 14,
  },
  filterToggleRowActive: {
    backgroundColor: 'rgba(139, 90, 43, 0.14)',
  },
  filterToggleInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  filterToggleText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  filterSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderBronze,
  },
  filterChipActive: {
    backgroundColor: COLORS.buttonBrown,
    borderColor: COLORS.buttonBrown,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.buttonBrown,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },
});