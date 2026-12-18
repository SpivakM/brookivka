import React, { useState, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Animated,
    Dimensions,
    PanResponder,
} from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Path } from 'react-native-svg';
import { Landmark } from '../../landmarks/components/LandmarkCard';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ARC_RX = Math.round(SCREEN_WIDTH * 0.86);
const SWIPE_OPEN_DX = -42;
const SWIPE_DIAGONAL_DX = -26;
const SWIPE_DIAGONAL_DY = 26;

const CornerArcShadow: React.FC<{ rx: number; ry: number }> = ({ rx, ry }) => (
    <Svg width={rx} height={ry} viewBox={`0 0 ${rx} ${ry}`}>
        <Defs>
            <RadialGradient
                id="cornerArcGrad"
                cx="100%"
                cy="0%"
                rx="100%"
                ry="100%"
                fx="100%"
                fy="0%"
            >
                <Stop offset="0%" stopColor="#070D0A" stopOpacity={0.70} />
                <Stop offset="48%" stopColor="#0A120E" stopOpacity={0.60} />
                <Stop offset="76%" stopColor="#0A120E" stopOpacity={0.35} />
                <Stop offset="100%" stopColor="#0A120E" stopOpacity={0} />
            </RadialGradient>
        </Defs>
        <Path
            d={`M ${rx} 0 L 0 0 A ${rx} ${ry} 0 0 0 ${rx} ${ry} Z`}
            fill="url(#cornerArcGrad)"
        />
    </Svg>
);

interface CornerArcOverlayProps {
    landmark: Landmark;
    confidenceBadge: string | null;
    topOffset: number;
    fadeAnim: Animated.Value;
    swipeOffset: Animated.ValueXY;
    onOpenDetails: () => void;
}

export const CornerArcOverlay: React.FC<CornerArcOverlayProps> = ({
    landmark,
    confidenceBadge,
    topOffset,
    fadeAnim,
    swipeOffset,
    onOpenDetails,
}) => {
    const [contentHeight, setContentHeight] = useState(0);

    const onOpenDetailsRef = useRef(onOpenDetails);
    onOpenDetailsRef.current = onOpenDetails;

    const dynamicRy =
        contentHeight > 0
            ? Math.max(Math.round(contentHeight * 1.52), Math.round(SCREEN_WIDTH * 0.65))
            : Math.round(SCREEN_WIDTH * 0.98);

    const arcPanResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (_, gestureState) => {
                const isLeftSwipe = gestureState.dx < -8;
                const isDiagonalLeftDown = gestureState.dx < -6 && gestureState.dy > 6;
                return isLeftSwipe || isDiagonalLeftDown;
            },
            onPanResponderMove: (_, gestureState) => {
                const clampedX = Math.min(0, Math.max(-70, gestureState.dx * 0.45));
                const clampedY = Math.max(0, Math.min(45, gestureState.dy * 0.35));
                swipeOffset.setValue({ x: clampedX, y: clampedY });
            },
            onPanResponderRelease: (_, gestureState) => {
                const triggeredLeft =
                    gestureState.dx <= SWIPE_OPEN_DX || gestureState.vx <= -0.45;
                const triggeredDiagonal =
                    gestureState.dx <= SWIPE_DIAGONAL_DX && gestureState.dy >= SWIPE_DIAGONAL_DY;

                if (triggeredLeft || triggeredDiagonal) {
                    onOpenDetailsRef.current();
                } else {
                    Animated.spring(swipeOffset, {
                        toValue: { x: 0, y: 0 },
                        damping: 20,
                        stiffness: 220,
                        useNativeDriver: true,
                    }).start();
                }
            },
        })
    ).current;

    return (
        <Animated.View
            {...arcPanResponder.panHandlers}
            pointerEvents="box-none"
            style={[
                styles.arcOverlayContainer,
                {
                    top: topOffset,
                    width: ARC_RX,
                    opacity: fadeAnim,
                },
            ]}
        >
            <Animated.View
                style={[
                    styles.shadowWrapper,
                    {
                        transform: [
                            { translateX: ARC_RX / 2 },
                            { translateY: -dynamicRy / 2 },
                            {
                                scale: swipeOffset.x.interpolate({
                                    inputRange: [-70, 0],
                                    outputRange: [1.14, 1],
                                    extrapolate: 'clamp',
                                }),
                            },
                            { translateX: -ARC_RX / 2 },
                            { translateY: dynamicRy / 2 },
                        ],
                    },
                ]}
                pointerEvents="none"
            >
                <CornerArcShadow rx={ARC_RX} ry={dynamicRy} />
            </Animated.View>

            <Animated.View
                style={[
                    styles.arcTextContent,
                    {
                        opacity: swipeOffset.x.interpolate({
                            inputRange: [-65, 0],
                            outputRange: [0.35, 1],
                            extrapolate: 'clamp',
                        }),
                        transform: [
                            { translateX: swipeOffset.x },
                            { translateY: swipeOffset.y },
                        ],
                    },
                ]}
                onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}
            >
                <Text style={styles.cardTitle} numberOfLines={2}>
                    {landmark.name}
                </Text>

                {(landmark.buildYear || landmark.architectureStyle || confidenceBadge) && (
                    <Text style={styles.metaText} numberOfLines={2}>
                        {confidenceBadge ? `${confidenceBadge}` : ''}
                        {confidenceBadge && (landmark.buildYear || landmark.architectureStyle) ? ' • ' : ''}
                        {landmark.buildYear ? `${landmark.buildYear} р.` : ''}
                        {landmark.buildYear && landmark.architectureStyle ? ' • ' : ''}
                        {landmark.architectureStyle || ''}
                    </Text>
                )}

                <View style={styles.descriptionArcWrapper}>
                    <Text style={styles.cardDescription}>
                        {landmark.fullDescription || landmark.description}{' '}
                        <Text style={styles.aiLinkText} onPress={onOpenDetails}>
                            Дізнатися більше...
                        </Text>
                    </Text>
                </View>
            </Animated.View>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    arcOverlayContainer: {
        position: 'absolute',
        right: 0,
        zIndex: 30,
        alignItems: 'flex-end',
    },
    shadowWrapper: {
        position: 'absolute',
        top: 0,
        right: 0,
    },
    arcTextContent: {
        width: '100%',
        paddingTop: 34,
        paddingRight: 22,
        paddingLeft: '14%',
        alignItems: 'flex-end',
    },
    cardTitle: {
        fontSize: 17.5,
        fontWeight: '800',
        color: '#FFFFFF',
        textAlign: 'right',
        lineHeight: 21,
        letterSpacing: 0.2,
        marginBottom: 4,
        textShadowColor: 'rgba(0, 0, 0, 0.92)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 5,
    },
    metaText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#E6B673',
        textAlign: 'right',
        lineHeight: 15,
        marginBottom: 10,
        textShadowColor: 'rgba(0, 0, 0, 0.9)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
    },
    descriptionArcWrapper: {
        width: '100%',
        paddingLeft: '6%',
    },
    cardDescription: {
        fontSize: 12,
        fontWeight: '400',
        color: '#F2EFE8',
        textAlign: 'right',
        lineHeight: 16.5,
        textShadowColor: 'rgba(0, 0, 0, 0.92)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
    },
    aiLinkText: {
        color: '#FFD599',
        fontWeight: '700',
        textDecorationLine: 'underline',
        textShadowColor: 'rgba(0, 0, 0, 0.92)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
    },
});