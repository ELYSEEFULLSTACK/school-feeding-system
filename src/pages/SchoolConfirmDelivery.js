import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { collection, getDocs, doc, getDoc, updateDoc, serverTimestamp, setDoc, addDoc } from 'firebase/firestore';

const unitOptions = ['Kg', 'Liters', 'Pieces'];

const SchoolConfirmDelivery = () => {
  const { user } = useAuth();
  const [adminId, setAdminId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [orders, setOrders] = useState([]);
  const [receivedQty, setReceivedQty] = useState({});
  const [receivedUnit, setReceivedUnit] = useState({});
  const [loading, setLoading] = useState(true);
  const [processingOrders, setProcessingOrders] = useState({}); // Track processing orders

  // Get adminId, districtId and schoolName
  useEffect(() => {
    const fetchIds = async () => {
      const adminSnap = await getDocs(collection(db, 'admin'));
      for (const adminDoc of adminSnap.docs) {
        const districtsSnap = await getDocs(collection(adminDoc.ref, 'district'));
        for (const districtDoc of districtsSnap.docs) {
          const schoolRef = doc(db, `admin/${adminDoc.id}/district/${districtDoc.id}/school/${user.uid}`);
          const schoolSnap = await getDoc(schoolRef);
          if (schoolSnap.exists()) {
            setAdminId(adminDoc.id);
            setDistrictId(districtDoc.id);
            setSchoolName(schoolSnap.data().schoolName);
            return;
          }
        }
      }
    };
    if (user) fetchIds();
  }, [user]);

  // Fetch approved orders that are not yet received
  useEffect(() => {
    const fetchOrders = async () => {
      if (!adminId || !districtId) return;
      const ordersSnap = await getDocs(collection(db, `admin/${adminId}/district/${districtId}/orders`));
      const data = ordersSnap.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(order => order.status === 'approved' && !order.received);
      setOrders(data);
      setLoading(false);
    };
    fetchOrders();
  }, [adminId, districtId]);

  // Handle quantity input changes per order/item
  const handleQtyChange = (orderId, itemName, value) => {
    setReceivedQty(prev => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || {}),
        [itemName]: value === '' ? '' : parseFloat(value)
      }
    }));
  };

  // Handle unit input changes per order/item
  const handleUnitChange = (orderId, itemName, value) => {
    setReceivedUnit(prev => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || {}),
        [itemName]: value
      }
    }));
  };

  // Check if confirm button should be disabled for an order
  const isConfirmDisabled = (order) => {
    if (processingOrders[order.id]) return true; // Disable if processing
    if (!receivedQty[order.id]) return true;
    
    // All items must have a non-zero quantity received and valid unit
    const items = order.itemsSent || {};
    return Object.keys(items).some(itemName => {
      const qty = receivedQty[order.id][itemName];
      const unit = receivedUnit[order.id]?.[itemName] || 
                  (typeof items[itemName] === 'object' ? items[itemName].unit : '');
      return qty === undefined || qty === '' || qty <= 0 || !unit;
    });
  };

  const confirmReceipt = async (order) => {
    if (processingOrders[order.id]) return; // Prevent double submission
    
    setProcessingOrders(prev => ({ ...prev, [order.id]: true })); // Lock this order
    
    try {
      const receivedAt = serverTimestamp();

      const itemsReceived = {};
      for (const [itemName, qty] of Object.entries(receivedQty[order.id] || {})) {
        itemsReceived[itemName] = {
          quantity: qty,
          unit: (receivedUnit[order.id] && receivedUnit[order.id][itemName]) || 
                (typeof order.itemsSent[itemName] === 'object' ? order.itemsSent[itemName].unit : '')
        };
      }

      // Update order status
      await updateDoc(doc(db, `admin/${adminId}/district/${districtId}/orders/${order.id}`), {
        received: true,
        receivedAt: receivedAt,
        itemsReceived: itemsReceived
      });

      // Create notification for district admin
      await addDoc(collection(db, `admin/${adminId}/district/${districtId}/notifications`), {
        message: `${schoolName} confirmed delivery of order #${order.id.substring(0, 8)}`,
        read: false,
        timestamp: receivedAt,
        type: 'delivery_confirmed',
        orderId: order.id,
        schoolId: user.uid,
        schoolName: schoolName
      });

      const schoolRef = doc(db, `admin/${adminId}/district/${districtId}/school/${user.uid}`);

      // Update inventory and create use log entries
      for (const [itemName, itemData] of Object.entries(itemsReceived)) {
        const { quantity: qty, unit } = itemData;

        const invRef = doc(collection(schoolRef, 'inventory'), itemName);
        const invSnap = await getDoc(invRef);
        if (invSnap.exists()) {
          await updateDoc(invRef, {
            quantity: (invSnap.data().quantity || 0) + qty,
            unit: unit,
            updated_at: receivedAt
          });
        } else {
          await setDoc(invRef, {
            item: itemName,
            quantity: qty,
            unit: unit,
            updated_at: receivedAt
          });
        }

        await addDoc(collection(schoolRef, 'use_log'), {
          item: itemName,
          quantity: qty,
          unit: unit,
          action: 'add',
          done_at: receivedAt,
          orderId: order.id,
          type: 'add stock',
          timestamp: receivedAt
        });
      }

      // Update local state
      setOrders(prev => prev.filter(o => o.id !== order.id));
      setReceivedQty(prev => {
        const copy = { ...prev };
        delete copy[order.id];
        return copy;
      });
      setReceivedUnit(prev => {
        const copy = { ...prev };
        delete copy[order.id];
        return copy;
      });
    } catch (error) {
      console.error('Error confirming delivery:', error);
      alert('Failed to confirm delivery. Please try again.');
    } finally {
      setProcessingOrders(prev => ({ ...prev, [order.id]: false })); // Unlock this order
    }
  };

  if (loading) return <div>Loading deliveries...</div>;

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Confirm Delivery</h2>
      {orders.length === 0 ? (
        <div>No deliveries pending confirmation.</div>
      ) : (
        orders.map(order => (
          <div key={order.id} className="border p-3 mb-3">
            <h3 className="font-semibold">{order.schoolName}</h3>
            <p>Supplier: {order.supplierName} | Phone: {order.supplierPhone}</p>
            <ul className="list-disc pl-5">
              {Object.entries(order.itemsSent || {}).map(([itemName, itemData], idx) => {
                const qtySent = typeof itemData === 'object' ? itemData.quantity : itemData;
                const unitSent = typeof itemData === 'object' ? itemData.unit : '';

                return (
                  <li key={idx} className="flex items-center gap-2 mb-1">
                    <span>{itemName} - Sent: {qtySent} {unitSent}</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Qty Received"
                      className="border p-1 ml-2 w-24"
                      value={receivedQty[order.id]?.[itemName] ?? ''}
                      onChange={(e) => handleQtyChange(order.id, itemName, e.target.value)}
                    />
                    <select
                      className="border p-1 w-24"
                      value={receivedUnit[order.id]?.[itemName] || unitSent || ''}
                      onChange={(e) => handleUnitChange(order.id, itemName, e.target.value)}
                    >
                      <option value="" disabled>Select Unit</option>
                      {unitOptions.map(unit => (
                        <option key={unit} value={unit}>{unit}</option>
                      ))}
                    </select>
                  </li>
                );
              })}
            </ul>
            <button
              className={`mt-2 px-3 py-1 rounded text-white ${
                isConfirmDisabled(order) 
                  ? 'bg-gray-400 cursor-not-allowed' 
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
              onClick={() => confirmReceipt(order)}
              disabled={isConfirmDisabled(order)}
            >
              {processingOrders[order.id] ? 'Confirming...' : 'Confirm Received'}
            </button>
          </div>
        ))
      )}
    </div>
  );
};

export default SchoolConfirmDelivery;