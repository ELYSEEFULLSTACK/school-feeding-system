// src/context/AuthContext.js
import { createContext, useContext, useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, getDocs, collection } from 'firebase/firestore';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);

      if (firebaseUser) {
        const uid = firebaseUser.uid;

        try {
          // 1. Check if user is admin (admin collection)
          const adminDoc = await getDoc(doc(db, 'admin', uid));
          if (adminDoc.exists()) {
            setUserRole('admin');
            setUser({
              uid,
              role: 'admin',
              adminId: uid,
              parentId: null,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName || adminDoc.data().name || '',
            });
            setLoading(false);
            return;
          }

          // 2. Check all admins for district or school user
          const adminsSnapshot = await getDocs(collection(db, 'admin'));

          for (const adminDoc of adminsSnapshot.docs) {
            const adminId = adminDoc.id;

            // Check if user is district under this admin
            const districtDoc = await getDoc(doc(db, `admin/${adminId}/district`, uid));
            if (districtDoc.exists()) {
              setUserRole('district');
              setUser({
                uid,
                role: 'district',
                adminId,
                parentId: uid,  // districtId = user's own uid here
                email: firebaseUser.email,
                displayName: districtDoc.data().name || '',
              });
              setLoading(false);
              return;
            }

            // Check if user is school under any district for this admin
            const districtsSnapshot = await getDocs(collection(db, `admin/${adminId}/district`));
            for (const districtSnap of districtsSnapshot.docs) {
              const districtId = districtSnap.id;

              const schoolDoc = await getDoc(doc(db, `admin/${adminId}/district/${districtId}/school`, uid));
              if (schoolDoc.exists()) {
                setUserRole('school');
                setUser({
                  uid,
                  role: 'school',
                  adminId,
                  parentId: districtId,  // parentId = districtId here
                  email: firebaseUser.email,
                  displayName: schoolDoc.data().schoolName || '',
                });
                setLoading(false);
                return;
              }
            }
          }

          // No matching role found
          setUserRole(null);
          setUser(null);
        } catch (error) {
          console.error('Error determining user role:', error);
          setUserRole(null);
          setUser(null);
        }
      } else {
        // User logged out
        setUserRole(null);
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Firebase sign in
  const login = (email, password) => signInWithEmailAndPassword(auth, email, password);

  // Firebase sign out
  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ user, userRole, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
