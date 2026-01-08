// src/components/admin/SignupToggle.js
import React, { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { getAuth } from "firebase/auth";

const SignupToggle = () => {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const auth = getAuth();
  const adminId = auth.currentUser?.uid;

  useEffect(() => {
    const fetchSetting = async () => {
      if (!adminId) return;
      const settingsRef = doc(db, "admin", adminId, "settings", "config");
      const docSnap = await getDoc(settingsRef);
      if (docSnap.exists()) {
        setEnabled(docSnap.data().showSignup || false);
      }
      setLoading(false);
    };
    fetchSetting();
  }, [adminId]);

  const toggleSetting = async () => {
    if (!adminId) return;
    const settingsRef = doc(db, "admin", adminId, "settings", "config");
    await setDoc(settingsRef, { showSignup: !enabled }, { merge: true });
    setEnabled(!enabled);
  };

  if (loading) return <p>Loading...</p>;

  return (
    <div className="bg-white shadow-md p-4 rounded-xl mb-4 w-fit">
      <h2 className="text-lg font-bold mb-2">Signup Button Control</h2>
      <div className="flex items-center gap-2">
        <span>Allow public signup?</span>
        <button
          onClick={toggleSetting}
          className={`px-4 py-2 rounded-xl text-white ${
            enabled ? "bg-green-600" : "bg-red-500"
          }`}
        >
          {enabled ? "Enabled" : "Disabled"}
        </button>
      </div>
    </div>
  );
};

export default SignupToggle;
