import React from 'react';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
} from 'react-native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';

interface MapFilterModalProps {
    visible: boolean;
    activeFilterCount: number;
    onlySelectedOnMap: boolean;
    availableCategories: string[];
    selectedCategories: string[];
    onToggleOnlySelected: () => void;
    onToggleCategory: (category: string) => void;
    onReset: () => void;
    onClose: () => void;
}

export const MapFilterModal: React.FC<MapFilterModalProps> = ({
    visible,
    activeFilterCount,
    onlySelectedOnMap,
    availableCategories,
    selectedCategories,
    onToggleOnlySelected,
    onToggleCategory,
    onReset,
    onClose,
}) => {
    const { colors, themeMode } = useTheme();
    const isDark = themeMode === 'dark';

    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="fade"
            onRequestClose={onClose}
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
                            <TouchableOpacity onPress={onReset}>
                                <Text style={styles.resetFilterText}>Скинути все</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    <TouchableOpacity
                        style={[
                            styles.filterToggleRow,
                            onlySelectedOnMap && styles.filterToggleRowActive,
                        ]}
                        onPress={onToggleOnlySelected}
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
                                            onPress={() => onToggleCategory(cat)}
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
                        <TouchableOpacity style={styles.modalSaveBtn} onPress={onClose}>
                            <Text style={styles.modalSaveText}>Застосувати</Text>
                        </TouchableOpacity>
                    </View>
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
    modalButtons: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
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
});