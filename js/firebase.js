import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getFirestore,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyA8I1xjo0_6vOEqHAMS1oQ5T9rlP_ArVLY',
  authDomain: 'camping-checklist-3029c.firebaseapp.com',
  projectId: 'camping-checklist-3029c',
  storageBucket: 'camping-checklist-3029c.firebasestorage.app',
  messagingSenderId: '826853592334',
  appId: '1:826853592334:web:8ce3ef6232db0a1e2e5b5f',
  measurementId: 'G-8LQ5F8LJ1W'
};

export const CLIENT_ID = 'c_' + Math.random().toString(36).slice(2, 10);

let db = null;
function getDb() {
  if (!db) {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
  }
  return db;
}

export function getRoomIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('room') || '').trim();
  if (!raw) return null;
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return clean || null;
}

export function setRoomIdInUrl(roomId) {
  const url = new URL(window.location.href);
  if (roomId) {
    url.searchParams.set('room', roomId);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}

export function subscribeRoom(roomId, { onRemoteUpdate, onMissingRoom, onStatus }) {
  try {
    const ref = doc(getDb(), 'rooms', roomId);
    if (onStatus) onStatus('connecting');
    return onSnapshot(
      ref,
      snap => {
        if (!snap.exists()) {
          if (onStatus) onStatus('connected');
          if (onMissingRoom) onMissingRoom();
          return;
        }
        const data = snap.data();
        if (onStatus) onStatus('connected');
        if (data && data.updatedBy !== CLIENT_ID && onRemoteUpdate) {
          onRemoteUpdate(data);
        }
      },
      () => {
        if (onStatus) onStatus('offline');
      }
    );
  } catch (e) {
    if (onStatus) onStatus('offline');
    return () => {};
  }
}

function buildChecksMap(items = []) {
  const checks = {};
  for (const item of items) {
    if (!item || !item.id) continue;
    if (item.ownerType === 'all') {
      checks[item.id] = item.checks && typeof item.checks === 'object' ? { ...item.checks } : {};
    } else {
      checks[item.id] = Boolean(item.checked);
    }
  }
  return checks;
}

export async function pushRoomState(roomId, { meta, categories, members, items }) {
  if (!roomId) return false;
  try {
    const ref = doc(getDb(), 'rooms', roomId);
    await setDoc(
      ref,
      {
        meta,
        categories,
        members,
        items,
        checks: buildChecksMap(items),
        updatedBy: CLIENT_ID,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    return true;
  } catch (e) {
    return false;
  }
}

export async function deleteRoom(roomId) {
  if (!roomId) return false;
  try {
    const ref = doc(getDb(), 'rooms', roomId);
    await deleteDoc(ref);
    return true;
  } catch (e) {
    return false;
  }
}

export async function pushItemCheck(roomId, item, memberId = null) {
  if (!roomId || !item || !item.id) return false;
  try {
    const ref = doc(getDb(), 'rooms', roomId);
    const checkPatch = (item.ownerType === 'all' && memberId)
      ? { [item.id]: { [memberId]: Boolean(item.checks && item.checks[memberId]) } }
      : { [item.id]: Boolean(item.checked) };
    await setDoc(
      ref,
      {
        checks: checkPatch,
        updatedBy: CLIENT_ID,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    return true;
  } catch (e) {
    return false;
  }
}

export async function deleteRoom(roomId) {
  if (!roomId) return false;
  try {
    const ref = doc(getDb(), 'rooms', roomId);
    await deleteDoc(ref);
    return true;
  } catch (e) {
    return false;
  }
}
