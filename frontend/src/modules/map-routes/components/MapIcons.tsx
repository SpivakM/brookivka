import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface IconProps {
    color?: string;
    size?: number;
    filled?: boolean;
}

/** Локаційний пін на карті (замість компаса/шляху в картці маршруту) */
export const MapPinIcon: React.FC<{ accentColor?: string; innerColor?: string }> = ({
    accentColor = '#D4AF37',
    innerColor = '#132A1E',
}) => (
    <View style={styles.pinWrap}>
        <View
            style={[
                styles.pinHead,
                {
                    borderColor: accentColor,
                    backgroundColor: accentColor,
                },
            ]}
        >
            <View style={[styles.pinHole, { backgroundColor: innerColor }]} />
        </View>
        <View style={[styles.pinTip, { borderTopColor: accentColor }]} />
    </View>
);

/** Класична зірка для збережених маршрутів (контурна або заповнена) */
export const StarIcon: React.FC<IconProps> = ({
    color = '#D4AF37',
    size = 18,
    filled = false,
}) => (
    <Text
        style={{
            color,
            fontSize: size,
            lineHeight: size + 2,
            fontWeight: '700',
            textAlign: 'center',
        }}
    >
        {filled ? '★' : '☆'}
    </Text>
);

/** Іконка списку точок маршруту */
export const WaypointsListIcon: React.FC<IconProps> = ({ color = '#E6DEC8', size = 16 }) => (
    <View style={{ width: size, height: size, justifyContent: 'space-between', paddingVertical: 2 }}>
        {[0, 1, 2].map((row) => (
            <View key={row} style={styles.listRow}>
                <View style={[styles.listDot, { backgroundColor: color }]} />
                <View style={[styles.listBar, { backgroundColor: color }]} />
            </View>
        ))}
    </View>
);

/** Іконка редагування */
export const EditPencilIcon: React.FC<IconProps> = ({ color = '#E6DEC8', size = 16 }) => (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
            style={{
                width: size * 0.85,
                height: 3.5,
                borderRadius: 1.5,
                backgroundColor: color,
                transform: [{ rotate: '-45deg' }],
            }}
        />
        <View
            style={{
                position: 'absolute',
                bottom: 2,
                left: 2,
                width: 4,
                height: 4,
                borderLeftWidth: 1.5,
                borderBottomWidth: 1.5,
                borderColor: color,
            }}
        />
    </View>
);

/** Іконка видалення */
export const TrashBinIcon: React.FC<IconProps> = ({ color = '#E6DEC8', size = 16 }) => (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
            style={{
                width: size * 0.42,
                height: 2,
                backgroundColor: color,
                borderTopLeftRadius: 1,
                borderTopRightRadius: 1,
                marginBottom: 1,
            }}
        />
        <View
            style={{
                width: size * 0.82,
                height: 1.8,
                backgroundColor: color,
                borderRadius: 1,
                marginBottom: 1.5,
            }}
        />
        <View
            style={{
                width: size * 0.64,
                height: size * 0.56,
                borderWidth: 1.5,
                borderTopWidth: 0,
                borderColor: color,
                borderBottomLeftRadius: 2.5,
                borderBottomRightRadius: 2.5,
                flexDirection: 'row',
                justifyContent: 'space-evenly',
                alignItems: 'center',
                paddingBottom: 1,
            }}
        >
            <View style={{ width: 1.2, height: '65%', backgroundColor: color }} />
            <View style={{ width: 1.2, height: '65%', backgroundColor: color }} />
        </View>
    </View>
);

/** Стриманий круглий бейдж інформації */
export const InfoBadgeIcon: React.FC<IconProps> = ({ color = '#8B5A2B', size = 18 }) => (
    <View
        style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1.5,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
        }}
    >
        <Text style={{ color, fontSize: size * 0.62, fontWeight: '800', lineHeight: size * 0.72 }}>
            i
        </Text>
    </View>
);

const styles = StyleSheet.create({
    pinWrap: {
        width: 24,
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pinHead: {
        width: 15,
        height: 15,
        borderRadius: 7.5,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pinHole: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
    },
    pinTip: {
        width: 0,
        height: 0,
        borderLeftWidth: 5.5,
        borderRightWidth: 5.5,
        borderTopWidth: 7,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        marginTop: -2,
    },
    listRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    listDot: {
        width: 2.5,
        height: 2.5,
        borderRadius: 1.25,
    },
    listBar: {
        flex: 1,
        height: 1.6,
        borderRadius: 1,
    },
});