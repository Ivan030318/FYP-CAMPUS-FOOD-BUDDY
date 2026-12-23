import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { Avatar } from './Avatar';

export const MAX_PHOTO_LENGTH = 180_000;
export const photoRef = (uid: string) => doc(firestore, 'profilePhotos', uid);

export function useProfilePhoto(uid: string) {
  const [photo, setPhoto] = useState<{ uid: string; uri: string | null }>();
  useEffect(() => !uid ? undefined : onSnapshot(photoRef(uid), snap => {
    const image: unknown = snap.data()?.image;
    setPhoto({ uid, uri: typeof image === 'string' && image.startsWith('data:image/jpeg;base64,') ? image : null });
  }, () => setPhoto({ uid, uri: null })), [uid]);
  return photo?.uid === uid ? photo.uri : null;
}

export function ProfileAvatar({ uid, name, size }: { uid: string; name: string; size?: number }) {
  return <Avatar name={name} uri={useProfilePhoto(uid)} size={size} />;
}
