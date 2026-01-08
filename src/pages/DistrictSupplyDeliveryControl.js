import React, { useState, useEffect, useCallback } from 'react';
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
} from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import {
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';

function DistrictSupplyDeliveryControl() {
  const { user } = useAuth();

  const [orders, setOrders] = useState([]);

  const districtId = user?.parentId;
  const adminId = user?.adminId;

  const ordersRef = adminId && districtId
    ? collection(db, 'admin', adminId, 'district', districtId, 'orders')
    : null;

  const fetchOrders = useCallback(async () => {
    if (!ordersRef) return;

    try {
      // Only orders where status is 'approved' (exclude rejected)
      const q = query(ordersRef, where('status', '==', 'approved'));
      const snapshot = await getDocs(q);
      const ordersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrders(ordersData);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  }, [ordersRef]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const hasDiscrepancy = (itemsSent, itemsReceived) => {
    if (!itemsReceived) return true;
    const sentKeys = Object.keys(itemsSent);
    for (const key of sentKeys) {
      const sentQty = itemsSent[key]?.quantity ?? 0;
      const receivedQty = itemsReceived[key]?.quantity ?? 0;
      if (Number(sentQty) !== Number(receivedQty)) {
        return true;
      }
    }
    return false;
  };

  // Sum quantities helper
  const sumQuantities = (items) => {
    if (!items) return 0;
    return Object.values(items).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  };

  const getRowStyle = (order) => {
    if (!order.received) return { backgroundColor: '#ffeb3b' }; // Yellow: approved but not received
    if (hasDiscrepancy(order.itemsSent, order.itemsReceived))
      return { backgroundColor: '#f44336', color: 'white' }; // Red: discrepancy
    return { backgroundColor: '#4caf50', color: 'white' }; // Green: received and no discrepancy
  };

  return (
    <Box p={4} minHeight="90vh">
      <Typography variant="h5" mb={4}>
        Supply Delivery Control
      </Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead sx={{ backgroundColor: '#333', '& th': { color: 'white' } }}>
            <TableRow>
              <TableCell>Order Date</TableCell>
              <TableCell>School</TableCell>
              <TableCell>Supplier Name</TableCell>
              <TableCell>Supplier Phone</TableCell>
              <TableCell>Items Sent</TableCell>
              <TableCell>Total Qty Sent</TableCell>
              <TableCell>Items Received</TableCell>
              <TableCell>Total Qty Received</TableCell>
              <TableCell>Received</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  No approved orders found.
                </TableCell>
              </TableRow>
            )}
            {orders.map((order) => (
              <TableRow key={order.id} sx={getRowStyle(order)}>
                <TableCell>
                  {order.createdAt?.toDate
                    ? order.createdAt.toDate().toLocaleString()
                    : ''}
                </TableCell>
                <TableCell>{order.schoolName}</TableCell>
                <TableCell>{order.supplierName || 'N/A'}</TableCell>
                <TableCell>{order.supplierPhone || 'N/A'}</TableCell>
                <TableCell>
                  {order.itemsSent
                    ? Object.entries(order.itemsSent).map(([item, details]) => (
                        <div key={item}>
                          {item}: {details.quantity} {details.unit}
                        </div>
                      ))
                    : 'N/A'}
                </TableCell>
                <TableCell>{sumQuantities(order.itemsSent)}</TableCell>
                <TableCell>
                  {order.itemsReceived
                    ? Object.entries(order.itemsReceived).map(([item, details]) => (
                        <div key={item}>
                          {item}: {details.quantity} {details.unit}
                        </div>
                      ))
                    : 'Not received yet'}
                </TableCell>
                <TableCell>{sumQuantities(order.itemsReceived)}</TableCell>
                <TableCell>{order.received ? 'Yes' : 'No'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}

export default DistrictSupplyDeliveryControl;
