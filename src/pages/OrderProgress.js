import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collectionGroup, query, where, getDocs, orderBy } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';

const statusColors = {
  pending: '#2196f3',       // blue
  approved: '#ffeb3b',      // yellow
  received: '#4caf50',      // green
  rejected: '#f44336',      // red
};

function OrderProgress() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchOrders = async () => {
      setLoading(true);
      const q = query(
        collectionGroup(db, 'orders'),
        where('schoolId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrders(data);
      setLoading(false);
    };

    fetchOrders();
  }, [user]);

  if (loading) return <div>Loading orders...</div>;
  if (orders.length === 0) return <div>No orders found.</div>;

  const getBackgroundColor = (order) => {
    if (order.status === 'rejected') return statusColors.rejected;
    if (order.status === 'approved' && order.received) return statusColors.received;
    if (order.status === 'approved') return statusColors.approved;
    if (order.status === 'pending') return statusColors.pending;
    return 'transparent';
  };

  return (
    <div>
      <h3>Your Order Progress</h3>
      {orders.map(order => (
        <div
          key={order.id}
          style={{
            border: '1px solid #ccc',
            marginBottom: '1rem',
            padding: '1rem',
            borderRadius: '8px',
            backgroundColor: getBackgroundColor(order),
            color: getBackgroundColor(order) === '#ffeb3b' ? '#000' : '#fff', // black text on yellow, white otherwise
          }}
        >
          <p><strong>Order Status:</strong> {order.status}</p>
          <p><strong>Order Date:</strong> {order.createdAt?.toDate().toLocaleString()}</p>
          {order.approvedAt && <p><strong>Approved At:</strong> {order.approvedAt.toDate().toLocaleString()}</p>}
          {order.received && order.receivedAt && <p><strong>Received At:</strong> {order.receivedAt.toDate().toLocaleString()}</p>}
          <p><strong>Supplier:</strong> {order.supplierName} | <strong>Phone:</strong> {order.supplierPhone}</p>

          <h4>Items Ordered:</h4>
          <ul>
            {order.items?.map(({ name, quantity, unit }) => (
              <li key={name}>
                {name} — Ordered: {quantity} {unit} | Sent: {order.itemsSent?.[name] ?? 'N/A'} | Received: {order.itemsReceived?.[name] ?? 'N/A'}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default OrderProgress;
