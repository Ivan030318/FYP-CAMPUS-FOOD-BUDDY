import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { deleteDoc, setDoc } from 'firebase/firestore';
import { colors } from '../theme/colors';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Notice } from './Notice';
import { MAX_PHOTO_LENGTH, photoRef, useProfilePhoto } from './ProfilePhoto';

export function ProfilePhotoEditor({ uid, name }: { uid: string; name: string }) {
  const photo = useProfilePhoto(uid);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  async function choosePhoto() {
    if (busy) return;
    setBusy('upload');
    setFeedback(null);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], exif: false });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const context = ImageManipulator.manipulate(asset.uri);
      if (asset.width >= asset.height) context.resize({ width: Math.min(asset.width || 512, 512) });
      else context.resize({ height: Math.min(asset.height || 512, 512) });
      const resized = await context.renderAsync();
      let uri = '';
      for (const compress of [0.79, 0.6, 0.4]) {
        const jpeg = await resized.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
        if (!jpeg.base64) continue;
        const candidate = `data:image/jpeg;base64,${jpeg.base64}`;
        if (candidate.length <= MAX_PHOTO_LENGTH) { uri = candidate; break; }
      }
      if (!uri) throw new Error('The image is too large.');
      await setDoc(photoRef(uid), { image: uri });
      setFeedback({ message: 'Photo updated', tone: 'success' });
    } catch (error) {
      const permission = (error as { code?: string } | null)?.code === 'permission-denied';
      setFeedback({ message: permission ? 'Photo upload isn’t enabled yet. Check the latest Firestore rules.' : 'Could not upload that photo. Try another image.', tone: 'error' });
    } finally { setBusy(null); }
  }

  async function removePhoto() {
    if (busy) return;
    setBusy('remove');
    setFeedback(null);
    try {
      await deleteDoc(photoRef(uid));
      setFeedback({ message: 'Photo removed', tone: 'success' });
    } catch { setFeedback({ message: 'Could not remove the photo. Try again.', tone: 'error' }); }
    finally { setBusy(null); }
  }

  return <View style={styles.section}>
    <View style={styles.row}>
      <Avatar name={name} uri={photo} size={58} />
      <View style={styles.identity}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.note}>Your photo is visible to other students in the app.</Text>
      </View>
    </View>
    <View style={styles.actions}>
      <Button title={photo ? 'Change photo' : 'Add photo'} variant="outline" disabled={!!busy} loading={busy === 'upload'} onPress={choosePhoto} style={styles.button} />
      {photo ? <Button title="Remove photo" variant="quiet" disabled={!!busy} loading={busy === 'remove'} onPress={removePhoto} style={styles.button} /> : null}
    </View>
    {feedback ? <Notice {...feedback} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: 16, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identity: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, fontWeight: '800', color: colors.text },
  note: { fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, paddingVertical: 8 },
});
