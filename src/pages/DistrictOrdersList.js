import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { 
  collection, 
  getDocs, 
  doc, 
  getDoc, 
  updateDoc, 
  serverTimestamp,
  setDoc
} from 'firebase/firestore';

const DistrictOrdersList = () => {
  const { user } = useAuth();
  const [adminId, setAdminId] = useState('');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [orderUpdates, setOrderUpdates] = useState({});
  const [processingOrders, setProcessingOrders] = useState({}); // Track processing orders

  // Get adminId for district user
  useEffect(() => {
    const fetchIds = async () => {
      const adminSnap = await getDocs(collection(db, 'admin'));
      for (const adminDoc of adminSnap.docs) {
        const districtRef = doc(db, `admin/${adminDoc.id}/district/${user.uid}`);
        const districtSnap = await getDoc(districtRef);
        if (districtSnap.exists()) {
          setAdminId(adminDoc.id);
          return;
        }
      }
    };
    if (user) fetchIds();
  }, [user]);

  // Fetch orders
  useEffect(() => {
    const fetchOrders = async () => {
      if (!adminId) return;
      const ordersSnap = await getDocs(collection(db, `admin/${adminId}/district/${user.uid}/orders`));
      setOrders(ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    };
    fetchOrders();
  }, [adminId, user]);

  const handleItemQtyChange = (orderId, itemName, value) => {
    setOrderUpdates(prev => ({
      ...prev,
      [orderId]: {
        ...prev[orderId],
        itemsSent: {
          ...(prev[orderId]?.itemsSent || {}),
          [itemName]: {
            ...(typeof prev[orderId]?.itemsSent?.[itemName] === 'object' ? prev[orderId].itemsSent[itemName] : {}),
            quantity: parseFloat(value) || 0
          }
        }
      }
    }));
  };

  const handleItemUnitChange = (orderId, itemName, value) => {
    setOrderUpdates(prev => ({
      ...prev,
      [orderId]: {
        ...prev[orderId],
        itemsSent: {
          ...(prev[orderId]?.itemsSent || {}),
          [itemName]: {
            ...(typeof prev[orderId]?.itemsSent?.[itemName] === 'object' ? prev[orderId].itemsSent[itemName] : {}),
            unit: value
          }
        }
      }
    }));
  };

  const handleSupplierChange = (orderId, field, value) => {
    setOrderUpdates(prev => ({
      ...prev,
      [orderId]: {
        ...prev[orderId],
        [field]: value
      }
    }));
  };

  // Generate Google Maps directions link
  const getDirectionsLink = (order) => {
    if (!order.location && !order.deliveryLocation) return null;
    
    const lat = order.location?.latitude || order.deliveryLocation?.latitude;
    const lng = order.location?.longitude || order.deliveryLocation?.longitude;
    
    if (!lat || !lng) return null;
    
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  };

  // Send notification to school user
  const sendNotificationToSchool = async (schoolId, message) => {
    if (!adminId || !user?.uid || !schoolId) return;
    
    const notificationRef = doc(
      collection(
        db, 
        `admin/${adminId}/district/${user.uid}/school/${schoolId}/notifications`
      ),
      Date.now().toString()
    );
    
    await setDoc(notificationRef, {
      message,
      type: 'order_update',
      read: false,
      timestamp: serverTimestamp(),
      orderStatus: message.includes('approved') ? 'approved' : 'rejected'
    });
  };

  const validateOrderApproval = (order) => {
    const update = orderUpdates[order.id] || {};
    
    // Check supplier info is provided
    if (!update.supplierName || !update.supplierPhone) {
      alert('Please provide both supplier name and phone number');
      return false;
    }
    
    // Check all items have quantities and units
    for (const item of order.items) {
      const itemSent = update.itemsSent?.[item.name];
      if (!itemSent || 
          (typeof itemSent === 'object' && (!itemSent.quantity || !itemSent.unit)) ||
          (typeof itemSent !== 'object' && !itemSent)) {
        alert(`Please specify quantity and unit for all items (missing for ${item.name})`);
        return false;
      }
    }
    
    return true;
  };

  const approveOrder = async (order) => {
    if (processingOrders[order.id]) return; // Prevent double submission
    
    // Validate all required fields
    if (!validateOrderApproval(order)) return;
    
    setProcessingOrders(prev => ({ ...prev, [order.id]: true })); // Lock this order
    
    try {
      // Transform itemsSent back to simple { itemName: quantity, unit } object structure
      const transformedItemsSent = {};
      const itemsSentData = orderUpdates[order.id]?.itemsSent || {};
      for (const [itemName, val] of Object.entries(itemsSentData)) {
        if (typeof val === 'object') {
          transformedItemsSent[itemName] = {
            quantity: val.quantity || 0,
            unit: val.unit || ''
          };
        } else {
          transformedItemsSent[itemName] = {
            quantity: val || 0,
            unit: ''
          };
        }
      }

      const updateData = {
        status: 'approved',
        supplierName: orderUpdates[order.id]?.supplierName || '',
        supplierPhone: orderUpdates[order.id]?.supplierPhone || '',
        itemsSent: transformedItemsSent,
        approvedAt: serverTimestamp()
      };

      // Update order status
      await updateDoc(doc(db, `admin/${adminId}/district/${user.uid}/orders/${order.id}`), updateData);
      
      // Send notification to school
      const orderDate = order.createdAt?.toDate 
        ? order.createdAt.toDate().toLocaleString() 
        : 'your recent order';
      await sendNotificationToSchool(
        order.schoolId,
        `Your order from ${orderDate} has been approved and assigned to supplier: ${updateData.supplierName}`
      );

      // Update local state
      setOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...updateData } : o));
    } catch (error) {
      console.error('Error approving order:', error);
    } finally {
      setProcessingOrders(prev => ({ ...prev, [order.id]: false })); // Unlock this order
    }
  };

  const rejectOrder = async (order) => {
    if (processingOrders[order.id]) return; // Prevent double submission
    
    setProcessingOrders(prev => ({ ...prev, [order.id]: true })); // Lock this order
    
    try {
      const updateData = {
        status: 'rejected',
        rejectedAt: serverTimestamp()
      };

      // Update order status
      await updateDoc(doc(db, `admin/${adminId}/district/${user.uid}/orders/${order.id}`), updateData);
      
      // Send notification to school
      const orderDate = order.createdAt?.toDate 
        ? order.createdAt.toDate().toLocaleString() 
        : 'your recent order';
      await sendNotificationToSchool(
        order.schoolId,
        `Your order from ${orderDate} has been rejected by the district office`
      );

      // Update local state
      setOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...updateData } : o));
    } catch (error) {
      console.error('Error rejecting order:', error);
    } finally {
      setProcessingOrders(prev => ({ ...prev, [order.id]: false })); // Unlock this order
    }
  };

  if (loading) return <div>Loading orders...</div>;

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Incoming Orders</h2>
      {orders.length === 0 ? (
        <div>No orders yet.</div>
      ) : (
        orders.map(order => (
          <div key={order.id} className="border p-3 mb-3">
            <h3 className="font-semibold">{order.schoolName}</h3>
            <p>Status: <strong>{order.status}</strong></p>
            <p className="text-sm text-gray-600">
              Ordered on: {order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString() : 'N/A'}
            </p>
            
            {/* Display location coordinates if available */}
            {(order.location || order.deliveryLocation) && (
              <p className="text-sm text-gray-600">
                Delivery Location: 
                {order.location 
                  ? ` ${order.location.latitude.toFixed(6)}, ${order.location.longitude.toFixed(6)}`
                  : ` ${order.deliveryLocation.latitude.toFixed(6)}, ${order.deliveryLocation.longitude.toFixed(6)}`
                }
              </p>
            )}
            
            <ul className="list-disc pl-5">
              {order.items.map((item, idx) => {
                const currentItemSent = orderUpdates[order.id]?.itemsSent?.[item.name] || {};
                const quantity = typeof currentItemSent === 'object' ? currentItemSent.quantity : currentItemSent;
                const unit = typeof currentItemSent === 'object' ? currentItemSent.unit : '';

                return (
                  <li key={idx} className="flex items-center gap-2">
                    {item.name} - Requested: {item.quantity} {item.unit}
                    {order.status === 'pending' && (
                      <>
                        <input
                          type="number"
                          placeholder="Qty Sent"
                          className="border p-1 ml-2 w-24"
                          value={quantity || ''}
                          onChange={(e) => handleItemQtyChange(order.id, item.name, e.target.value)}
                        />
                        <input
                          list={`units-list-${order.id}-${item.name}`}
                          placeholder="Unit"
                          className="border p-1 w-28"
                          value={unit || ''}
                          onChange={(e) => handleItemUnitChange(order.id, item.name, e.target.value)}
                        />
                        <datalist id={`units-list-${order.id}-${item.name}`}>
                          <option value="Kg" />
                          <option value="Liters" />
                          <option value="Pieces" />
                        </datalist>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>

            {order.status === 'pending' && (
              <div className="mt-2">
                <input
                  type="text"
                  placeholder="Supplier Name"
                  className="border p-1 mr-2"
                  onChange={(e) => handleSupplierChange(order.id, 'supplierName', e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Supplier Phone"
                  className="border p-1 mr-2"
                  onChange={(e) => handleSupplierChange(order.id, 'supplierPhone', e.target.value)}
                  required
                />
                <button
                  className={`bg-green-500 text-white px-3 py-1 rounded mr-2 ${
                    processingOrders[order.id] ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  onClick={() => approveOrder(order)}
                  disabled={processingOrders[order.id]}
                >
                  {processingOrders[order.id] ? 'Processing...' : 'Approve & Assign Supplier'}
                </button>
                <button
                  className={`bg-red-600 text-white px-3 py-1 rounded ${
                    processingOrders[order.id] ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  onClick={() => rejectOrder(order)}
                  disabled={processingOrders[order.id]}
                >
                  {processingOrders[order.id] ? 'Processing...' : 'Reject Order'}
                </button>
              </div>
            )}

            {order.status === 'approved' && (
              <div className="mt-2">
                <p className="text-sm">
                  Supplier: <strong>{order.supplierName}</strong> | Phone: {order.supplierPhone}
                </p>
                {getDirectionsLink(order) && (
                  <a
                    href={getDirectionsLink(order)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-2 bg-blue-500 text-white px-3 py-1 rounded text-sm"
                  >
                    Get Directions to School
                  </a>
                )}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
};

export default DistrictOrdersList;