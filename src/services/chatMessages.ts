import {
  collection, documentId, getDocsFromServer, limit, onSnapshot, orderBy, query, startAfter,
  type Firestore, type QuerySnapshot,
} from 'firebase/firestore';
import type { Message } from '../types';

export const MESSAGE_PAGE_SIZE = 40;
export type MessagePage = { messages: Message[]; hasEarlier: boolean };

function newestFirst(db: Firestore, chatId: string) {
  return query(collection(db, 'chats', chatId, 'messages'),
    orderBy('sent_at', 'desc'), orderBy(documentId(), 'desc'));
}

function readPage(snapshot: QuerySnapshot): MessagePage {
  const messages = snapshot.docs.slice(0, MESSAGE_PAGE_SIZE).reverse()
    .map(row => ({ ...row.data(), message_id: row.id } as Message));
  return { messages, hasEarlier: snapshot.size > MESSAGE_PAGE_SIZE };
}

export function subscribeToMessages(
  db: Firestore, chatId: string, receive: (page: MessagePage, cached: boolean) => void, onError: (error: Error) => void
) {
  // One extra row tells the UI whether to offer an earlier page.
  const latest = query(newestFirst(db, chatId), limit(MESSAGE_PAGE_SIZE + 1));
  return onSnapshot(latest, { includeMetadataChanges: true }, snapshot => {
    // A rejected send must not leave an optimistic bubble in retained history.
    if (snapshot.metadata.hasPendingWrites || (snapshot.metadata.fromCache && snapshot.empty)) return;
    receive(readPage(snapshot), snapshot.metadata.fromCache);
  }, onError);
}

export async function getEarlierMessages(db: Firestore, chatId: string, before: Message) {
  // Include the ID so equal timestamps cannot skip messages at the page boundary.
  const earlier = query(newestFirst(db, chatId),
    startAfter(before.sent_at, before.message_id), limit(MESSAGE_PAGE_SIZE + 1));
  return readPage(await getDocsFromServer(earlier));
}

// Messages are immutable. Retain rows that slide out of the live query and
// deduplicate overlapping pages without losing stable ordering for timestamp ties.
export function mergeMessages(current: Message[], next: Message[]): Message[] {
  const rows = new Map(current.map(message => [message.message_id, message]));
  for (const message of next) rows.set(message.message_id, message);
  return [...rows.values()].sort((a, b) => a.sent_at - b.sent_at
    || (a.message_id < b.message_id ? -1 : a.message_id > b.message_id ? 1 : 0));
}

// A reconnect can bring more than a whole page of new messages. In that case
// restart at the latest page so the older cursor can still reach the gap.
export function mergeLivePage(history: MessagePage | null, latest: MessagePage): MessagePage {
  if (!history?.messages.length) return latest;
  const lastId = history.messages[history.messages.length - 1].message_id;
  if (latest.hasEarlier && !latest.messages.some(item => item.message_id === lastId)) return latest;
  return { messages: mergeMessages(history.messages, latest.messages), hasEarlier: history.hasEarlier };
}
