// src/components/TopBarGreeting.js
import React, { useEffect, useState } from "react";
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "../context/AuthContext";

const TopBarGreeting = () => {
  const { user, role, adminId, districtId, schoolId } = useAuth();
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    if (!user || !role) return;

    const fetchName = async () => {
      let docRef;
      let fieldName;

      if (role === "admin") {
        docRef = doc(db, "admin", user.uid);
        fieldName = "name";
      } 
      else if (role === "district") {
        docRef = doc(db, "admin", adminId, "district", districtId);
        fieldName = "name";
      } 
      else if (role === "school") {
        docRef = doc(db, "admin", adminId, "district", districtId, "school", schoolId);
        fieldName = "schoolName";
      }

      if (!docRef) return;

      const snap = await getDoc(docRef);
      if (snap.exists()) {
        setDisplayName(snap.data()[fieldName] || "");
      }
    };

    fetchName();
  }, [user, role, adminId, districtId, schoolId]);

  return (
    <span style={{ fontWeight: "bold" }}>
      Hello, {displayName}
    </span>
  );
};

export default TopBarGreeting;
