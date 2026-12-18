import React from 'react';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Image,
    StyleSheet,
} from 'react-native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { RouteItem } from '../types/route.types';
import { LandmarkWithMeta } from '../utils/routeCalculations';
import { MapPinIcon } from './MapIcons';

interface RouteSchemeModalProps {
    route: RouteItem | null;
    onClose: () => void;
    onApplyRoute: (route: RouteItem) => void;
}

export const RouteSchemeModal: React.FC<RouteSchemeModalProps> = ({
    route,
    onClose,
    onApplyRoute,
}) => {
    const { colors, themeMode } = useTheme();
    const isDark = themeMode === 'dark';

    const waypoints = (route?.waypoints || []) as LandmarkWithMeta[];

    return (
        <Modal
            visible={Boolean(route)}
            transparent={true}
            animationType="slide"
            onRequestClose={onClose}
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
                                {route?.title}
                            </Text>
                            <Text style={styles.schemeSubtitle}>
                                {route?.distance} • {route?.duration} • {waypoints.length} локацій
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.schemeCloseBtn} onPress={onClose}>
                            <Text style={styles.schemeCloseText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.schemeScroll}
                        showsVerticalScrollIndicator={true}
                        contentContainerStyle={styles.schemeListContent}
                    >
                        {waypoints.map((wp, index, arr) => {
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
                                                <MapPinIcon accentColor={COLORS.buttonBrown} innerColor="#E5DEC9" />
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
                            if (route) {
                                onApplyRoute(route);
                            }
                            onClose();
                        }}
                    >
                        <Text style={styles.schemeApplyText}>Показати на карті</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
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
});