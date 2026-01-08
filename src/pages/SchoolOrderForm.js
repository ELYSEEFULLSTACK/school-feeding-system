import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { collection, getDocs, doc, getDoc, addDoc, Timestamp, GeoPoint } from 'firebase/firestore';

const SchoolOrderForm = () => {
  const { user } = useAuth();
  const [adminId, setAdminId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [items, setItems] = useState([]);
  const [orderItems, setOrderItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false); // New state for submission lock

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

  // Fetch inventory item names
  useEffect(() => {
    const fetchItems = async () => {
      if (!adminId || !districtId) return;
      const invSnap = await getDocs(collection(db, `admin/${adminId}/district/${districtId}/school/${user.uid}/inventory`));
      const data = invSnap.docs.map(doc => doc.data().item);
      setItems(data);
      setLoading(false);
    };
    fetchItems();
  }, [adminId, districtId, user]);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }

    setRequestingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation(new GeoPoint(pos.coords.latitude, pos.coords.longitude));
        setLocationError(null);
        setRequestingLocation(false);
      },
      (err) => {
        setLocationError('Please enable location services to continue.');
        setRequestingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAddItem = () => {
    setOrderItems([...orderItems, { name: '', quantity: '', unit: '' }]);
  };

  const handleChange = (index, field, value) => {
    const updated = [...orderItems];
    updated[index][field] = value;
    setOrderItems(updated);
  };

  const validateOrderItems = () => {
    return orderItems.every(item => 
      item.name.trim() !== '' && 
      item.quantity !== '' && 
      !isNaN(item.quantity) && 
      item.unit.trim() !== ''
    );
  };

  const handleSubmit = async () => {
    if (isSubmitting) return; // Prevent double submission
    
    // Validate all fields are properly filled
    if (orderItems.length === 0) {
      alert('Please add at least one item to the order');
      return;
    }

    if (!validateOrderItems()) {
      alert('Please fill all fields for all items (name, quantity, and unit)');
      return;
    }

    if (!location) {
      requestLocation();
      return;
    }

    setIsSubmitting(true); // Lock the form

    try {
      // Create the order with location data
      await addDoc(collection(db, `admin/${adminId}/district/${districtId}/orders`), {
        schoolId: user.uid,
        schoolName: schoolName,
        items: orderItems,
        status: 'pending',
        createdAt: Timestamp.now(),
        received: false,
        location: location, // Firestore GeoPoint
        deliveryLocation: {
          latitude: location.latitude,
          longitude: location.longitude
        }
      });

      // Create notification for district admin
      await addDoc(collection(db, `admin/${adminId}/district/${districtId}/notifications`), {
        message: `New order from ${schoolName}`,
        read: false,
        timestamp: Timestamp.now(),
        type: 'new_order',
        orderDetails: {
          schoolId: user.uid,
          schoolName: schoolName,
          itemCount: orderItems.length,
          location: {
            latitude: location.latitude,
            longitude: location.longitude
          }
        }
      });

      setOrderItems([]);
      setLocation(null);
      alert('Order submitted successfully! The district admin has been notified.');
    } catch (error) {
      console.error('Error submitting order:', error);
      alert('Failed to submit order. Please try again.');
    } finally {
      setIsSubmitting(false); // Unlock the form
    }
  };

  const handleClear = () => {
    setOrderItems([]);
    setLocation(null);
    setLocationError(null);
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <h2 className="text-xl font-bold mb-4">Request Supplies</h2>
      
      {orderItems.map((orderItem, idx) => (
        <div key={idx} className="mb-2 flex gap-2">
          <input
            list={`items-${idx}`}
            value={orderItem.name}
            onChange={(e) => handleChange(idx, 'name', e.target.value)}
            placeholder="Select or type item"
            className="border p-1 flex-1"
          />
          <datalist id={`items-${idx}`}>
            {items.map((item, i) => (
              <option key={i} value={item} />
            ))}
          </datalist>

          <input
            type="number"
            placeholder="Quantity"
            className="border p-1 w-24"
            value={orderItem.quantity}
            onChange={(e) => handleChange(idx, 'quantity', e.target.value)}
          />

          <input
            list={`units-${idx}`}
            value={orderItem.unit}
            onChange={(e) => handleChange(idx, 'unit', e.target.value)}
            placeholder="Unit"
            className="border p-1 w-24"
          />
          <datalist id={`units-${idx}`}>
            <option value="Kg" />
            <option value="Liters" />
            <option value="Pieces" />
          </datalist>
        </div>
      ))}
      
      <div className="mb-4">
        <button 
          onClick={requestLocation} 
          className={`px-3 py-1 rounded mr-2 ${
            location ? 'bg-green-500 text-white' : 'bg-yellow-500 text-white'
          }`}
          disabled={requestingLocation}
        >
          {requestingLocation ? 'Getting Location...' : 
           location ? 'Location Recorded ✓' : 'Record Delivery Location'}
        </button>
        
        {locationError && (
          <span className="text-red-500 ml-2">{locationError}</span>
        )}
        
        {location && (
          <span className="text-sm ml-2">
            ({location.latitude.toFixed(4)}, {location.longitude.toFixed(4)})
          </span>
        )}
      </div>
      
      <div className="flex gap-2">
        <button 
          onClick={handleAddItem} 
          className="bg-blue-500 text-white px-3 py-1 rounded"
        >
          Add Item
        </button>
        
        <button 
          onClick={handleSubmit} 
          className={`px-3 py-1 rounded ${
            location && orderItems.length > 0 ? 'bg-green-500' : 'bg-gray-400'
          } text-white`}
          disabled={!location || orderItems.length === 0 || isSubmitting}
        >
          {isSubmitting ? 'Submitting...' : 'Submit Order'}
        </button>
        
        <button 
          onClick={handleClear} 
          className="bg-red-500 text-white px-3 py-1 rounded"
          disabled={isSubmitting}
        >
          Clear Form
        </button>
      </div>
    </div>
  );
};

export default SchoolOrderForm;