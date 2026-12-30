import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { deliverAlert, setDevice } from './alerts.mjs';

const db = getFirestore(initializeApp());

export const setPhoneAlerts = onCall(async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in again.');
  if (!await setDevice(db, request.auth.uid, request.data)) {
    throw new HttpsError('permission-denied', 'Could not change phone alerts.');
  }
  return { saved: true };
});

async function sendExpo(messages) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = 'Bearer ' + process.env.EXPO_ACCESS_TOKEN;
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST', headers, body: JSON.stringify(messages), signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Expo push request failed with status ' + response.status);
  const { data } = await response.json();
  if (!Array.isArray(data) || data.length !== messages.length) throw new Error('Invalid Expo ticket response');
  // Do not log Expo responses, which can contain device tokens.
  if (data.some(ticket => ticket.status === 'error')) console.warn('Expo rejected one or more phone alerts.');
  return data;
}

export const notifyMealInvite = onDocumentCreated('foodBuddyRequests/{requestId}',
  event => deliverAlert(db, 'invite', event.data, sendExpo));
export const notifyRepeatInvite = onDocumentUpdated('foodBuddyRequests/{requestId}', event => {
  const change = event.data;
  if (change?.before.get('status') === 'rejected' && change.after.get('status') === 'pending') {
    return deliverAlert(db, 'invite', change.after, sendExpo);
  }
});
export const notifyChatMessage = onDocumentCreated('chats/{chatId}/messages/{messageId}',
  event => deliverAlert(db, 'message', event.data, sendExpo));
