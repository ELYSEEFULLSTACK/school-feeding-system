import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  TextField,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  MenuItem,
  AppBar,
  Toolbar,
  Badge,
  Menu,
  IconButton,
  Divider
} from '@mui/material';
import NotificationsIcon from '@mui/icons-material/Notifications';
import { useAuth } from '../context/AuthContext';
import {
  collection,
  collectionGroup,
  getDocs,
  addDoc,
  doc,
  updateDoc,
  deleteDoc, // Added deleteDoc import
  serverTimestamp,
  query,
  where,
  orderBy,
  getDoc,
  onSnapshot
} from 'firebase/firestore';
import { db } from '../firebase';
import MessageIcon from '../components/messages/MessageIcon';
import ProfileMenu from '../components/ProfileMenu';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const units = ['Kg', 'Liters', 'Pieces'];

function SchoolDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // View state
  const [activeView, setActiveView] = useState('dashboard');

  // Stock management states
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('Kg');
  const [inventory, setInventory] = useState([]);
  const [useLog, setUseLog] = useState([]);
  const [inventorySearch, setInventorySearch] = useState('');
  const [orders, setOrders] = useState([]);
  const [schoolName, setSchoolName] = useState('');

  // Notification states
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [anchorEl, setAnchorEl] = useState(null);

  // Loading states for form submissions
  const [isAddingStock, setIsAddingStock] = useState(false);
  const [isUsingStock, setIsUsingStock] = useState(false);

  // Get adminId, districtId and schoolId from user object
  const adminId = user?.adminId;
  const districtId = user?.parentId;
  const schoolId = user?.uid;

  // Firestore references
  const inventoryRef = adminId && districtId && schoolId
    ? collection(db, 'admin', adminId, 'district', districtId, 'school', schoolId, 'inventory')
    : null;

  const useLogRef = adminId && districtId && schoolId
    ? collection(db, 'admin', adminId, 'district', districtId, 'school', schoolId, 'use_log')
    : null;

  const notificationsRef = adminId && districtId && schoolId
    ? collection(db, 'admin', adminId, 'district', districtId, 'school', schoolId, 'notifications')
    : null;

  // Notification menu handlers
  const handleNotificationClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setAnchorEl(null);
  };

  const markAsRead = async (notificationId) => {
    try {
      await updateDoc(doc(notificationsRef, notificationId), {
        read: true
      });
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    const unreadNotifications = notifications.filter(n => !n.read);
    const batchUpdates = unreadNotifications.map(notification => 
      updateDoc(doc(notificationsRef, notification.id), {
        read: true
      })
    );
    
    try {
      await Promise.all(batchUpdates);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  };

  // Fetch school name
  useEffect(() => {
    if (!adminId || !districtId || !schoolId) return;

    const fetchSchoolName = async () => {
      try {
        const schoolRef = doc(db, 'admin', adminId, 'district', districtId, 'school', schoolId);
        const schoolSnap = await getDoc(schoolRef);
        if (schoolSnap.exists()) {
          setSchoolName(schoolSnap.data().schoolName || '');
        }
      } catch (error) {
        console.error('Error fetching school name:', error);
      }
    };

    fetchSchoolName();
  }, [adminId, districtId, schoolId]);

  // Fetch notifications
  useEffect(() => {
    if (!notificationsRef) return;

    const unsubscribe = onSnapshot(notificationsRef, (snapshot) => {
      const notifs = [];
      snapshot.forEach(doc => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by timestamp (newest first)
      notifs.sort((a, b) => b.timestamp?.toDate() - a.timestamp?.toDate());
      setNotifications(notifs);
      setUnreadCount(notifs.filter(n => !n.read).length);
    });

    return () => unsubscribe();
  }, [notificationsRef]);

  // Navigation handlers
  const handleMessages = () => navigate('/messages');
  const handleMakeOrder = () => navigate('/school/order');
  const handleConfirmDelivery = () => navigate('/school/confirm-delivery');
  const handleShowStockManagement = () => setActiveView('stock');
  const handleShowDashboard = () => setActiveView('dashboard');
  const handleShowOrderProgress = () => setActiveView('orders');

  // Fetch inventory data
  const fetchInventory = useCallback(async () => {
    if (!inventoryRef) return;
    const snapshot = await getDocs(inventoryRef);
    const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    setInventory(items);
  }, [inventoryRef]);

  // Fetch use_log data
  const fetchUseLog = useCallback(async () => {
    if (!useLogRef) return;
    const snapshot = await getDocs(useLogRef);
    const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    setUseLog(logs);
  }, [useLogRef]);

  // Fetch orders for this school
  const fetchOrders = useCallback(async () => {
    if (!schoolId) return;
    try {
      const ordersQuery = query(
        collectionGroup(db, 'orders'),
        where('schoolId', '==', schoolId),
        orderBy('createdAt', 'desc')
      );
      const snapshot = await getDocs(ordersQuery);
      const ordersData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setOrders(ordersData);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  }, [schoolId]);

  // On mount or user change, fetch data
  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    
    if (activeView === 'stock') {
      fetchInventory();
      fetchUseLog();
    } else if (activeView === 'orders') {
      fetchOrders();
    }
  }, [user, fetchInventory, fetchUseLog, fetchOrders, navigate, activeView]);

  if (!user) return null;

  // Stock management handlers
  const handleAddStock = async () => {
    if (isAddingStock) return;
    if (!itemName || !quantity || !unit) {
      alert('Please fill all fields');
      return;
    }

    setIsAddingStock(true);
    
    try {
      const existing = inventory.find(
        inv => inv.item.toLowerCase() === itemName.toLowerCase() && inv.unit === unit
      );

      if (existing) {
        const invDocRef = doc(inventoryRef, existing.id);
        await updateDoc(invDocRef, {
          quantity: Number(existing.quantity) + Number(quantity),
          updated_at: serverTimestamp(),
        });
      } else {
        await addDoc(inventoryRef, {
          item: itemName,
          quantity: Number(quantity),
          unit,
          updated_at: serverTimestamp(),
        });
      }

      await addDoc(useLogRef, {
        action: 'add',
        item: itemName,
        quantity: Number(quantity),
        unit,
        done_at: serverTimestamp(),
      });

      setItemName('');
      setQuantity('');
      setUnit('Kg');
      await fetchInventory();
      await fetchUseLog();
    } catch (error) {
      console.error('Error adding stock:', error);
      alert('Failed to add stock. Please try again.');
    } finally {
      setIsAddingStock(false);
    }
  };

  const handleUseStock = async () => {
    if (isUsingStock) return;
    if (!itemName || !quantity || !unit) {
      alert('Please fill all fields');
      return;
    }

    setIsUsingStock(true);
    
    try {
      const existing = inventory.find(
        inv => inv.item.toLowerCase() === itemName.toLowerCase() && inv.unit === unit
      );

      if (!existing) {
        alert('Item not found in inventory');
        return;
      }

      if (Number(existing.quantity) < Number(quantity)) {
        alert('Not enough quantity in stock');
        return;
      }

      const invDocRef = doc(inventoryRef, existing.id);
      const newQuantity = Number(existing.quantity) - Number(quantity);

      if (newQuantity <= 0) {
        // Delete the item if quantity reaches zero or below
        await deleteDoc(invDocRef);
        
        // Add special log for deletion
        await addDoc(useLogRef, {
          action: 'delete',
          item: itemName,
          quantity: Number(quantity),
          unit,
          note: 'Item deleted (quantity reached zero)',
          done_at: serverTimestamp(),
        });
      } else {
        // Normal update if quantity remains positive
        await updateDoc(invDocRef, {
          quantity: newQuantity,
          updated_at: serverTimestamp(),
        });

        await addDoc(useLogRef, {
          action: 'use',
          item: itemName,
          quantity: Number(quantity),
          unit,
          done_at: serverTimestamp(),
        });
      }

      setItemName('');
      setQuantity('');
      setUnit('Kg');
      await fetchInventory();
      await fetchUseLog();
    } catch (error) {
      console.error('Error using stock:', error);
      alert('Failed to use stock. Please try again.');
    } finally {
      setIsUsingStock(false);
    }
  };

  // Filter inventory by search term
  const filteredInventory = inventory.filter(item =>
    item.item.toLowerCase().includes(inventorySearch.toLowerCase())
  );

  // Generate PDF for current inventory
  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    doc.text('Current Inventory', 14, 16);

    const tableData = filteredInventory.map(item => [
      item.item,
      item.quantity,
      item.unit,
      item.updated_at?.toDate ? item.updated_at.toDate().toLocaleString() : '',
    ]);

    autoTable(doc, {
      head: [['Item', 'Quantity', 'Unit', 'Last Updated']],
      body: tableData,
      startY: 20,
    });

    doc.save('inventory.pdf');
  };

  // Color styles based on status
  const getOrderRowStyle = (order) => {
    if (order.status === 'rejected')
      return { backgroundColor: '#f44336', color: 'white' }; // red
    if (order.status === 'approved' && order.received)
      return { backgroundColor: '#4caf50', color: 'white' }; // green
    if (order.status === 'approved') return { backgroundColor: '#ffeb3b' }; // yellow
    if (order.status === 'pending')
      return { backgroundColor: '#2196f3', color: 'white' }; // blue
    return {};
  };

  return (
    <>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            School Dashboard
          </Typography>
          <Typography variant="subtitle1" sx={{ mr: 2 }}>
            Hello, {schoolName}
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

          <ProfileMenu role="school" />
        </Toolbar>
      </AppBar>
      
      <Box p={4} position="relative" minHeight="90vh">
        {activeView === 'dashboard' ? (
          <div className="p-4">
            <Typography variant="h5" mb={4}>
              School Dashboard
            </Typography>

            <Box display="flex" gap={2} mb={4} flexWrap="wrap">
              <Button
                variant="contained"
                color="primary"
                onClick={handleMakeOrder}
                sx={{ px: 4, py: 2 }}
              >
                Make Order
              </Button>

              <Button
                variant="contained"
                color="secondary"
                onClick={handleConfirmDelivery}
                sx={{ px: 4, py: 2 }}
              >
                Confirm Delivery
              </Button>

              <Button
                variant="contained"
                color="info"
                onClick={handleShowStockManagement}
                sx={{ px: 4, py: 2 }}
              >
                Manage Stock
              </Button>

              <Button
                variant="contained"
                color="success"
                onClick={handleShowOrderProgress}
                sx={{ px: 4, py: 2 }}
              >
                Order Progress
              </Button>
            </Box>
          </div>
        ) : activeView === 'stock' ? (
          <>
            <Button 
              variant="outlined" 
              onClick={handleShowDashboard}
              sx={{ mb: 3 }}
            >
              Back to Dashboard
            </Button>

            {/* Add Stock Section */}
            <Paper sx={{ p: 3, mb: 4 }}>
              <Typography variant="h6" mb={2}>Add Stock</Typography>
              <TextField
                label="Item Name"
                value={itemName}
                onChange={e => setItemName(e.target.value)}
                size="small"
                sx={{ mr: 2, mb: 2, width: 200 }}
              />
              <TextField
                label="Quantity"
                type="number"
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                size="small"
                sx={{ mr: 2, mb: 2, width: 100 }}
              />
              <TextField
                label="Unit"
                select
                value={unit}
                onChange={e => setUnit(e.target.value)}
                size="small"
                sx={{ mr: 2, mb: 2, width: 120 }}
              >
                {units.map(option => (
                  <MenuItem key={option} value={option}>{option}</MenuItem>
                ))}
              </TextField>
              <Button 
                variant="contained" 
                size="small" 
                onClick={handleAddStock}
                disabled={!itemName || !quantity || !unit || isAddingStock}
              >
                {isAddingStock ? 'Adding...' : 'Add Stock'}
              </Button>
            </Paper>

            {/* Use Stock Section */}
            <Paper sx={{ p: 3, mb: 4 }}>
              <Typography variant="h6" mb={2}>Use Stock</Typography>
              <TextField
                label="Item"
                select
                value={itemName}
                onChange={e => setItemName(e.target.value)}
                size="small"
                sx={{ mr: 2, mb: 2, width: 200 }}
              >
                {inventory.map(item => (
                  <MenuItem key={item.id} value={item.item}>{item.item}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Quantity"
                type="number"
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                size="small"
                sx={{ mr: 2, mb: 2, width: 100 }}
              />
              <TextField
                label="Unit"
                select
                value={unit}
                onChange={e => setUnit(e.target.value)}
                size="small"
                sx={{ mr: 2, mb: 2, width: 120 }}
              >
                {units.map(option => (
                  <MenuItem key={option} value={option}>{option}</MenuItem>
                ))}
              </TextField>
              <Button 
                variant="contained" 
                color="error" 
                size="small" 
                onClick={handleUseStock}
                disabled={!itemName || !quantity || !unit || isUsingStock}
              >
                {isUsingStock ? 'Processing...' : 'Use Stock'}
              </Button>
            </Paper>

            {/* Inventory Search & Download PDF */}
            <Box display="flex" justifyContent="space-between" mb={1}>
              <Typography variant="h6">Current Inventory</Typography>
              <Box display="flex" gap={2}>
                <TextField
                  size="small"
                  placeholder="Search Inventory..."
                  value={inventorySearch}
                  onChange={e => setInventorySearch(e.target.value)}
                  sx={{ width: 200 }}
                />
                <Button variant="outlined" size="small" onClick={handleDownloadPDF}>
                  Download PDF
                </Button>
              </Box>
            </Box>

            {/* Inventory Table */}
            <TableContainer component={Paper} sx={{ mb: 4 }}>
              <Table>
                <TableHead
                  sx={{
                    backgroundColor: '#1976d2',
                    '& th': { color: 'white', fontWeight: 'bold' },
                  }}
                >
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell>Quantity</TableCell>
                    <TableCell>Unit</TableCell>
                    <TableCell>Last Updated</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredInventory.map(item => (
                    <TableRow key={item.id}>
                      <TableCell>{item.item}</TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>{item.unit}</TableCell>
                      <TableCell>
                        {item.updated_at?.toDate
                          ? item.updated_at.toDate().toLocaleString()
                          : ''}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {/* Use Log Table */}
            <Typography variant="h6" mb={2}>Use Log</Typography>
            <TableContainer component={Paper}>
              <Table>
                <TableHead
                  sx={{
                    backgroundColor: '#2e7d32',
                    '& th': { color: 'white', fontWeight: 'bold' },
                  }}
                >
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Item</TableCell>
                    <TableCell>Quantity</TableCell>
                    <TableCell>Unit</TableCell>
                    <TableCell>Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {useLog
                    .slice()
                    .sort((a, b) => (b.done_at?.seconds || 0) - (a.done_at?.seconds || 0))
                    .map(log => (
                      <TableRow key={log.id}>
                        <TableCell>
                          {log.done_at?.toDate
                            ? log.done_at.toDate().toLocaleString()
                            : ''}
                        </TableCell>
                        <TableCell>{log.item}</TableCell>
                        <TableCell>{log.quantity}</TableCell>
                        <TableCell>{log.unit}</TableCell>
                        <TableCell>{log.action}</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        ) : (
          // Order progress view
          <>
            <Button variant="outlined" onClick={handleShowDashboard} sx={{ mb: 3 }}>
              Back to Dashboard
            </Button>

            <Typography variant="h6" mb={2}>
              Order Progress
            </Typography>

            <TableContainer component={Paper}>
              <Table>
                <TableHead
                  sx={{
                    backgroundColor: '#555',
                    '& th': { color: 'white', fontWeight: 'bold' },
                  }}
                >
                  <TableRow>
                    <TableCell>Order Date</TableCell>
                    <TableCell>Supplier</TableCell>
                    <TableCell>Items</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Received</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {orders.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No orders found.
                      </TableCell>
                    </TableRow>
                  )}
                  {orders.map((order) => (
                    <TableRow key={order.id} sx={getOrderRowStyle(order)}>
                      <TableCell>
                        {order.createdAt?.toDate
                          ? order.createdAt.toDate().toLocaleString()
                          : ''}
                      </TableCell>
                      <TableCell>
                        {order.supplierName}
                        <br />
                        {order.supplierPhone}
                      </TableCell>
                      <TableCell>
                        {order.items?.map((item, idx) => (
                          <div key={idx}>
                            {item.name} - {item.quantity} {item.unit}
                          </div>
                        ))}
                      </TableCell>
                      <TableCell>{order.status}</TableCell>
                      <TableCell>{order.received ? 'Yes' : 'No'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </Box>
    </>
  );
}

export default SchoolDashboard;