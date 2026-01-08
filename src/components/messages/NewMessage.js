import React, { useState } from "react";
import { db, auth } from "../../firebase";
import { 
  collection, 
  addDoc, 
  serverTimestamp,
  updateDoc,
  doc,
  query,
  where,
  orderBy,
  onSnapshot
} from "firebase/firestore";
import { TextField, Button, Box } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';

const NewMessage = ({ threadId, onMessageSent }) => {
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const currentUser = auth.currentUser;

  const sendMessage = async (e) => {
    e.preventDefault();
    const trimmedMessage = newMessage.trim();
    if (!trimmedMessage || isSending) return;

    setIsSending(true);
    setNewMessage(""); // Clear input immediately

    try {
      // Create or update conversation thread
      const threadRef = doc(db, "conversations", threadId);
      await updateDoc(threadRef, {
        lastMessage: trimmedMessage,
        lastUpdated: serverTimestamp(),
        participants: [currentUser.uid, threadId],
        lastMessageStatus: 'sent',
        unreadCount: 1, // Reset unread count for recipient
      }, { merge: true });

      // Add the actual message with all status fields
      await addDoc(collection(db, "conversations", threadId, "messages"), {
        text: trimmedMessage,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || "Unknown",
        recipientId: threadId,
        timestamp: serverTimestamp(),
        status: 'sent', // Initial status
        read: false,
        readAt: null,
        delivered: false,
        deliveredAt: null,
        // Additional metadata
        messageType: 'text',
        platform: 'web',
        clientVersion: '1.0.0'
      });

      // Create notification for recipient
      await addDoc(collection(db, "notifications"), {
        type: 'message',
        senderId: currentUser.uid,
        recipientId: threadId,
        messageId: threadId,
        conversationId: threadId,
        content: trimmedMessage,
        createdAt: serverTimestamp(),
        read: false,
        status: 'sent'
      });

      if (onMessageSent) onMessageSent();
    } catch (error) {
      console.error("Error sending message:", error);
      setNewMessage(trimmedMessage); // Restore message if failed
      alert("Failed to send message. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Box
      component="form"
      onSubmit={sendMessage}
      sx={{
        display: 'flex',
        alignItems: 'center',
        p: 1,
        borderTop: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper'
      }}
    >
      <TextField
        fullWidth
        variant="outlined"
        placeholder="Type your message..."
        value={newMessage}
        onChange={(e) => setNewMessage(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage(e);
          }
        }}
        size="small"
        sx={{ mr: 1 }}
        multiline
        maxRows={4}
      />
      <Button
        type="submit"
        variant="contained"
        color="primary"
        endIcon={<SendIcon />}
        disabled={!newMessage.trim() || isSending}
        sx={{ minWidth: 100 }}
      >
        {isSending ? 'Sending...' : 'Send'}
      </Button>
    </Box>
  );
};

export default NewMessage;