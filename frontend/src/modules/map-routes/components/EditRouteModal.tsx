import React from 'react';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
} from 'react-native';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';

interface EditRouteModalProps {
    visible: boolean;
    title: string;
    onChangeTitle: (value: string) => void;
    onClose: () => void;
    onConfirm: () => void;
}

export const EditRouteModal: React.FC<EditRouteModalProps> = ({
    visible,
    title,
    onChangeTitle,
    onClose,
    onConfirm,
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
                        value={title}
                        onChangeText={onChangeTitle}
                        placeholder="Введіть назву маршруту..."
                        placeholderTextColor={COLORS.borderBronze}
                        autoFocus={true}
                        selectTextOnFocus={true}
                    />
                    <View style={styles.modalButtons}>
                        <TouchableOpacity style={styles.modalCancelBtn} onPress={onClose}>
                            <Text style={styles.modalCancelText}>Скасувати</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.modalSaveBtn} onPress={onConfirm}>
                            <Text style={styles.modalSaveText}>Зберегти</Text>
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
});