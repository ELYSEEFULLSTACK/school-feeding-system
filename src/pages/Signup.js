import { useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import {
  doc,
  setDoc,
  collection,
  getDocs,
  getDoc,
  serverTimestamp
} from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';

const Signup = () => {
  const [role, setRole] = useState('');
  const [formData, setFormData] = useState({
    schoolName: '',
    email: '',
    phone: '',
    password: '',
    province: '',
    district: '',
    sector: '',
  });

  const [adminList, setAdminList] = useState([]);
  const [districtList, setDistrictList] = useState([]);
  const [selectedAdminId, setSelectedAdminId] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState('');
  const [provinces, setProvinces] = useState([]);
  const [districtsByProvince, setDistrictsByProvince] = useState({});

  const [roleVisibility, setRoleVisibility] = useState({
    allowAdminSignup: false,
    allowDistrictSignup: false,
    allowSchoolSignup: false,
  });

  const navigate = useNavigate();

  useEffect(() => {
    const rwandaProvinces = [
      { name: 'Kigali', districts: ['Gasabo', 'Kicukiro', 'Nyarugenge'] },
      { name: 'Southern', districts: ['Gisagara', 'Huye', 'Kamonyi', 'Muhanga', 'Nyamagabe', 'Nyanza', 'Nyaruguru', 'Ruhango'] },
      { name: 'Western', districts: ['Karongi', 'Ngororero', 'Nyabihu', 'Nyamasheke', 'Rubavu', 'Rusizi', 'Rutsiro'] },
      { name: 'Northern', districts: ['Burera', 'Gakenke', 'Gicumbi', 'Musanze', 'Rulindo'] },
      { name: 'Eastern', districts: ['Bugesera', 'Gatsibo', 'Kayonza', 'Kirehe', 'Ngoma', 'Nyagatare', 'Rwamagana'] }
    ];

    setProvinces(rwandaProvinces.map(p => p.name));
    
    const districtsMap = {};
    rwandaProvinces.forEach(province => {
      districtsMap[province.name] = province.districts;
    });
    setDistrictsByProvince(districtsMap);
  }, []);

  useEffect(() => {
    const fetchAdmins = async () => {
      const snapshot = await getDocs(collection(db, 'admin'));
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAdminList(data);
    };
    fetchAdmins();
  }, []);

  useEffect(() => {
    const fetchDistricts = async () => {
      if (!selectedAdminId) return;
      const snapshot = await getDocs(
        collection(db, `admin/${selectedAdminId}/district`)
      );
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setDistrictList(data);
    };
    fetchDistricts();
  }, [selectedAdminId]);

  useEffect(() => {
    const fetchVisibilityFlags = async () => {
      try {
        const snapshot = await getDocs(collection(db, 'admin'));
        for (const adminDoc of snapshot.docs) {
          const settingsRef = doc(db, 'admin', adminDoc.id, 'settings', 'config');
          const configSnap = await getDoc(settingsRef);
          if (configSnap.exists()) {
            const configData = configSnap.data();
            setRoleVisibility({
              allowAdminSignup: configData.allowAdminSignup || false,
              allowDistrictSignup: configData.allowDistrictSignup || false,
              allowSchoolSignup: configData.allowSchoolSignup || false,
            });
            break;
          }
        }
      } catch (error) {
        console.error('Error fetching signup config:', error);
      }
    };
    fetchVisibilityFlags();
  }, []);

  const createNotification = async (path, message) => {
    const notificationRef = doc(collection(db, `${path}/notifications`));
    await setDoc(notificationRef, {
      message,
      read: false,
      timestamp: serverTimestamp(),
      type: 'new_user'
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const {
      schoolName,
      email,
      phone,
      password,
      province,
      district,
      sector,
    } = formData;

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const { uid } = userCredential.user;

      if (role === 'admin') {
        await setDoc(doc(db, 'admin', uid), {
          name: schoolName,
          email,
          role: 'admin',
          adminId: uid,
          phone,
        });
      }

      if (role === 'district') {
        if (!selectedAdminId) return alert('Select admin to be under');
        
        await setDoc(doc(db, `admin/${selectedAdminId}/district`, uid), {
          districtName: schoolName, // Changed from 'name' to 'districtName'
          email,
          phone,
          province,
          district,
          role: 'district',
          adminId: selectedAdminId,
          districtId: uid,
        });

        await createNotification(
          `admin/${selectedAdminId}`,
          `New district admin created: ${schoolName} (${email})`
        );
      }

      if (role === 'school') {
        if (!selectedAdminId || !selectedDistrictId) {
          return alert('Select admin and district to be under');
        }

        const districtDocRef = doc(db, `admin/${selectedAdminId}/district`, selectedDistrictId);
        const districtSnap = await getDoc(districtDocRef);

        const districtPhone = districtSnap.exists()
          ? districtSnap.data().phone || ''
          : '';

        await setDoc(
          doc(db, `admin/${selectedAdminId}/district/${selectedDistrictId}/school`, uid),
          {
            schoolName,
            email,
            phone,
            province,
            district,
            sector,
            role: 'school',
            editable: false,
            schoolId: uid,
            adminId: selectedAdminId,
            parentId: selectedDistrictId,
            districtPhone,
          }
        );

        await createNotification(
          `admin/${selectedAdminId}`,
          `New school registered: ${schoolName} in ${district} district`
        );

        await createNotification(
          `admin/${selectedAdminId}/district/${selectedDistrictId}`,
          `New school assigned to you: ${schoolName} in ${sector} sector`
        );
      }

      alert('User created successfully!');
      navigate('/login');
    } catch (error) {
      console.error('Signup error:', error.message);
      alert(error.message);
    }
  };

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  return (
    <div className="p-6 max-w-xl mx-auto shadow rounded bg-white mt-12">
      <h2 className="text-2xl font-bold mb-4">Create New User</h2>

      <div className="flex space-x-2 mb-4">
        {roleVisibility.allowAdminSignup && (
          <button
            className={`px-4 py-2 rounded ${role === 'admin' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
            onClick={() => setRole('admin')}
          >
            Admin
          </button>
        )}
        {roleVisibility.allowDistrictSignup && (
          <button
            className={`px-4 py-2 rounded ${role === 'district' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
            onClick={() => setRole('district')}
          >
            District
          </button>
        )}
        {roleVisibility.allowSchoolSignup && (
          <button
            className={`px-4 py-2 rounded ${role === 'school' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
            onClick={() => setRole('school')}
          >
            School
          </button>
        )}
      </div>

      {role && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            name="schoolName"
            placeholder={role === 'school' ? 'School Name' : (role === 'district' ? 'District Name' : 'Full Name')}
            className="w-full border px-3 py-2"
            onChange={handleChange}
            required
          />
          <input
            type="email"
            name="email"
            placeholder="Email"
            className="w-full border px-3 py-2"
            onChange={handleChange}
            required
          />
          <input
            type="tel"
            name="phone"
            placeholder="Phone"
            className="w-full border px-3 py-2"
            onChange={handleChange}
            required={role !== 'admin'}
          />
          <input
            type="password"
            name="password"
            placeholder="Password"
            className="w-full border px-3 py-2"
            onChange={handleChange}
            required
          />

          {role !== 'admin' && (
            <>
              <div>
                <label className="block mb-1 font-medium">Province</label>
                <select
                  name="province"
                  className="w-full border px-3 py-2"
                  onChange={handleChange}
                  required
                  value={formData.province}
                >
                  <option value="">-- Select Province --</option>
                  {provinces.map((province) => (
                    <option key={province} value={province}>
                      {province}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">District</label>
                <select
                  name="district"
                  className="w-full border px-3 py-2"
                  onChange={handleChange}
                  required
                  value={formData.district}
                  disabled={!formData.province}
                >
                  <option value="">-- Select District --</option>
                  {formData.province && districtsByProvince[formData.province]?.map((district) => (
                    <option key={district} value={district}>
                      {district}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {role === 'school' && (
            <input
              type="text"
              name="sector"
              placeholder="Sector"
              className="w-full border px-3 py-2"
              onChange={handleChange}
              required
            />
          )}

          {role !== 'admin' && (
            <div>
              <label className="block mb-1 font-medium">Select Admin</label>
              <select
                className="w-full border px-3 py-2"
                onChange={(e) => {
                  setSelectedAdminId(e.target.value);
                  setSelectedDistrictId('');
                }}
                required
              >
                <option value="">-- Choose Admin --</option>
                {adminList.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.name} ({admin.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          {role === 'school' && (
            <div>
              <label className="block mb-1 font-medium">Select District</label>
              <select
                className="w-full border px-3 py-2"
                onChange={(e) => setSelectedDistrictId(e.target.value)}
                required
              >
                <option value="">-- Choose District --</option>
                {districtList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.districtName || d.name} ({d.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" className="w-full py-2 bg-green-600 text-white rounded">
            Create {role} User
          </button>
        </form>
      )}
    </div>
  );
};

export default Signup;