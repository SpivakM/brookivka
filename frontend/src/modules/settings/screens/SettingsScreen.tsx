import React, { useState } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useAlert } from '../../../shared/context/AlertContext';

const GUIDE_TIPS = [
    {
        id: 'ar',
        title: 'AR-розпізнавання пам’яток',
        body: 'Наведіть камеру на будівлю у вкладці CAM — нейромережа визначить локацію та відкриє її історію й AI-екскурсовода.',
    },
    {
        id: 'routes',
        title: 'Пішохідні маршрути',
        body: 'Натискайте на маркери на карті, щоб скласти власний маршрут, оптимізувати порядок точок або зберегти його у свій профіль.',
    },
    {
        id: 'guide',
        title: 'Персональний AI-гід',
        body: 'У картці будь-якої пам’ятки натисніть «Дізнатися більше», щоб розпитати гіда про легенди або попросити порадити маршрут.',
    },
];

export const SettingsScreen: React.FC = () => {
    const insets = useSafeAreaInsets();
    const navigation = useNavigation();

    const { themeMode, themePreference, setThemeMode, colors } = useTheme();
    const { showAlert } = useAlert();
    const [expandedTip, setExpandedTip] = useState<string | null>('ar');

    const handleOpenSystemPermissions = async () => {
        try {
            await Linking.openSettings();
        } catch {
            showAlert(
                'error',
                'Помилка',
                'Не вдалося відкрити системні налаштування пристрою.'
            );
        }
    };

    const handleSupportPress = async () => {
        const email = 'support@brookivka.app';
        const subject = encodeURIComponent('Brookivka — Підтримка');
        const url = `mailto:${email}?subject=${subject}`;

        const canOpen = await Linking.canOpenURL(url);
        if (canOpen) {
            await Linking.openURL(url);
        } else {
            showAlert(
                'info',
                'Підтримка Brookivka',
                `Напишіть нам на пошту:\n${email}`
            );
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <View
                style={[
                    styles.header,
                    {
                        backgroundColor: colors.headerBg,
                        paddingTop: insets.top + 8,
                        paddingBottom: 20,
                    },
                ]}
            >
                <TouchableOpacity
                    style={styles.backButton}
                    activeOpacity={0.7}
                    onPress={() => navigation.goBack()}
                >
                    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                        <Path
                            d="M15 19L8 12L15 5"
                            stroke="#E0D0B0"
                            strokeWidth={2.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </Svg>
                </TouchableOpacity>

                <View style={styles.titleBox}>
                    <Text style={styles.titleText}>Налаштування</Text>
                </View>

                <View style={styles.placeholderButton} />
            </View>

            <ScrollView
                contentContainerStyle={[
                    styles.scrollContent,
                    { paddingBottom: insets.bottom + 28 },
                ]}
                showsVerticalScrollIndicator={false}
            >
                {/* Брендова картка застосунку з деталізованою емблемою Львова */}
                <View
                    style={[
                        styles.heroCard,
                        { backgroundColor: colors.card, borderColor: COLORS.borderBronze },
                    ]}
                >
                    <View
                        style={[
                            styles.heroEmblem,
                            {
                                backgroundColor:
                                    themeMode === 'dark' ? '#0C1E15' : COLORS.primaryGreen,
                                borderColor: COLORS.borderBronze,
                            },
                        ]}
                    >
                        <Svg width={42} height={42} viewBox="0 0 48 48" fill="none">
                            {/* Внутрішня декоративна рамка */}
                            <Rect
                                x="3"
                                y="3"
                                width="42"
                                height="42"
                                rx="9"
                                stroke="#8B5A2B"
                                strokeOpacity={0.55}
                                strokeWidth={1}
                            />

                            {/* Силует львівської вежі / купола за аркою */}
                            <Path
                                d="M24 7L26.5 11.5H21.5L24 7Z"
                                fill="#D4AF37"
                            />
                            <Rect
                                x="21.5"
                                y="11.5"
                                width="5"
                                height="4"
                                rx="0.8"
                                stroke="#D4AF37"
                                strokeWidth={1.3}
                            />

                            {/* Зовнішня ренесансна арка */}
                            <Path
                                d="M11 33V22C11 14.8203 16.8203 9 24 9C31.1797 9 37 14.8203 37 22V33"
                                stroke="#D4AF37"
                                strokeWidth={2.2}
                                strokeLinecap="round"
                            />

                            {/* Внутрішній контур арки кольору пергаменту */}
                            <Path
                                d="M15 33V22.5C15 17.5294 19.0294 13.5 24 13.5C28.9706 13.5 33 17.5294 33 22.5V33"
                                stroke="#E0D0B0"
                                strokeOpacity={0.85}
                                strokeWidth={1.4}
                            />

                            {/* Камені бруківки та звивиста стежка у перспективі */}
                            <Path
                                d="M9 33.5H39"
                                stroke="#8B5A2B"
                                strokeWidth={2}
                                strokeLinecap="round"
                            />
                            <Path
                                d="M18 33.5L13 40.5H35L30 33.5"
                                fill="#8B5A2B"
                                fillOpacity={0.35}
                                stroke="#D4AF37"
                                strokeWidth={1.5}
                                strokeLinejoin="round"
                            />
                            <Path
                                d="M15.5 37H32.5M24 33.5V40.5M19.5 37L18.5 40.5M28.5 37L29.5 40.5"
                                stroke="#E0D0B0"
                                strokeOpacity={0.75}
                                strokeWidth={1.1}
                                strokeLinecap="round"
                            />
                        </Svg>
                    </View>

                    <View style={styles.heroInfo}>
                        <View style={styles.heroTitleRow}>
                            <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
                                BROOKIVKA
                            </Text>
                            <View style={styles.versionBadge}>
                                <Text style={styles.versionBadgeText}>v1.0.0</Text>
                            </View>
                        </View>
                        <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
                            Інтерактивний AR-путівник та пішохідні маршрути історичним Львовом
                        </Text>
                    </View>
                </View>

                {/* Секція 1: Тема оформлення з прев'ю */}
                <Text style={[styles.sectionTitle, { color: colors.accentGold }]}>
                    ЗОВНІШНІЙ ВИГЛЯД
                </Text>
                <View
                    style={[
                        styles.card,
                        { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                    ]}
                >
                    <View style={styles.columnRow}>
                        <View style={styles.themeHeaderRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>
                                    Тема оформлення
                                </Text>
                                <Text style={[styles.rowDescription, { color: colors.textSecondary }]}>
                                    Активна палітра:{' '}
                                    {themeMode === 'dark' ? 'Темна лісова' : 'Світлий пергамент'}
                                </Text>
                            </View>

                            {/* Міні-прев'ю активної теми */}
                            <View
                                style={[
                                    styles.themePreviewBox,
                                    {
                                        backgroundColor:
                                            themeMode === 'dark' ? '#0F2118' : '#F5F0E1',
                                        borderColor: COLORS.borderBronze,
                                    },
                                ]}
                            >
                                <View style={styles.previewBar} />
                                <View
                                    style={[
                                        styles.previewLine,
                                        {
                                            backgroundColor:
                                                themeMode === 'dark' ? '#E0D0B0' : '#4A3520',
                                        },
                                    ]}
                                />
                            </View>
                        </View>

                        <View
                            style={[
                                styles.fullWidthSegmented,
                                { backgroundColor: colors.inputBg },
                            ]}
                        >
                            <TouchableOpacity
                                style={[
                                    styles.equalSegmentBtn,
                                    themePreference === 'system' && styles.segmentBtnActive,
                                ]}
                                onPress={() => setThemeMode('system')}
                            >
                                <Text
                                    style={[
                                        styles.segmentText,
                                        { color: colors.textSecondary },
                                        themePreference === 'system' && styles.segmentTextActive,
                                    ]}
                                >
                                    Авто
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.equalSegmentBtn,
                                    themePreference === 'dark' && styles.segmentBtnActive,
                                ]}
                                onPress={() => setThemeMode('dark')}
                            >
                                <Text
                                    style={[
                                        styles.segmentText,
                                        { color: colors.textSecondary },
                                        themePreference === 'dark' && styles.segmentTextActive,
                                    ]}
                                >
                                    Темна
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.equalSegmentBtn,
                                    themePreference === 'light' && styles.segmentBtnActive,
                                ]}
                                onPress={() => setThemeMode('light')}
                            >
                                <Text
                                    style={[
                                        styles.segmentText,
                                        { color: colors.textSecondary },
                                        themePreference === 'light' && styles.segmentTextActive,
                                    ]}
                                >
                                    Світла
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>

                {/* Секція 2: Коротка пам'ятка користувача */}
                <Text style={[styles.sectionTitle, { color: colors.accentGold }]}>
                    МОЖЛИВОСТІ ЗАСТОСУНКУ
                </Text>
                <View
                    style={[
                        styles.card,
                        { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                    ]}
                >
                    {GUIDE_TIPS.map((tip, index) => {
                        const isOpen = expandedTip === tip.id;
                        const isLast = index === GUIDE_TIPS.length - 1;
                        return (
                            <View key={tip.id}>
                                <TouchableOpacity
                                    style={styles.row}
                                    activeOpacity={0.75}
                                    onPress={() =>
                                        setExpandedTip((prev) => (prev === tip.id ? null : tip.id))
                                    }
                                >
                                    <Text style={[styles.rowLabel, { color: colors.textPrimary, flex: 1 }]}>
                                        {tip.title}
                                    </Text>
                                    <Text style={[styles.chevronText, { color: colors.accentGold }]}>
                                        {isOpen ? '▴' : '▾'}
                                    </Text>
                                </TouchableOpacity>

                                {isOpen && (
                                    <Text style={[styles.tipBody, { color: colors.textSecondary }]}>
                                        {tip.body}
                                    </Text>
                                )}

                                {!isLast && (
                                    <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
                                )}
                            </View>
                        );
                    })}
                </View>

                {/* Секція 3: Дозволи та підтримка */}
                <Text style={[styles.sectionTitle, { color: colors.accentGold }]}>
                    СИСТЕМА ТА ПІДТРИМКА
                </Text>
                <View
                    style={[
                        styles.card,
                        { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                    ]}
                >
                    <TouchableOpacity
                        style={styles.row}
                        activeOpacity={0.7}
                        onPress={handleOpenSystemPermissions}
                    >
                        <View style={styles.rowInfo}>
                            <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>
                                Системні дозволи
                            </Text>
                            <Text style={[styles.rowDescription, { color: colors.textSecondary }]}>
                                Доступ до камери для AR-сканера та GPS для карти
                            </Text>
                        </View>
                        <Text style={[styles.arrowText, { color: colors.accentGold }]}>›</Text>
                    </TouchableOpacity>

                    <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

                    <TouchableOpacity
                        style={styles.row}
                        activeOpacity={0.7}
                        onPress={handleSupportPress}
                    >
                        <View style={styles.rowInfo}>
                            <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>
                                Зворотний зв’язок
                            </Text>
                            <Text style={[styles.rowDescription, { color: colors.textSecondary }]}>
                                Написати команді розробки Brookivka
                            </Text>
                        </View>
                        <Text style={[styles.arrowText, { color: colors.accentGold }]}>›</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        elevation: 6,
        shadowColor: '#000000',
        shadowOpacity: 0.2,
        shadowOffset: { width: 0, height: 3 },
    },
    backButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(212, 175, 55, 0.35)',
    },
    titleBox: {
        borderWidth: 1.5,
        borderColor: COLORS.borderBronze,
        paddingHorizontal: 20,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: 'rgba(15, 33, 24, 0.5)',
    },
    titleText: {
        color: COLORS.white,
        fontSize: 17,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    placeholderButton: {
        width: 42,
        height: 42,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingTop: 20,
    },
    heroCard: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 14,
        borderWidth: 1.5,
        padding: 14,
        marginBottom: 22,
        gap: 14,
    },
    heroEmblem: {
        width: 60,
        height: 60,
        borderRadius: 14,
        backgroundColor: COLORS.primaryGreen,
        borderWidth: 1.5,
        borderColor: COLORS.borderBronze,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 3,
    },
    heroInfo: {
        flex: 1,
    },
    heroTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 4,
    },
    heroTitle: {
        fontSize: 16,
        fontWeight: '800',
        letterSpacing: 1.1,
    },
    versionBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
        backgroundColor: 'rgba(139, 90, 43, 0.2)',
        borderWidth: 1,
        borderColor: COLORS.borderBronze,
    },
    versionBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#D4AF37',
    },
    heroSubtitle: {
        fontSize: 12.5,
        lineHeight: 17,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.2,
        marginBottom: 8,
        marginLeft: 4,
        opacity: 0.9,
    },
    card: {
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 16,
        marginBottom: 22,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
    },
    columnRow: {
        paddingVertical: 14,
    },
    themeHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    themePreviewBox: {
        width: 48,
        height: 36,
        borderRadius: 8,
        borderWidth: 1.5,
        padding: 5,
        justifyContent: 'space-between',
    },
    previewBar: {
        height: 7,
        borderRadius: 3,
        backgroundColor: COLORS.buttonBrown,
    },
    previewLine: {
        height: 4,
        width: '70%',
        borderRadius: 2,
    },
    rowInfo: {
        flex: 1,
        paddingRight: 12,
    },
    rowLabel: {
        fontSize: 15,
        fontWeight: '600',
    },
    rowDescription: {
        fontSize: 12,
        marginTop: 3,
        lineHeight: 16,
    },
    tipBody: {
        fontSize: 12.5,
        lineHeight: 18,
        paddingBottom: 14,
    },
    divider: {
        height: 1,
    },
    fullWidthSegmented: {
        flexDirection: 'row',
        borderRadius: 8,
        padding: 3,
        borderWidth: 1,
        borderColor: COLORS.borderBronze,
        marginTop: 12,
    },
    equalSegmentBtn: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 7,
        borderRadius: 6,
    },
    segmentBtnActive: {
        backgroundColor: COLORS.buttonBrown,
    },
    segmentText: {
        fontSize: 13,
        fontWeight: '600',
    },
    segmentTextActive: {
        color: COLORS.white,
    },
    chevronText: {
        fontSize: 14,
        fontWeight: '700',
        paddingLeft: 8,
    },
    arrowText: {
        fontSize: 22,
        fontWeight: '600',
        paddingLeft: 8,
    },
});