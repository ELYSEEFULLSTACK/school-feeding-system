import React, { useEffect, useState } from 'react';
import { Badge, IconButton, Menu, MenuItem } from '@mui/material';
import NotificationsIcon from '@mui/icons-material/Notifications';
import { collection, query, where, orderBy, onSnapshot, updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

const NotificationBell = ({ role }) => {
  const { user } = useAuth();
  const [anchorEl, setAnchorEl] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;

    let q;
    if (role === 'school') {
      q = query(
        collection(db, 'notifications'),
        where('recipientId', '==', user.uid),
        where('type', '==', 'orderApproved'),
        orderBy('createdAt', 'desc')
      );
    } else if (role === 'district') {
      q = query(
        collection(db, 'notifications'),
        where('recipientId', '==', user.uid),
        where('type', 'in', ['newOrder', 'orderReceived', 'quantityMismatch']),
        orderBy('createdAt', 'desc')
      );
    } else if (role === 'admin') {
      q = query(
        collection(db, 'notifications'),
        where('type', 'in', ['newAdmin', 'newDistrict', 'newSchool']),
        orderBy('createdAt', 'desc')
      );
    }

    const unsub = onSnapshot(q, snapshot => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setNotifications(list);
      setUnreadCount(list.filter(n => !n.read).length);
    });

    return () => unsub();
  }, [role, user]);

  const handleOpen = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const markAsRead = async (id) => {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  };

  return (
    <>
      <IconButton onClick={handleOpen} color="inherit">
        <Badge badgeContent={unreadCount} color="error">
          <NotificationsIcon />
        </Badge>
      </IconButton>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose}>
        {notifications.length === 0 && <MenuItem>No new notifications</MenuItem>}
        {notifications.map(n => (
          <MenuItem key={n.id} onClick={() => markAsRead(n.id)}>
            {n.message}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};

export default NotificationBell;
