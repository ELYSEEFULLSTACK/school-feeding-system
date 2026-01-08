import React, { useEffect, useState } from "react";
import { db, auth } from "../../firebase";
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
} from "firebase/firestore";

const MessageThread = ({ threadId }) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const currentUser = auth.currentUser;

  useEffect(() => {
    if (!threadId || !currentUser) return;

    // Fetch messages between current user and selected user(threadId)
    const messagesRef = collection(db, "messages");
    const q = query(
      messagesRef,
      where("participants", "array-contains", currentUser.uid),
      orderBy("timestamp", "asc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const filteredMessages = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter(
          (msg) =>
            msg.participants.includes(currentUser.uid) &&
            msg.participants.includes(threadId)
        );
      setMessages(filteredMessages);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [threadId, currentUser]);

  if (!threadId) {
    return <p>Select a conversation to start messaging.</p>;
  }

  if (loading) {
    return <p>Loading messages...</p>;
  }

  return (
    <div style={{ padding: "1rem", height: "100%", overflowY: "auto" }}>
      {messages.length === 0 ? (
        <p>No messages yet.</p>
      ) : (
        messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              marginBottom: "0.75rem",
              textAlign: msg.senderId === currentUser.uid ? "right" : "left",
            }}
          >
            <div
              style={{
                display: "inline-block",
                backgroundColor: msg.senderId === currentUser.uid ? "#DCF8C6" : "#E6E6E6",
                borderRadius: "10px",
                padding: "8px 12px",
                maxWidth: "75%",
                wordWrap: "break-word",
              }}
            >
              <strong>{msg.senderName}</strong>
              <div>{msg.text}</div>
              <small style={{ fontSize: "0.7rem", color: "#666" }}>
                {msg.timestamp?.toDate
                  ? msg.timestamp.toDate().toLocaleString()
                  : "Sending..."}
              </small>
            </div>
          </div>
        ))
      )}
    </div>
  );
};

export default MessageThread;
