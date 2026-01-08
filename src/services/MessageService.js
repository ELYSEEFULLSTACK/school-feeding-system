import { db } from "../firebase";
import { collection, addDoc, query, where, onSnapshot, orderBy, serverTimestamp } from "firebase/firestore";

/**
 * Listen for incoming messages for the current user.
 */
export const listenToMessages = (uid, callback) => {
  const q = query(
    collection(db, "messages"),
    where("recipients", "array-contains", uid),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(messages);
  });
};

/**
 * Send a message to a specific recipient
 */
export const sendMessage = async (text, senderId, senderRole, recipients) => {
  await addDoc(collection(db, "messages"), {
    text,
    senderId,
    senderRole,
    recipients,
    createdAt: serverTimestamp()
  });
};
