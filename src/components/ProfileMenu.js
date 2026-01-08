import React, { useState, useEffect } from 'react';
import { IconButton, Menu, MenuItem, Dialog, DialogTitle, DialogContent, TextField, DialogActions, Button } from '@mui/material';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { db, auth } from '../firebase';
import { doc, getDoc, updateDoc, collection, getDocs } from 'firebase/firestore';
import { EmailAuthProvider, reauthenticateWithCredential, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { useAuth } from '../context/AuthContext';

const ProfileMenu = ({ role }) => {
  const { user } = useAuth();
  const [anchorEl, setAnchorEl] = useState(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [nameValue, setNameValue] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [adminId, setAdminId] = useState(null);
  const [districtId, setDistrictId] = useState(null);

  // 🔍 Find adminId and districtId based on current user
  useEffect(() => {
    if (!user) return;
    const findPaths = async () => {
      const adminSnap = await getDocs(collection(db, 'admin'));
      for (const adminDoc of adminSnap.docs) {
        const adminIdCandidate = adminDoc.id;

        // check district
        const districtRef = doc(db, `admin/${adminIdCandidate}/district/${user.uid}`);
        const districtSnap = await getDoc(districtRef);
        if (districtSnap.exists()) {
          setAdminId(adminIdCandidate);
          setDistrictId(user.uid);
          return;
        }

        // check school
        const districtsSnap = await getDocs(collection(db, `admin/${adminIdCandidate}/district`));
        for (const d of districtsSnap.docs) {
          const schoolRef = doc(db, `admin/${adminIdCandidate}/district/${d.id}/school/${user.uid}`);
          const schoolSnap = await getDoc(schoolRef);
          if (schoolSnap.exists()) {
            setAdminId(adminIdCandidate);
            setDistrictId(d.id);
            return;
          }
        }

        // check if admin
        if (user.uid === adminIdCandidate) {
          setAdminId(adminIdCandidate);
          return;
        }
      }
    };
    findPaths();
  }, [user]);

  // Load current profile data
  useEffect(() => {
    if (!user || !adminId) return;
    const loadData = async () => {
      let ref;
      let nameField;

      if (role === 'school' && districtId) {
        ref = doc(db, `admin/${adminId}/district/${districtId}/school/${user.uid}`);
        nameField = 'schoolName';
      } else if (role === 'district') {
        ref = doc(db, `admin/${adminId}/district/${user.uid}`);
        nameField = 'name';
      } else if (role === 'admin') {
        ref = doc(db, `admin/${user.uid}`);
        nameField = 'name';
      }

      if (!ref) return;

      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        setNameValue(data[nameField] || '');
        setPhone(data.phone || '');
      }
    };
    loadData();
  }, [role, user, adminId, districtId]);

  const handleSave = async () => {
    if (!password) return alert('Enter password to confirm');
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(auth.currentUser, credential);

    let ref;
    let updateData = {};

    if (role === 'school' && districtId) {
      ref = doc(db, `admin/${adminId}/district/${districtId}/school/${user.uid}`);
      updateData = { schoolName: nameValue, phone };
    } else if (role === 'district') {
      ref = doc(db, `admin/${adminId}/district/${user.uid}`);
      updateData = { name: nameValue, phone };
    } else if (role === 'admin') {
      ref = doc(db, `admin/${user.uid}`);
      updateData = { name: nameValue, phone };
    }

    if (ref) {
      await updateDoc(ref, updateData);
      alert('Profile updated!');
    }
    setOpenDialog(false);
  };

  const handleLogout = async () => {
    await signOut(auth);
    window.location.href = '/login';
  };

  const handleChangePassword = async () => {
    try {
      await sendPasswordResetEmail(auth, user.email);
      alert('Password reset email sent! Please check your inbox.');
      setAnchorEl(null);
    } catch (error) {
      console.error('Error sending reset email:', error);
      alert('Failed to send password reset email.');
    }
  };

  return (
    <>
      <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} color="inherit">
        <AccountCircleIcon />
      </IconButton>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
        <MenuItem onClick={() => { setOpenDialog(true); setAnchorEl(null); }}>Edit Profile</MenuItem>
        <MenuItem onClick={handleChangePassword}>Change Password</MenuItem>
        <MenuItem onClick={handleLogout}>Logout</MenuItem>
      </Menu>

      <Dialog open={openDialog} onClose={() => setOpenDialog(false)}>
        <DialogTitle>Edit Profile</DialogTitle>
        <DialogContent>
          <TextField label="Name" fullWidth value={nameValue} onChange={(e) => setNameValue(e.target.value)} />
          <TextField label="Phone" fullWidth value={phone} onChange={(e) => setPhone(e.target.value)} />
          <TextField label="Password" type="password" fullWidth value={password} onChange={(e) => setPassword(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenDialog(false)}>Cancel</Button>
          <Button onClick={handleSave} variant="contained">Save</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default ProfileMenu;
