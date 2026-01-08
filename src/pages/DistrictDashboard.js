import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Divider,
  TextField,
  AppBar,
  Toolbar,
  Badge,
  Menu,
  MenuItem,
  IconButton,
  ListItemIcon,
  ListItemText
} from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { collection, getDocs, doc, getDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db, functions } from '../firebase';
import _ from 'lodash';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { httpsCallable } from 'firebase/functions';
import MessageIcon from '../components/messages/MessageIcon';
import ProfileMenu from '../components/ProfileMenu';
import NotificationsIcon from '@mui/icons-material/Notifications';
import CircleNotificationsIcon from '@mui/icons-material/CircleNotifications';
import MarkAsReadIcon from '@mui/icons-material/DoneAll';

function DistrictDashboard({ previewMode = false, adminId = null, districtId = null }) {
  const { user, userRole } = useAuth();
  const navigate = useNavigate();

  // Navigation state
  const [activeView, setActiveView] = useState('dashboard');

  // School management state
  const [schools, setSchools] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSchool, setSelectedSchool] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [useLogs, setUseLogs] = useState([]);

  // Verification link state
  const [verificationLink, setVerificationLink] = useState('');
  const [loadingLink, setLoadingLink] = useState(false);
  const [errorLink, setErrorLink] = useState('');
  const [autoAdminId, setAutoAdminId] = useState('');
  const [autoDistrictId, setAutoDistrictId] = useState('');

  // District name state
  const [districtName, setDistrictName] = useState('');

  // Notification state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationAnchor, setNotificationAnchor] = useState(null);

  // Fetch admin, district IDs and district name
  useEffect(() => {
    if (!user) return;

    async function fetchIdsAndName() {
      try {
        const adminSnap = await getDocs(collection(db, 'admin'));
        for (const adminDoc of adminSnap.docs) {
          const districtRef = doc(db, `admin/${adminDoc.id}/district/${user.uid}`);
          const districtSnap = await getDoc(districtRef);
          if (districtSnap.exists()) {
            setAutoAdminId(adminDoc.id);
            setAutoDistrictId(user.uid);
            setDistrictName(districtSnap.data().districtName || '');
            return;
          }
        }
        setErrorLink('District document not found for this user.');
      } catch (err) {
        setErrorLink('Failed to fetch district info: ' + err.message);
      }
    }

    fetchIdsAndName();
  }, [user]);

  // Fetch notifications
  useEffect(() => {
    if (!autoAdminId || !autoDistrictId) return;

    const notificationsRef = collection(db, `admin/${autoAdminId}/district/${autoDistrictId}/notifications`);
    const unsubscribe = onSnapshot(notificationsRef, (snapshot) => {
      const notifs = [];
      snapshot.forEach(doc => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by timestamp descending
      notifs.sort((a, b) => b.timestamp?.toDate() - a.timestamp?.toDate());
      setNotifications(notifs);
      setUnreadCount(notifs.filter(n => !n.read).length);
    });

    return () => unsubscribe();
  }, [autoAdminId, autoDistrictId]);

  // Notification handlers
  const handleNotificationClick = (event) => {
    setNotificationAnchor(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setNotificationAnchor(null);
  };

  const markAsRead = async (notificationId) => {
    try {
      await updateDoc(
        doc(db, `admin/${autoAdminId}/district/${autoDistrictId}/notifications/${notificationId}`),
        { read: true }
      );
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      const unreadNotifications = notifications.filter(n => !n.read);
      const batch = unreadNotifications.map(notif => 
        updateDoc(
          doc(db, `admin/${autoAdminId}/district/${autoDistrictId}/notifications/${notif.id}`),
          { read: true }
        )
      );
      await Promise.all(batch);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  };

  // Navigation handlers
  const handleCompareStock = () => navigate('/district/compare-stock');
  const handleManageOrders = () => navigate('/district/orders');
  const handleShowSchools = () => setActiveView('schools');
  const handleSupplyDeliveryControl = () => navigate('/district/supply-delivery-control');
  const handleMessages = () => navigate('/messages');

  const handleGenerateLink = async () => {
    setLoadingLink(true);
    setErrorLink('');
    setVerificationLink('');

    try {
      const generateLink = httpsCallable(functions, 'generateVerificationLink');
      const result = await generateLink({ adminId: autoAdminId, districtId: autoDistrictId });
      setVerificationLink(result.data.link || result.data.url);
    } catch (err) {
      console.error('Error generating verification link:', err);
      setErrorLink(err.message || 'Failed to generate link');
    } finally {
      setLoadingLink(false);
    }
  };

  // School management functions
  const fetchSchools = useCallback(async () => {
    if (!user && !previewMode) return;

    let path;

    if (previewMode && adminId && districtId) {
      path = `admin/${adminId}/district/${districtId}/school`;
    } else if (userRole === 'district') {
      const adminSnap = await getDocs(collection(db, 'admin'));

      for (const adminDoc of adminSnap.docs) {
        const districtRef = doc(db, `admin/${adminDoc.id}/district/${user.uid}`);
        const districtDoc = await getDoc(districtRef);

        if (districtDoc.exists()) {
          path = `admin/${adminDoc.id}/district/${user.uid}/school`;
          break;
        }
      }
    }

    if (!path) return;

    const schoolSnap = await getDocs(collection(db, path));
    const schoolList = schoolSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    setSchools(schoolList);
  }, [user, previewMode, adminId, districtId, userRole]);

  const fetchInventory = async (schoolId) => {
    let path;

    if (previewMode && adminId && districtId) {
      path = `admin/${adminId}/district/${districtId}/school/${schoolId}/inventory`;
    } else {
      const adminSnap = await getDocs(collection(db, 'admin'));

      for (const adminDoc of adminSnap.docs) {
        const districtRef = doc(db, `admin/${adminDoc.id}/district/${user.uid}`);
        const districtDoc = await getDoc(districtRef);

        if (districtDoc.exists()) {
          path = `admin/${adminDoc.id}/district/${user.uid}/school/${schoolId}/inventory`;
          break;
        }
      }
    }

    const snapshot = await getDocs(collection(db, path));
    setInventory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
  };

  const fetchUseLogs = async (schoolId) => {
    let path;

    if (previewMode && adminId && districtId) {
      path = `admin/${adminId}/district/${districtId}/school/${schoolId}/use_log`;
    } else {
      const adminSnap = await getDocs(collection(db, 'admin'));

      for (const adminDoc of adminSnap.docs) {
        const districtRef = doc(db, `admin/${adminDoc.id}/district/${user.uid}`);
        const districtDoc = await getDoc(districtRef);

        if (districtDoc.exists()) {
          path = `admin/${adminDoc.id}/district/${user.uid}/school/${schoolId}/use_log`;
          break;
        }
      }
    }

    const snapshot = await getDocs(collection(db, path));
    const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    logs.sort((a, b) => b.done_at?.toDate?.() - a.done_at?.toDate?.());
    setUseLogs(logs);
  };

  const handleSchoolClick = async (school) => {
    setSelectedSchool(school);
    await fetchInventory(school.id);
    await fetchUseLogs(school.id);
  };

  const handleClose = () => {
    setSelectedSchool(null);
    setInventory([]);
    setUseLogs([]);
  };

  const handleDownloadPDF = () => {
    if (!selectedSchool) return;

    const doc = new jsPDF();

    doc.setFontSize(16);
    doc.text(`Inventory & Use Log for ${selectedSchool.schoolName}`, 14, 20);

    doc.setFontSize(14);
    doc.text('Inventory', 14, 30);
    const inventoryRows = inventory.map(item => [
      item.item,
      item.quantity,
      item.unit,
      item.updated_at?.toDate ? item.updated_at.toDate().toLocaleString() : '',
    ]);
    autoTable(doc, {
      startY: 35,
      head: [['Item', 'Quantity', 'Unit', 'Last Updated']],
      body: inventoryRows,
      theme: 'striped',
    });

    const useLogRows = useLogs.map(log => [
      log.item,
      log.quantity,
      log.unit,
      log.action,
      log.done_at?.toDate ? log.done_at.toDate().toLocaleString() : '',
    ]);
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 10,
      head: [['Item', 'Quantity', 'Unit', 'Action', 'Date']],
      body: useLogRows,
      theme: 'striped',
    });

    doc.save(`${selectedSchool.schoolName}_report.pdf`);
  };

  useEffect(() => {
    if (activeView === 'schools') {
      fetchSchools();
    }
  }, [activeView, fetchSchools]);

  const filteredSchools = schools.filter(s =>
    s.schoolName?.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const groupedBySector = _.groupBy(filteredSchools, s => s.sector || 'Unknown');

  return (
    <>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            District Dashboard
          </Typography>
          <Typography variant="subtitle1" sx={{ mr: 2 }}>
            Hello, {districtName}
          </Typography>
          <MessageIcon onClick={handleMessages} />
          
          {/* Notification Bell with Badge */}
          <IconButton color="inherit" onClick={handleNotificationClick}>
            <Badge badgeContent={unreadCount} color="error">
              <NotificationsIcon />
            </Badge>
          </IconButton>
          
          <Menu
            anchorEl={notificationAnchor}
            open={Boolean(notificationAnchor)}
            onClose={handleNotificationClose}
            PaperProps={{
              style: {
                maxHeight: '60vh',
                width: '400px',
              },
            }}
          >
            <MenuItem onClick={markAllAsRead}>
              <ListItemIcon>
                <MarkAsReadIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Mark all as read</ListItemText>
            </MenuItem>
            <Divider />
            
            {notifications.length === 0 ? (
              <MenuItem disabled>No notifications</MenuItem>
            ) : (
              notifications.map((notification) => (
                <MenuItem 
                  key={notification.id} 
                  onClick={() => markAsRead(notification.id)}
                  sx={{
                    backgroundColor: notification.read ? 'inherit' : 'action.selected',
                    '&:hover': {
                      backgroundColor: 'action.hover',
                    },
                  }}
                >
                  <ListItemIcon>
                    {notification.read ? (
                      <NotificationsIcon fontSize="small" />
                    ) : (
                      <CircleNotificationsIcon color="primary" fontSize="small" />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={notification.message}
                    secondary={notification.timestamp?.toDate().toLocaleString()}
                    primaryTypographyProps={{
                      fontWeight: notification.read ? 'normal' : 'bold',
                    }}
                  />
                </MenuItem>
              ))
            )}
          </Menu>
          
          <ProfileMenu role="district" />
        </Toolbar>
      </AppBar>
      
      {/* Rest of the component remains the same */}
      <Box p={4} position="relative" minHeight="100vh">
        {activeView === 'dashboard' ? (
          <div className="p-4">
            <Typography variant="h5" mb={4}>
              District Dashboard
            </Typography>

            <Box display="flex" gap={2} mb={4} flexWrap="wrap">
              <Button
                variant="contained"
                color="primary"
                onClick={handleCompareStock}
                sx={{ px: 4, py: 2 }}
              >
                Compare Stock
              </Button>

              <Button
                variant="contained"
                color="success"
                onClick={handleManageOrders}
                sx={{ px: 4, py: 2 }}
              >
                Manage Orders
              </Button>

              <Button
                variant="contained"
                color="secondary"
                onClick={handleShowSchools}
                sx={{ px: 4, py: 2 }}
              >
                Manage Schools
              </Button>

              <Button
                variant="contained"
                color="info"
                onClick={handleSupplyDeliveryControl}
                sx={{ px: 4, py: 2 }}
              >
                Supply Delivery Control
              </Button>
            </Box>

            <Box mb={4}>
              <Button
                variant="contained"
                color="info"
                onClick={handleGenerateLink}
                disabled={loadingLink || !autoAdminId || !autoDistrictId}
                sx={{ px: 4, py: 2 }}
              >
                {loadingLink ? 'Generating...' : 'Generate Verification Link'}
              </Button>

              {verificationLink && (
                <Typography mt={2} sx={{ wordBreak: 'break-word' }}>
                  Link: <a href={verificationLink} target="_blank" rel="noopener noreferrer">
                    {verificationLink}
                  </a>
                </Typography>
              )}

              {errorLink && (
                <Typography color="error" mt={2}>
                  {errorLink}
                </Typography>
              )}
            </Box>

          </div>
        ) : (
          <>
            <Button 
              variant="outlined" 
              onClick={() => setActiveView('dashboard')}
              sx={{ mb: 3 }}
            >
              Back to Dashboard
            </Button>

            <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
              <Typography variant="h6">
                Schools Under District (Grouped by Sector)
              </Typography>
            </Box>

            <TextField
              label="Search Schools"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by school name..."
              size="small"
              sx={{ width: 300, mb: 2 }}
            />

            {!selectedSchool && (
              <Box display="flex" flexWrap="wrap" gap={4}>
                {Object.entries(groupedBySector).map(([sector, schools]) => (
                  <Box key={sector} minWidth={200}>
                    <Typography fontWeight="bold" gutterBottom>
                      {sector}
                    </Typography>
                    {schools.map((school) => (
                      <Button
                        key={school.id}
                        variant="outlined"
                        sx={{ mb: 1, width: '100%' }}
                        onClick={() => handleSchoolClick(school)}
                      >
                        {school.schoolName}
                      </Button>
                    ))}
                  </Box>
                ))}
              </Box>
            )}

            {selectedSchool && (
              <>
                <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
                  <Button onClick={handleClose} color="error">Close</Button>
                  <Typography variant="h6">
                    Inventory and Usage Logs for {selectedSchool.schoolName}
                  </Typography>
                  <Button onClick={handleDownloadPDF} color="success">Download PDF</Button>
                </Box>

                <Box mt={2}>
                  <Typography variant="h6" gutterBottom>Inventory</Typography>
                  <TableContainer component={Paper}>
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableCell>Item</TableCell>
                          <TableCell>Quantity</TableCell>
                          <TableCell>Unit</TableCell>
                          <TableCell>Last Updated</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {inventory.map(item => (
                          <TableRow key={item.id}>
                            <TableCell>{item.item}</TableCell>
                            <TableCell>{item.quantity}</TableCell>
                            <TableCell>{item.unit}</TableCell>
                            <TableCell>{item.updated_at?.toDate().toLocaleString()}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>

                <Divider sx={{ my: 4 }} />

                <Box>
                  <Typography variant="h6" gutterBottom>Usage Log</Typography>
                  <TableContainer component={Paper}>
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableCell>Item</TableCell>
                          <TableCell>Quantity</TableCell>
                          <TableCell>Unit</TableCell>
                          <TableCell>Action</TableCell>
                          <TableCell>Date</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {useLogs.map(log => (
                          <TableRow key={log.id}>
                            <TableCell>{log.item}</TableCell>
                            <TableCell>{log.quantity}</TableCell>
                            <TableCell>{log.unit}</TableCell>
                            <TableCell>{log.action}</TableCell>
                            <TableCell>{log.done_at?.toDate().toLocaleString()}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              </>
            )}
          </>
        )}
      </Box>
    </>
  );
}

export default DistrictDashboard;