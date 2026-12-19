import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Platform,
  Animated,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Camera } from 'react-native-vision-camera';
import { FooterNav } from '../../../shared/components/layout/FooterNav';
import { COLORS } from '../../../shared/constants/theme';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { RecognizedLandmark } from '../api/recognitionApi';
import { useArScanner } from '../hooks/useArScanner';
import { CornerArcOverlay } from '../components/CornerArcOverlay';

interface ARScannerScreenProps {
  navigation?: any;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const TOP_BAR_HEIGHT = Platform.OS === 'ios' ? 44 : 32;

const SymmetricChurchIcon: React.FC = () => (
  <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2.5V6.5M10.2 4.3H13.8"
      stroke="#FFFFFF"
      strokeWidth={1.9}
      strokeLinecap="round"
    />
    <Path
      d="M7.5 11.5C7.5 8.8 9.5 6.8 12 6.8C14.5 6.8 16.5 8.8 16.5 11.5H7.5Z"
      fill="#FFFFFF"
    />
    <Rect x={5.5} y={12.3} width={13} height={8.2} rx={1.2} fill="#FFFFFF" />
    <Path
      d="M10.1 20.5V16.7C10.1 15.65 10.95 14.8 12 14.8C13.05 14.8 13.9 15.65 13.9 16.7V20.5H10.1Z"
      fill={COLORS.primaryGreen}
    />
  </Svg>
);

export const ARScannerScreen: React.FC<ARScannerScreenProps> = ({ navigation }) => {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);

  const {
    cameraRef,
    device,
    hasPermission,
    isCameraActive,
    setIsCameraReady,
    landmark,
    scanning,
    liveFrameStatus,
    setLiveFrameStatus,
    confidenceBadge,
  } = useArScanner(navigation, isOpen);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const swipeOffset = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const pinScaleAnim = useRef(new Animated.Value(0)).current;
  const landmarkRef = useRef<RecognizedLandmark | null>(null);
  landmarkRef.current = landmark;

  const BUTTON_X = SCREEN_WIDTH * 0.5;
  const BUTTON_Y = SCREEN_HEIGHT * 0.52;

  useEffect(() => {
    Animated.spring(pinScaleAnim, {
      toValue: landmark ? 1 : 0,
      friction: 6,
      tension: 90,
      useNativeDriver: true,
    }).start();
  }, [landmark, pinScaleAnim]);

  const openOverlay = useCallback(() => {
    swipeOffset.setValue({ x: 0, y: 0 });
    setIsOpen(true);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim, swipeOffset]);

  const closeOverlay = useCallback(() => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      swipeOffset.setValue({ x: 0, y: 0 });
      setIsOpen(false);
    });
  }, [fadeAnim, swipeOffset]);

  const toggleOverlay = () => {
    if (!landmark) return;
    if (isOpen) {
      closeOverlay();
    } else {
      openOverlay();
    }
  };

  const openLandmarkDetails = useCallback(() => {
    const current = landmarkRef.current;
    if (!current) return;

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(swipeOffset, {
        toValue: { x: -45, y: 20 },
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setIsOpen(false);
      swipeOffset.setValue({ x: 0, y: 0 });
      navigation?.navigate('AIGuide', {
        landmarkId: String(current.id),
        landmarkName: current.name,
        initialContext: current.fullDescription || current.description,
        imageUri: current.photoUrl || undefined,
      });
    });
  }, [fadeAnim, swipeOffset, navigation]);

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="light-content"
        {...(Platform.OS === 'android' ? { backgroundColor: COLORS.primaryGreen } : {})}
      />

      <View style={styles.videoContainer}>
        {hasPermission && device ? (
          <Camera
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            device={device}
            isActive={isCameraActive}
            photo={true}
            onInitialized={() => setIsCameraReady(true)}
            onStarted={() => setIsCameraReady(true)}
            onError={(e) => setLiveFrameStatus(`${t.ar.cameraPrefix} ${e.message}`)}
          />
        ) : (
          <View style={styles.cameraFallback}>
            <Text style={styles.cameraFallbackText}>
              {!hasPermission ? t.ar.waitingPermission : t.ar.cameraUnavailable}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.topHeaderBar} />

      <View style={styles.liveBadge} pointerEvents="none">
        <View
          style={[
            styles.liveDot,
            landmark ? styles.liveDotMatched : styles.liveDotScanning,
          ]}
        />
        <Text style={styles.liveBadgeText} numberOfLines={1}>
          {liveFrameStatus}
        </Text>
      </View>

      {!landmark && (
        <View
          pointerEvents="none"
          style={[
            styles.reticleRing,
            { left: BUTTON_X - 24, top: BUTTON_Y - 24 },
          ]}
        />
      )}

      {isOpen && (
        <TouchableOpacity
          style={styles.dismissArea}
          activeOpacity={1}
          onPress={closeOverlay}
        />
      )}

      {isOpen && landmark && (
        <CornerArcOverlay
          landmark={landmark}
          confidenceBadge={confidenceBadge}
          topOffset={TOP_BAR_HEIGHT}
          fadeAnim={fadeAnim}
          swipeOffset={swipeOffset}
          onOpenDetails={openLandmarkDetails}
        />
      )}

      {landmark && (
        <Animated.View
          style={[
            styles.markerContainer,
            {
              left: BUTTON_X - 19,
              top: BUTTON_Y - 19,
              transform: [{ scale: pinScaleAnim }],
            },
          ]}
        >
          <TouchableOpacity
            onPress={toggleOverlay}
            activeOpacity={0.8}
            style={[
              styles.pinButton,
              isOpen && styles.pinButtonActive,
            ]}
          >
            {scanning ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <SymmetricChurchIcon />
            )}
          </TouchableOpacity>
        </Animated.View>
      )}

      <View style={styles.footerWrapper}>
        <FooterNav
          navigation={navigation}
          leftTabLabel="SITES"
          leftTabTarget="Landmarks"
          rightTabLabel="MAP"
          rightTabTarget="Map"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  videoContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  cameraFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#111',
  },
  cameraFallbackText: {
    color: '#EFE3C3',
    fontSize: 14,
  },
  topHeaderBar: {
    height: TOP_BAR_HEIGHT,
    backgroundColor: COLORS.primaryGreen,
    width: '100%',
    zIndex: 10,
  },
  liveBadge: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 34,
    left: 14,
    right: 14,
    zIndex: 25,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(20, 35, 27, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 227, 195, 0.35)',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  liveDotMatched: {
    backgroundColor: '#4ADE80',
  },
  liveDotScanning: {
    backgroundColor: '#FBBF24',
  },
  liveBadgeText: {
    color: '#EFE3C3',
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  reticleRing: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.2,
    borderColor: 'rgba(239, 227, 195, 0.45)',
    borderStyle: 'dashed',
    zIndex: 20,
  },
  dismissArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 15,
  },
  markerContainer: {
    position: 'absolute',
    zIndex: 35,
  },
  pinButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primaryGreen,
    borderWidth: 1.8,
    borderColor: '#EFE3C3',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  pinButtonActive: {
    borderColor: '#FFFFFF',
    backgroundColor: '#1E3328',
    transform: [{ scale: 1.08 }],
  },
  footerWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 40,
  },
});