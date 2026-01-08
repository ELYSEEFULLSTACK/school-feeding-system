import React, { useState, useEffect } from 'react';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import Badge from '@mui/material/Badge';
import IconButton from '@mui/material/IconButton';
import { db, auth } from '../../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

const MessageIcon = ({ onClick }) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const currentUser = auth.currentUser;

  useEffect(() => {
    if (!currentUser) return;

    const messagesRef = collection(db, 'messages');
    const q = query(
      messagesRef,
      where('participants', 'array-contains', currentUser.uid),
      where('read', '==', false),
      where('senderId', '!=', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setUnreadCount(snapshot.docs.length);
    });

    return () => unsubscribe();
  }, [currentUser]);

  return (
    <IconButton 
      color="inherit" 
      onClick={onClick} 
      aria-label="messages"
      sx={{
        position: 'relative',
        '& .MuiBadge-badge': {
          right: 3,
          top: 8,
          padding: '0 4px',
          minWidth: '20px',
          height: '20px',
          borderRadius: '10px',
          fontSize: '0.75rem',
          backgroundColor: '#f44336',
          color: 'white',
          fontWeight: 'bold'
        }
      }}
    >
      <Badge 
        badgeContent={unreadCount > 0 ? unreadCount : null} 
        color="error"
        max={99}
        invisible={unreadCount === 0}
      >
        <MailOutlineIcon />
      </Badge>
    </IconButton>
  );
};

export default MessageIcon;