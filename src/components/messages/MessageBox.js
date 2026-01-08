import React, { useState, useEffect, useRef } from 'react';
import { db, auth } from '../../firebase';
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { Box, Typography, TextField, Button, CircularProgress } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DoneAllIcon from '@mui/icons-material/DoneAll';

const MessageBox = ({ recipientId, recipientName }) => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const currentUser = auth.currentUser;
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (!recipientId || !currentUser) return;

    setLoading(true);

    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('participants', 'array-contains', currentUser.uid),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const filtered = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter(
          (msg) =>
            msg.participants.includes(currentUser.uid) &&
            msg.participants.includes(recipientId)
        );

      // Update status for delivered messages
      const updates = filtered
        .filter(msg => 
          msg.senderId === currentUser.uid && 
          msg.status === 'sent' &&
          msg.recipientId === recipientId
        )
        .map(msg => 
          updateDoc(doc(db, 'messages', msg.id), { 
            status: 'delivered',
            deliveredAt: serverTimestamp() 
          })
        );

      await Promise.all(updates);
      setMessages(filtered);
      setLoading(false);
      scrollToBottom();
    });

    return () => unsubscribe();
  }, [recipientId, currentUser]);

  // Mark messages as seen when they come into view
  useEffect(() => {
    if (!recipientId || !currentUser) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const messageId = entry.target.getAttribute('data-message-id');
          const message = messages.find(m => m.id === messageId);
          
          if (message && 
              message.senderId !== currentUser.uid && 
              !message.read) {
            updateDoc(doc(db, 'messages', messageId), {
              read: true,
              readAt: serverTimestamp()
            });
          }
        }
      });
    }, { threshold: 0.5 });

    messages.forEach(msg => {
      const element = document.querySelector(`[data-message-id="${msg.id}"]`);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [messages, currentUser, recipientId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const sendMessage = async () => {
    const trimmed = newMessage.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    setNewMessage('');

    try {
      await addDoc(collection(db, 'messages'), {
        text: trimmed,
        senderId: currentUser.uid,
        senderName: currentUser.displayName || 'You',
        recipientId,
        recipientName,
        participants: [currentUser.uid, recipientId],
        timestamp: serverTimestamp(),
        status: 'sent',
        read: false,
      });
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setIsSending(false);
    }
  };

  const getMessageStatus = (message) => {
    if (!message.status) return null;
    
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', ml: 1 }}>
        <Typography variant="caption" color="textSecondary" sx={{ mr: 0.5 }}>
          {formatTime(message.timestamp)}
        </Typography>
        {message.status === 'sent' && (
          <CheckCircleIcon fontSize="small" color="disabled" />
        )}
        {(message.status === 'delivered' || message.status === 'seen') && (
          <DoneAllIcon 
            fontSize="small" 
            color={message.status === 'seen' ? 'primary' : 'disabled'} 
          />
        )}
      </Box>
    );
  };

  const formatTime = (timestamp) => {
    if (!timestamp?.toDate) return 'Sending...';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!recipientId) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="100%">
        <Typography>Select a user to start messaging</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100%', 
      p: 2 
    }}>
      <Typography variant="h6" sx={{ mb: 2 }}>
        Conversation with {recipientName}
      </Typography>

      <Box sx={{ 
        flex: 1, 
        overflowY: 'auto', 
        mb: 2,
        p: 1,
        bgcolor: 'background.paper',
        borderRadius: 1
      }}>
        {loading ? (
          <Box display="flex" justifyContent="center">
            <CircularProgress size={24} />
          </Box>
        ) : messages.length === 0 ? (
          <Typography color="textSecondary" textAlign="center">
            No messages yet. Say hi!
          </Typography>
        ) : (
          messages.map((msg) => (
            <Box
              key={msg.id}
              data-message-id={msg.id}
              sx={{
                mb: 2,
                display: 'flex',
                flexDirection: 'column',
                alignItems: msg.senderId === currentUser.uid ? 'flex-end' : 'flex-start',
              }}
            >
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: msg.senderId === currentUser.uid ? 'primary.light' : 'grey.200',
                  color: msg.senderId === currentUser.uid ? 'primary.contrastText' : 'text.primary',
                  maxWidth: '75%',
                  wordBreak: 'break-word',
                }}
              >
                <Typography>{msg.text}</Typography>
              </Box>
              {msg.senderId === currentUser.uid ? (
                getMessageStatus(msg)
              ) : (
                <Typography variant="caption" color="textSecondary">
                  {formatTime(msg.timestamp)}
                </Typography>
              )}
            </Box>
          ))
        )}
        <div ref={messagesEndRef} />
      </Box>

      <Box sx={{ display: 'flex', gap: 1 }}>
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Type a message..."
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          multiline
          maxRows={4}
        />
        <Button
          variant="contained"
          onClick={sendMessage}
          disabled={isSending || !newMessage.trim()}
          sx={{ minWidth: 100 }}
        >
          {isSending ? 'Sending...' : 'Send'}
        </Button>
      </Box>
    </Box>
  );
};

export default MessageBox;