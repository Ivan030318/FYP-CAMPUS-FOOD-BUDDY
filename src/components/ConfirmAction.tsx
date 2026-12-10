import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { Button } from './Button';

type Action = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
};

export function useConfirmAction() {
  const [action, confirm] = useState<Action | null>(null);
  const close = () => confirm(null);
  return {
    confirm,
    dialog: action ? (
      <Modal visible transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <Pressable accessible={false} importantForAccessibility="no" onPress={close} style={StyleSheet.absoluteFill} />
          <View style={styles.panel} accessibilityViewIsModal>
            <View style={[styles.icon, action.danger && styles.dangerIcon]}>
              <Ionicons name={action.danger ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={25} color={action.danger ? colors.danger : colors.primary} />
            </View>
            <Text accessibilityRole="header" style={styles.title}>{action.title}</Text>
            <Text style={styles.message}>{action.message}</Text>
            <View style={styles.actions}>
              <Button title={action.cancelLabel ?? 'Cancel'} variant="outline" onPress={close} style={styles.button} />
              <Button title={action.confirmLabel} variant={action.danger ? 'danger' : 'primary'} style={styles.button} onPress={() => {
                close();
                action.onConfirm();
              }} />
            </View>
          </View>
        </View>
      </Modal>
    ) : null,
  };
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(18, 29, 65, 0.42)' },
  panel: { width: '100%', maxWidth: 420, borderRadius: 22, backgroundColor: colors.card, padding: 22, gap: 10 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primarySoft },
  dangerIcon: { backgroundColor: colors.dangerSoft },
  title: { color: colors.text, fontSize: 21, fontWeight: '800' },
  message: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  button: { flexGrow: 1, minHeight: 46 },
});
