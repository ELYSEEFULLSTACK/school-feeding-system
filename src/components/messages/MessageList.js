import React, { useEffect, useState, useMemo } from 'react';
import { db } from '../../firebase';
import { 
  collection, 
  getDocs, 
  doc, 
  getDoc,
  query,
  where,
  orderBy
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import {
  TextField,
  List,
  ListItem,
  ListItemText,
  Typography,
  Divider,
  InputAdornment,
  CircularProgress,
  Box,
  Avatar,
  Badge
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

const MessageList = ({ onSelectUser, selectedUser }) => {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [conversations, setConversations] = useState([]);

  const filteredUsers = useMemo(() => {
    return users.filter(u =>
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.role.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [users, searchTerm]);

  const groupedConversations = useMemo(() => {
    const groups = {};
    
    conversations.forEach(convo => {
      const otherUserId = convo.otherParticipantId;
      
      if (!groups[otherUserId]) {
        groups[otherUserId] = {
          userId: otherUserId,
          userName: convo.otherParticipantName,
          latestMessage: convo,
          unreadCount: 0,
          role: users.find(u => u.id === otherUserId)?.role || ''
        };
      }
      
      if (convo.timestamp?.toDate() > groups[otherUserId].latestMessage.timestamp?.toDate()) {
        groups[otherUserId].latestMessage = convo;
      }
      
      if (!convo.isRead && !convo.isSender) {
        groups[otherUserId].unreadCount += 1;
      }
    });
    
    return Object.values(groups).sort((a, b) => 
      b.latestMessage.timestamp?.toDate() - a.latestMessage.timestamp?.toDate()
    );
  }, [conversations, users]);

  useEffect(() => {
    if (!user) return;

    const fetchConversations = async () => {
      try {
        const conversationsRef = collection(db, 'messages');
        const q = query(
          conversationsRef,
          where('participants', 'array-contains', user.uid),
          orderBy('timestamp', 'desc')
        );
        const querySnapshot = await getDocs(q);
        
        const convos = querySnapshot.docs.map(doc => {
          const data = doc.data();
          const otherParticipantId = data.participants.find(id => id !== user.uid);
          const otherParticipant = users.find(u => u.id === otherParticipantId);
          
          return {
            id: doc.id,
            ...data,
            otherParticipantId,
            otherParticipantName: otherParticipant?.name || 
              (data.senderId === user.uid ? data.recipientName : data.senderName),
            lastMessage: data.text,
            timestamp: data.timestamp,
            isRead: data.read,
            isSender: data.senderId === user.uid
          };
        });
        
        setConversations(convos);
      } catch (error) {
        console.error('Error fetching conversations:', error);
      }
    };

    fetchConversations();
  }, [user, users]);

  useEffect(() => {
    if (!user) {
      setUsers([]);
      setLoading(false);
      return;
    }

    const fetchUsers = async () => {
      try {
        let usersList = [];
        
        if (user.role === 'admin') {
          const districtsSnap = await getDocs(collection(db, `admin/${user.uid}/district`));
          for (const districtDoc of districtsSnap.docs) {
            usersList.push({
              id: districtDoc.id,
              name: districtDoc.data().name || 'District',
              role: 'district',
            });

            const schoolsSnap = await getDocs(
              collection(db, `admin/${user.uid}/district/${districtDoc.id}/school`)
            );
            for (const schoolDoc of schoolsSnap.docs) {
              usersList.push({
                id: schoolDoc.id,
                name: schoolDoc.data().schoolName || 'School',
                role: 'school',
              });
            }
          }
        } 
        else if (user.role === 'district') {
          if (user.adminId) {
            const adminDocRef = doc(db, 'admin', user.adminId);
            const adminSnap = await getDoc(adminDocRef);
            if (adminSnap.exists()) {
              usersList.push({
                id: adminSnap.id,
                name: adminSnap.data().name || 'Admin',
                role: 'admin',
              });
            }
          }

          const schoolsSnap = await getDocs(
            collection(db, `admin/${user.adminId}/district/${user.uid}/school`)
          );
          for (const schoolDoc of schoolsSnap.docs) {
            usersList.push({
              id: schoolDoc.id,
              name: schoolDoc.data().schoolName || 'School',
              role: 'school',
            });
          }
        } 
        else if (user.role === 'school') {
          if (user.adminId) {
            const adminDocRef = doc(db, 'admin', user.adminId);
            const adminSnap = await getDoc(adminDocRef);
            if (adminSnap.exists()) {
              usersList.push({
                id: adminSnap.id,
                name: adminSnap.data().name || 'Admin',
                role: 'admin',
              });
            }
          }

          if (user.adminId && user.parentId) {
            const districtDocRef = doc(db, 'admin', user.adminId, 'district', user.parentId);
            const districtSnap = await getDoc(districtDocRef);
            if (districtSnap.exists()) {
              usersList.push({
                id: districtSnap.id,
                name: districtSnap.data().name || 'District',
                role: 'district',
              });
            }
          }
        }

        setUsers(usersList);
      } catch (error) {
        console.error('Error fetching users:', error);
        setUsers([]);
      } finally {
        setLoading(false);
      }
    };

    setLoading(true);
    fetchUsers();
  }, [user]);

  const handleSelectConversation = (group) => {
    const otherUser = {
      id: group.userId,
      name: group.userName,
      role: group.role
    };
    onSelectUser(otherUser, group.latestMessage.id);
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={2}>
        <CircularProgress size={24} />
      </Box>
    );
  }

  return (
    <div style={{ padding: '1rem' }}>
      <TextField
        fullWidth
        variant="outlined"
        placeholder="Search users..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
        sx={{ mb: 2 }}
      />

      <Typography variant="h6" sx={{ mb: 1 }}>Conversations</Typography>
      <List dense sx={{ maxHeight: 200, overflow: 'auto', mb: 2 }}>
        {groupedConversations.map((group) => (
          <React.Fragment key={group.userId}>
            <ListItem
              onClick={() => handleSelectConversation(group)}
              selected={selectedUser?.id === group.userId}
              sx={{ 
                bgcolor: group.unreadCount > 0 ? 'action.selected' : 'inherit',
                position: 'relative',
                cursor: 'pointer'
              }}
            >
              <Badge
                badgeContent={group.unreadCount}
                color="primary"
                invisible={group.unreadCount === 0}
                sx={{ mr: 2 }}
              >
                <Avatar sx={{ width: 32, height: 32 }}>
                  {group.userName?.charAt(0) || 'U'}
                </Avatar>
              </Badge>
              <ListItemText
                primary={group.userName}
                secondary={group.latestMessage.lastMessage}
                secondaryTypographyProps={{
                  noWrap: true,
                  color: group.unreadCount > 0 ? 'text.primary' : 'text.secondary'
                }}
              />
              <Typography variant="caption" color="text.secondary">
                {group.latestMessage.timestamp?.toDate().toLocaleTimeString([], { 
                  hour: '2-digit', 
                  minute: '2-digit' 
                })}
              </Typography>
            </ListItem>
            <Divider />
          </React.Fragment>
        ))}
      </List>

      <Typography variant="h6" sx={{ mb: 1 }}>Users</Typography>
      <List dense sx={{ maxHeight: 300, overflow: 'auto' }}>
        {filteredUsers.map((u) => (
          <React.Fragment key={u.id}>
            <ListItem
              onClick={() => onSelectUser(u)}
              selected={selectedUser?.id === u.id}
              sx={{ cursor: 'pointer' }}
            >
              <Avatar sx={{ width: 32, height: 32, mr: 2 }}>
                {u.name.charAt(0)}
              </Avatar>
              <ListItemText
                primary={u.name}
                secondary={u.role}
              />
            </ListItem>
            <Divider />
          </React.Fragment>
        ))}
      </List>
    </div>
  );
};

export default MessageList;