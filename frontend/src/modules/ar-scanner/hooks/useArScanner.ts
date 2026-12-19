import { useState, useEffect, useRef, useCallback } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import {
    Camera,
    useCameraDevice,
    useCameraPermission,
} from 'react-native-vision-camera';
import { Landmark } from '../../landmarks/components/LandmarkCard';
import {
    matchLandmarkByPhoto,
    RecognizedLandmark,
} from '../api/recognitionApi';
import { useLanguage } from '../../../shared/context/LanguageContext';

const LVIV_FALLBACK_COORDS = {
    latitude: 49.8412,
    longitude: 24.0308,
    accuracy: 600,
};

function isWithinLviv(lat: number, lng: number): boolean {
    const dLat = Math.abs(lat - LVIV_FALLBACK_COORDS.latitude);
    const dLng = Math.abs(lng - LVIV_FALLBACK_COORDS.longitude);
    return dLat < 0.25 && dLng < 0.35;
}

export function useArScanner(navigation?: any, isOverlayOpen?: boolean) {
    const [landmark, setLandmark] = useState<Landmark | null>(null);
    const [scanning, setScanning] = useState(false);
    const [liveFrameStatus, setLiveFrameStatus] = useState('Ініціалізація камери...');
    const [confidenceBadge, setConfidenceBadge] = useState<string | null>(null);
    const [isScreenFocused, setIsScreenFocused] = useState(true);
    const [appActive, setAppActive] = useState(AppState.currentState === 'active');
    const [isCameraReady, setIsCameraReady] = useState(false);

    const { language } = useLanguage();
    // A ref keeps the scan loop stable when the language changes.
    const languageRef = useRef(language);
    languageRef.current = language;

    const cameraRef = useRef<Camera>(null);
    const coordsRef = useRef(LVIV_FALLBACK_COORDS);
    const isScanningRef = useRef(false);
    const isOpenRef = useRef(false);
    const missCountRef = useRef(0);

    isOpenRef.current = Boolean(isOverlayOpen);

    const { hasPermission, requestPermission } = useCameraPermission();
    const device = useCameraDevice('back');

    const isCameraActive = Boolean(hasPermission && device && isScreenFocused && appActive);

    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            setAppActive(state === 'active');
        });
        return () => sub.remove();
    }, []);

    useEffect(() => {
        if (!navigation?.addListener) return;
        const unsubFocus = navigation.addListener('focus', () => setIsScreenFocused(true));
        const unsubBlur = navigation.addListener('blur', () => setIsScreenFocused(false));
        return () => {
            if (typeof unsubFocus === 'function') unsubFocus();
            if (typeof unsubBlur === 'function') unsubBlur();
        };
    }, [navigation]);

    useEffect(() => {
        if (!device) {
            setIsCameraReady(false);
        }
    }, [device]);

    useEffect(() => {
        if (!hasPermission) {
            requestPermission();
        }

        const initLocation = async () => {
            try {
                if (Platform.OS === 'android') {
                    const granted = await PermissionsAndroid.request(
                        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
                    );
                    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
                        return;
                    }
                }

                const geo = (globalThis as any).navigator?.geolocation;
                if (geo?.getCurrentPosition) {
                    geo.getCurrentPosition(
                        (pos: any) => {
                            const { latitude, longitude, accuracy } = pos.coords;
                            if (isWithinLviv(latitude, longitude)) {
                                coordsRef.current = {
                                    latitude,
                                    longitude,
                                    accuracy: accuracy || 20,
                                };
                            }
                        },
                        () => { },
                        { enableHighAccuracy: false, timeout: 4000, maximumAge: 30000 }
                    );
                }
            } catch { }
        };

        initLocation();
    }, [hasPermission, requestPermission]);

    const runRecognitionFrame = useCallback(
        async (manual = false, onManualMatch?: () => void) => {
            if (
                isScanningRef.current ||
                !cameraRef.current ||
                !isCameraActive ||
                !isCameraReady
            ) {
                return;
            }
            if (!manual && isOpenRef.current) return;

            try {
                isScanningRef.current = true;
                if (manual) {
                    setScanning(true);
                }

                const photo = await cameraRef.current.takePhoto({
                    flash: 'off',
                });

                if (!isCameraActive) return;

                const rawResult: any = await matchLandmarkByPhoto({
                    photoUri: photo.path,
                    latitude: coordsRef.current.latitude,
                    longitude: coordsRef.current.longitude,
                    gpsAccuracyMeters: coordsRef.current.accuracy,
                    lang: languageRef.current,
                });

                const resolvedLandmark: RecognizedLandmark | null =
                    rawResult?.matchedLandmark ?? rawResult?.landmark ?? null;
                const rawScore: number =
                    rawResult?.bestMatch?.score ?? rawResult?.confidence ?? 0;
                const pct = Math.round(rawScore * 100);

                if (
                    (rawResult?.status === 'MATCHED' || rawResult?.status === 'UNCERTAIN') &&
                    resolvedLandmark
                ) {
                    missCountRef.current = 0;
                    setLandmark(resolvedLandmark as Landmark);
                    setConfidenceBadge(rawResult.status === 'MATCHED' ? `${pct}%` : `~${pct}%`);
                    setLiveFrameStatus(`Знайдено: ${resolvedLandmark.name} (${pct}%)`);
                    if (manual) {
                        onManualMatch?.();
                    }
                } else {
                    missCountRef.current += 1;
                    setLiveFrameStatus('Наведіть камеру на пам’ятку');
                    if (manual || missCountRef.current >= 2) {
                        setLandmark(null);
                        setConfidenceBadge(null);
                    }
                }
            } catch (err: any) {
                const msg = String(err?.message || err);
                if (msg.includes('Camera is closed') || msg.includes('capture request')) {
                    return;
                }
                console.warn('[AR Debug] Error:', msg);
                setLiveFrameStatus('Немає зв’язку з сервером');
            } finally {
                isScanningRef.current = false;
                if (manual) {
                    setScanning(false);
                }
            }
        },
        [isCameraActive, isCameraReady]
    );

    useEffect(() => {
        if (!isCameraActive || !isCameraReady) return;

        setLiveFrameStatus('Наведіть камеру на пам’ятку');

        const initialDelay = setTimeout(() => {
            runRecognitionFrame(false);
        }, 600);

        const timer = setInterval(() => {
            runRecognitionFrame(false);
        }, 2500);

        return () => {
            clearTimeout(initialDelay);
            clearInterval(timer);
        };
    }, [isCameraActive, isCameraReady, runRecognitionFrame]);

    return {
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
    };
}