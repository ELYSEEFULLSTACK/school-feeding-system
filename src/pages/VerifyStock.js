import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { collection, getDocs, doc, getDoc, setDoc, Timestamp, GeoPoint } from 'firebase/firestore';
import { db } from '../firebase';
import crypto from 'crypto-js';

const SECRET = 's3cur3St0ckF0rmK3y'; // same as in cloud function

const VerifyStock = () => {
  const [searchParams] = useSearchParams();
  const [verifiedToken, setVerifiedToken] = useState(null);
  const [sectorList, setSectorList] = useState([]);
  const [schoolList, setSchoolList] = useState([]);
  const [selectedSector, setSelectedSector] = useState('');
  const [selectedSchool, setSelectedSchool] = useState('');
  const [items, setItems] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [location, setLocation] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [fieldAgentName, setFieldAgentName] = useState('');

  useEffect(() => {
    const token = searchParams.get('token');
    if (!token) return;

    try {
      const [base64Data, hmac] = token.split('.');
      const json = atob(base64Data);
      const expectedHmac = crypto.HmacSHA256(base64Data, SECRET).toString();

      if (expectedHmac !== hmac) throw new Error('Invalid HMAC');

      const data = JSON.parse(json);
      if (Date.now() > data.expiresAt) throw new Error('Token expired');

      setVerifiedToken(data);
    } catch (err) {
      console.error('Token verification failed:', err.message);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!verifiedToken) return;

    const fetchSectorsAndSchools = async () => {
      const { adminId, districtId } = verifiedToken;

      const districtRef = doc(db, 'admin', adminId, 'district', districtId);
      const districtDoc = await getDoc(districtRef);
      if (!districtDoc.exists()) return;

      const schoolsSnap = await getDocs(collection(districtRef, 'school'));

      const sectors = {};
      schoolsSnap.forEach((doc) => {
        const school = doc.data();
        if (!sectors[school.sector]) sectors[school.sector] = [];
        sectors[school.sector].push({ id: doc.id, name: school.schoolName });
      });

      setSectorList(Object.keys(sectors));
      setSchoolList(sectors);
      setLoading(false);
    };

    fetchSectorsAndSchools();
  }, [verifiedToken, verifiedToken?.adminId, verifiedToken?.districtId]);

  useEffect(() => {
    if (!selectedSchool || !verifiedToken) return;

    const fetchItems = async () => {
      const inventorySnap = await getDocs(
        collection(
          db,
          'admin',
          verifiedToken.adminId,
          'district',
          verifiedToken.districtId,
          'school',
          selectedSchool,
          'inventory'
        )
      );

      const items = [];
      inventorySnap.forEach((doc) => {
        const item = doc.data();
        items.push({ name: item.item, unit: item.unit });
      });

      setItems(items);
    };

    fetchItems();
  }, [selectedSchool, verifiedToken]);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }

    setRequestingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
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

  const handleQuantityChange = (itemName, value) => {
    setQuantities({ ...quantities, [itemName]: value });
  };

  const sendNotification = async (recipientId, recipientType, message) => {
    try {
      let notificationRef;
      
      if (recipientType === 'school') {
        notificationRef = doc(
          collection(
            db,
            'admin',
            verifiedToken.adminId,
            'district',
            verifiedToken.districtId,
            'school',
            recipientId,
            'notifications'
          ),
          Timestamp.now().toMillis().toString()
        );
      } else if (recipientType === 'district') {
        notificationRef = doc(
          collection(
            db,
            'admin',
            verifiedToken.adminId,
            'district',
            recipientId,
            'notifications'
          ),
          Timestamp.now().toMillis().toString()
        );
      }

      await setDoc(notificationRef, {
        message,
        type: 'stock_verification',
        read: false,
        timestamp: Timestamp.now(),
        fieldAgentName: fieldAgentName.trim(),
        schoolId: selectedSchool,
        districtId: verifiedToken.districtId
      });
    } catch (error) {
      console.error('Error sending notification:', error);
    }
  };

  const handleSubmit = async () => {
    if (!selectedSchool) return;

    if (!location) {
      requestLocation();
      return;
    }

    const report = {
      submittedAt: Timestamp.now(),
      quantities,
      sector: selectedSector,
      schoolId: selectedSchool,
      location: new GeoPoint(location.latitude, location.longitude),
      fieldAgentName: fieldAgentName.trim(),
    };

    try {
      // Save the stock check report
      await setDoc(
        doc(
          collection(
            db,
            'admin',
            verifiedToken.adminId,
            'district',
            verifiedToken.districtId,
            'school',
            selectedSchool,
            'stock_checks'
          )
        ),
        report
      );

      // Get school name for notification
      const schoolRef = doc(
        db,
        'admin',
        verifiedToken.adminId,
        'district',
        verifiedToken.districtId,
        'school',
        selectedSchool
      );
      const schoolDoc = await getDoc(schoolRef);
      const schoolName = schoolDoc.exists() ? schoolDoc.data().schoolName : 'the school';

      // Send notification to school
      const schoolMessage = `Stock verification completed for ${schoolName} by ${fieldAgentName.trim()}`;
      await sendNotification(selectedSchool, 'school', schoolMessage);

      // Send notification to district
      const districtMessage = `Stock verification completed for ${schoolName} (${selectedSector}) by ${fieldAgentName.trim()}`;
      await sendNotification(verifiedToken.districtId, 'district', districtMessage);

      setSubmitted(true);
    } catch (error) {
      console.error('Error submitting form:', error);
    }
  };

  if (!verifiedToken) return <div>Invalid or expired link.</div>;
  if (loading) return <div>Loading schools...</div>;
  if (submitted) return <div>Thank you. The stock report has been submitted.</div>;

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <h2 className="text-xl font-bold mb-4">Stock Verification Form</h2>

      <label className="block mb-2">Select Sector:</label>
      <select
        className="border p-2 mb-4 w-full"
        value={selectedSector}
        onChange={(e) => {
          setSelectedSector(e.target.value);
          setSelectedSchool('');
          setItems([]);
          setQuantities({});
          setLocation(null);
          setLocationError(null);
          setFieldAgentName('');
        }}
      >
        <option value="">-- Select Sector --</option>
        {sectorList.map((sector) => (
          <option key={sector} value={sector}>
            {sector}
          </option>
        ))}
      </select>

      {selectedSector && (
        <>
          <label className="block mb-2">Select School:</label>
          <select
            className="border p-2 mb-4 w-full"
            value={selectedSchool}
            onChange={(e) => {
              setSelectedSchool(e.target.value);
              setItems([]);
              setQuantities({});
              setLocation(null);
              setLocationError(null);
              setFieldAgentName('');
            }}
          >
            <option value="">-- Select School --</option>
            {schoolList[selectedSector]?.map((school) => (
              <option key={school.id} value={school.id}>
                {school.name}
              </option>
            ))}
          </select>
        </>
      )}

      {selectedSchool && (
        <div className="mb-4">
          <label className="block mb-2 font-semibold" htmlFor="fieldAgentName">
            Field Agent Name:
          </label>
          <input
            id="fieldAgentName"
            type="text"
            value={fieldAgentName}
            onChange={(e) => setFieldAgentName(e.target.value)}
            className="border p-2 w-full"
            placeholder="Enter your name"
          />
        </div>
      )}

      {items.length > 0 && (
        <div className="mb-4">
          <h3 className="font-semibold mb-2">Enter Physical Stock:</h3>
          {items.map((item, index) => (
            <div key={index} className="mb-2">
              <label className="block">
                {item.name} ({item.unit})
              </label>
              <input
                type="number"
                className="border p-2 w-full"
                onChange={(e) => handleQuantityChange(item.name, parseFloat(e.target.value))}
              />
            </div>
          ))}
        </div>
      )}

      {locationError && <div className="mb-2 text-red-600">{locationError}</div>}

      {!location && !locationError && items.length > 0 && (
        <button
          type="button"
          onClick={requestLocation}
          disabled={requestingLocation}
          className="mb-4 bg-yellow-500 text-white p-2 px-4 rounded"
        >
          {requestingLocation ? 'Requesting location...' : 'Enable Location to Continue'}
        </button>
      )}

      <button
        onClick={handleSubmit}
        className="bg-blue-600 text-white p-2 px-4 rounded"
        disabled={requestingLocation || !location}
      >
        Submit
      </button>
    </div>
  );
};

export default VerifyStock;