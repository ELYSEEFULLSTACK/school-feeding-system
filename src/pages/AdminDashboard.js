import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  AppBar, 
  Toolbar, 
  Typography, 
  Box, 
  Button,
  TextField,
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Badge,
  Menu,
  MenuItem,
  IconButton,
  Divider
} from '@mui/material';
import NotificationsIcon from '@mui/icons-material/Notifications';
import { db, auth } from '../firebase';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  deleteDoc,
  getDoc,
  updateDoc
} from 'firebase/firestore';
import DistrictDashboard from './DistrictDashboard';
import MessageIcon from '../components/messages/MessageIcon';
import ProfileMenu from '../components/ProfileMenu';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [districtsByProvince, setDistrictsByProvince] = useState({});
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [selectedDistrictData, setSelectedDistrictData] = useState(null);
  const [signupEnabled, setSignupEnabled] = useState(false);
  const [allowAdminSignup, setAllowAdminSignup] = useState(false);
  const [allowDistrictSignup, setAllowDistrictSignup] = useState(false);
  const [allowSchoolSignup, setAllowSchoolSignup] = useState(false);
  const [cockpitVisible, setCockpitVisible] = useState(false);
  const [usersVisible, setUsersVisible] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [duplicateUsers, setDuplicateUsers] = useState([]);
  const [adminName, setAdminName] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [anchorEl, setAnchorEl] = useState(null);

  const currentAdminId = auth.currentUser?.uid;

  // Notification menu handlers
  const handleNotificationClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setAnchorEl(null);
  };

  const markAsRead = async (notificationId) => {
    try {
      await updateDoc(doc(db, 'admin', currentAdminId, 'notifications', notificationId), {
        read: true
      });
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    const unreadNotifications = notifications.filter(n => !n.read);
    const batchUpdates = unreadNotifications.map(notification => 
      updateDoc(doc(db, 'admin', currentAdminId, 'notifications', notification.id), {
        read: true
      })
    );
    
    try {
      await Promise.all(batchUpdates);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  };

  useEffect(() => {
    if (!currentAdminId) return;

    // Fetch notifications
    const notificationsRef = collection(db, 'admin', currentAdminId, 'notifications');
    const unsubscribeNotifications = onSnapshot(notificationsRef, (snapshot) => {
      const notifs = [];
      snapshot.forEach(doc => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by timestamp (newest first)
      notifs.sort((a, b) => b.timestamp?.toDate() - a.timestamp?.toDate());
      setNotifications(notifs);
      setUnreadCount(notifs.filter(n => !n.read).length);
    });

    // Fetch admin name
    const fetchAdminName = async () => {
      try {
        const adminDoc = await getDoc(doc(db, 'admin', currentAdminId));
        if (adminDoc.exists()) {
          setAdminName(adminDoc.data().name || '');
        }
      } catch (error) {
        console.error('Error fetching admin name:', error);
      }
    };

    fetchAdminName();

    // Fetch districts
    const fetchDistricts = async () => {
      const districtRef = collection(db, 'admin', currentAdminId, 'district');
      const snapshot = await getDocs(districtRef);
      const provinceGroups = {};

      snapshot.forEach(doc => {
        const data = doc.data();
        const { province, districtName, phone } = data;

        if (!provinceGroups[province]) {
          provinceGroups[province] = [];
        }

        provinceGroups[province].push({
          id: doc.id,
          name: districtName,
          phone,
          data,
        });
      });

      setDistrictsByProvince(provinceGroups);
    };

    fetchDistricts();

    // Fetch settings
    const settingsDocRef = doc(db, 'admin', currentAdminId, 'settings', 'config');
    const unsubscribeSettings = onSnapshot(settingsDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setSignupEnabled(data.signupEnabled || false);
        setAllowAdminSignup(data.allowAdminSignup || false);
        setAllowDistrictSignup(data.allowDistrictSignup || false);
        setAllowSchoolSignup(data.allowSchoolSignup || false);
      }
    });

    return () => {
      unsubscribeNotifications();
      unsubscribeSettings();
    };
  }, [currentAdminId]);

  const toggleSetting = async (field, value) => {
    const settingsDocRef = doc(db, 'admin', currentAdminId, 'settings', 'config');
    try {
      await setDoc(settingsDocRef, { [field]: value }, { merge: true });
    } catch (error) {
      console.error(`Error toggling ${field}:`, error);
    }
  };

  const fetchUsers = async () => {
    const users = [];

    // Admin users
    const adminDocs = await getDocs(collection(db, 'admin'));
    adminDocs.forEach(docSnap => {
      const data = docSnap.data();
      users.push({ 
        ...data, 
        id: docSnap.id, 
        role: 'Admin',
        displayName: data.name || 'Unknown Admin',
        email: data.email || '',
        phone: data.phone || '',
        disabled: data.disabled || false
      });
    });

    // District users
    const districts = await getDocs(collection(db, 'admin', currentAdminId, 'district'));
    for (const d of districts.docs) {
      const districtId = d.id;
      const districtData = d.data();
      users.push({ 
        ...districtData, 
        id: districtId, 
        role: 'District',
        displayName: districtData.districtName || 'Unknown District',
        email: districtData.email || '',
        phone: districtData.phone || '',
        disabled: districtData.disabled || false
      });

      // Schools under district
      const schools = await getDocs(collection(db, 'admin', currentAdminId, 'district', districtId, 'school'));
      schools.forEach(s => {
        const schoolData = s.data();
        users.push({ 
          ...schoolData, 
          id: s.id, 
          role: 'School',
          displayName: schoolData.schoolName || 'Unknown School',
          email: schoolData.email || '',
          phone: schoolData.phone || '',
          disabled: schoolData.disabled || false
        });
      });
    }

    setAllUsers(users);
    setDuplicateUsers(findDuplicates(users));
  };

  const handleSelectUser = (id) => {
    setSelectedUsers(prev =>
      prev.includes(id) ? prev.filter(u => u !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const visibleUsers = filteredUsers.map(u => u.id);
    setSelectedUsers(prev =>
      prev.length === visibleUsers.length ? [] : visibleUsers
    );
  };

  const handleDeleteSelected = async () => {
    const deletePromises = selectedUsers.map(async (id) => {
      const user = allUsers.find(u => u.id === id);
      try {
        if (user.role === 'Admin') {
          await deleteDoc(doc(db, 'admin', id));
        } else if (user.role === 'District') {
          await deleteDoc(doc(db, 'admin', currentAdminId, 'district', id));
        } else if (user.role === 'School') {
          for (const d of Object.keys(districtsByProvince).flatMap(p => districtsByProvince[p])) {
            try {
              await deleteDoc(doc(db, 'admin', currentAdminId, 'district', d.id, 'school', id));
            } catch {}
          }
        }
      } catch (error) {
        console.error('Error deleting user:', error);
      }
    });

    await Promise.all(deletePromises);
    setSelectedUsers([]);
    fetchUsers();
  };

  const handleToggleUserStatus = async (enabled) => {
    const updatePromises = selectedUsers.map(async (id) => {
      const user = allUsers.find(u => u.id === id);
      try {
        if (user.role === 'Admin') {
          await updateDoc(doc(db, 'admin', id), { disabled: !enabled });
        } else if (user.role === 'District') {
          await updateDoc(doc(db, 'admin', currentAdminId, 'district', id), { disabled: !enabled });
        } else if (user.role === 'School') {
          // Find which district this school belongs to
          for (const province of Object.keys(districtsByProvince)) {
            for (const district of districtsByProvince[province]) {
              try {
                const schoolRef = doc(db, 'admin', currentAdminId, 'district', district.id, 'school', id);
                await updateDoc(schoolRef, { disabled: !enabled });
                break; // Break after finding the school
              } catch (error) {
                // School not found in this district, continue searching
                continue;
              }
            }
          }
        }
      } catch (error) {
        console.error('Error updating user status:', error);
      }
    });

    await Promise.all(updatePromises);
    setSelectedUsers([]);
    fetchUsers();
  };

  const findDuplicates = (users) => {
    const map = {};
    const duplicates = [];

    users.forEach(user => {
      const key = user.displayName?.toLowerCase();
      if (!key) return;

      if (!map[key]) {
        map[key] = [];
      }
      map[key].push(user);
    });

    Object.values(map).forEach(group => {
      if (group.length > 1) {
        duplicates.push(...group);
      }
    });

    return duplicates;
  };

  const filteredUsers = (showDuplicates ? duplicateUsers : allUsers).filter(user =>
    user.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.phone?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleMessages = () => navigate('/messages');

  if (selectedDistrict && selectedDistrictData) {
    return (
      <div className="p-4">
        <button
          onClick={() => {
            setSelectedDistrict(null);
            setSelectedDistrictData(null);
          }}
          className="mb-4 px-4 py-2 bg-gray-300 rounded hover:bg-gray-400"
        >
          ← Back to All Districts
        </button>

        <DistrictDashboard
          districtId={selectedDistrict}
          adminId={currentAdminId}
          previewMode={true}
        />
      </div>
    );
  }

  const provinceList = Object.entries(districtsByProvince);

  return (
    <>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            Admin Dashboard
          </Typography>
          <Typography variant="subtitle1" sx={{ mr: 2 }}>
            Hello, {adminName}
          </Typography>
          <MessageIcon onClick={handleMessages} />
          
          {/* Notification Bell */}
          <IconButton color="inherit" onClick={handleNotificationClick}>
            <Badge badgeContent={unreadCount} color="error">
              <NotificationsIcon />
            </Badge>
          </IconButton>
          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleNotificationClose}
            PaperProps={{
              style: {
                maxHeight: '400px',
                width: '350px',
              },
            }}
          >
            <MenuItem onClick={markAllAsRead} disabled={unreadCount === 0}>
              Mark all as read
            </MenuItem>
            <Divider />
            {notifications.length === 0 ? (
              <MenuItem disabled>No notifications</MenuItem>
            ) : (
              notifications.map((notification) => (
                <MenuItem
                  key={notification.id}
                  onClick={() => {
                    markAsRead(notification.id);
                    handleNotificationClose();
                  }}
                  sx={{
                    backgroundColor: notification.read ? 'inherit' : '#f0f7ff',
                    whiteSpace: 'normal',
                    py: 1.5,
                  }}
                >
                  <Box sx={{ width: '100%' }}>
                    <Typography variant="body2" sx={{ fontWeight: notification.read ? 'normal' : 'bold' }}>
                      {notification.message}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      {notification.timestamp?.toDate().toLocaleString()}
                    </Typography>
                  </Box>
                </MenuItem>
              ))
            )}
          </Menu>

          <ProfileMenu role="admin" />
        </Toolbar>
      </AppBar>

      <Box p={6} position="relative" minHeight="100vh" sx={{ background: 'linear-gradient(to bottom, #FFFFF0, #F0F8FF, #F0FFF0)' }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold', mb: 4 }}>
          Admin Dashboard
        </Typography>

        <Box mb={6} display="flex" gap={2}>
          <Button
            variant="contained"
            color="secondary"
            onClick={() => setCockpitVisible(!cockpitVisible)}
            sx={{ px: 6, py: 2 }}
          >
            {cockpitVisible ? 'Hide Onboarding Cockpit' : 'Show Onboarding Cockpit'}
          </Button>

          <Button
            variant="contained"
            color="primary"
            onClick={() => {
              fetchUsers();
              setUsersVisible(!usersVisible);
            }}
            sx={{ px: 6, py: 2 }}
          >
            {usersVisible ? 'Hide Users Management' : 'Show Users Management'}
          </Button>
        </Box>

        {cockpitVisible && (
          <Box mb={10} p={4} borderRadius={1} boxShadow={3} bgcolor="background.paper" border="1px solid #C5CAE9">
            <Typography variant="h6" component="h2" sx={{ fontWeight: 'semibold', mb: 4, color: '#303F9F' }}>
              Onboarding Cockpit
            </Typography>
            <Box display="flex" flexDirection="column" gap={2}>
              {[
                { label: 'Signup Page', field: 'signupEnabled', state: signupEnabled },
                { label: 'Admin Signup', field: 'allowAdminSignup', state: allowAdminSignup },
                { label: 'District Signup', field: 'allowDistrictSignup', state: allowDistrictSignup },
                { label: 'School Signup', field: 'allowSchoolSignup', state: allowSchoolSignup },
              ].map(({ label, field, state }) => (
                <Box key={field} display="flex" alignItems="center" gap={2}>
                  <Typography variant="body1" sx={{ fontWeight: 'medium' }}>{label}:</Typography>
                  <Button
                    variant="contained"
                    onClick={() => toggleSetting(field, !state)}
                    sx={{
                      px: 4,
                      py: 2,
                      backgroundColor: state ? '#2E7D32' : '#616161',
                      '&:hover': {
                        backgroundColor: state ? '#1B5E20' : '#424242',
                      }
                    }}
                  >
                    {state ? 'ON (Visible)' : 'OFF (Hidden)'}
                  </Button>
                </Box>
              ))}
            </Box>
          </Box>
        )}

        {usersVisible && (
          <Box mb={10} p={4} borderRadius={1} boxShadow={3} bgcolor="background.paper" border="1px solid #BBDEFB">
            <Box display="flex" justifyContent="space-between" mb={4}>
              <TextField
                placeholder="Search by name, email or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ width: '33%' }}
                size="small"
              />
              <Box display="flex" gap={1}>
                <Button
                  variant="contained"
                  color="inherit"
                  onClick={handleSelectAll}
                >
                  {selectedUsers.length === filteredUsers.length ? 'Unselect All' : 'Select All'}
                </Button>
                <Button
                  variant="contained"
                  color="success"
                  onClick={() => handleToggleUserStatus(true)}
                  disabled={selectedUsers.length === 0}
                >
                  Enable Selected
                </Button>
                <Button
                  variant="contained"
                  color="warning"
                  onClick={() => handleToggleUserStatus(false)}
                  disabled={selectedUsers.length === 0}
                >
                  Disable Selected
                </Button>
                <Button
                  variant="contained"
                  color="error"
                  onClick={handleDeleteSelected}
                  disabled={selectedUsers.length === 0}
                >
                  Delete Selected
                </Button>
                <Button
                  variant="contained"
                  color="info"
                  onClick={() => setShowDuplicates(!showDuplicates)}
                >
                  {showDuplicates ? 'Hide Duplicates' : 'Show Duplicates'}
                </Button>
              </Box>
            </Box>

            <TableContainer component={Paper}>
              <Table>
                <TableHead sx={{ backgroundColor: '#E3F2FD' }}>
                  <TableRow>
                    <TableCell>Select</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Phone</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredUsers.map(user => (
                    <TableRow key={user.id} sx={{ backgroundColor: user.disabled ? '#ffebee' : 'inherit' }}>
                      <TableCell>
                        <Checkbox
                          checked={selectedUsers.includes(user.id)}
                          onChange={() => handleSelectUser(user.id)}
                        />
                      </TableCell>
                      <TableCell>{user.displayName || '-'}</TableCell>
                      <TableCell>{user.email || '-'}</TableCell>
                      <TableCell>{user.phone || '-'}</TableCell>
                      <TableCell>{user.role}</TableCell>
                      <TableCell>
                        <Box 
                          sx={{ 
                            display: 'inline-block',
                            px: 1,
                            py: 0.5,
                            borderRadius: 1,
                            backgroundColor: user.disabled ? '#f44336' : '#4caf50',
                            color: 'white',
                            fontSize: '0.75rem'
                          }}
                        >
                          {user.disabled ? 'Disabled' : 'Enabled'}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        <Typography variant="h6" component="h2" sx={{ fontWeight: 'semibold', mb: 4 }}>
          Districts by Province
        </Typography>

        {provinceList.map(([province, districts], i) => (
          <Box
            key={province}
            mb={4}
            p={4}
            borderRadius={1}
            boxShadow={1}
            sx={{ 
              backgroundColor: [
                '#FFF9C4', 
                '#BBDEFB', 
                '#C8E6C9', 
                '#FFF59D', 
                '#90CAF9'
              ][i % 5] 
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 'semibold', mb: 2, color: '#0D47A1' }}>
              {province}
            </Typography>
            <List>
              {districts.map((district) => (
                <ListItem
                  key={district.id}
                  secondaryAction={
                    <Typography variant="body2" color="text.secondary">
                      {district.phone}
                    </Typography>
                  }
                  divider
                >
                  <ListItemButton
                    onClick={() => {
                      setSelectedDistrict(district.id);
                      setSelectedDistrictData(district);
                    }}
                  >
                    <ListItemText primary={district.name} />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        ))}
      </Box>
    </>
  );
};

export default AdminDashboard;