const { onSchedule } = require("firebase-functions/v2/scheduler");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { initializeApp } = require("firebase-admin/app");

initializeApp();
const db = getFirestore();

/**
 * Scheduled cleanup function
 * Runs daily at midnight
 */
exports.dailyCleanup = onSchedule("0 0 * * *", async (event) => {
  try {
    console.log("🧹 Starting daily cleanup...");

    // ==========================
    // 1) Delete notifications older than 30 days
    // ==========================
    const notifCutoff = Timestamp.fromDate(
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    );
    await deleteCollectionGroupOlderThan("notifications", notifCutoff);

    // ==========================
    // 2) Delete use_log older than 60 days
    // ==========================
    const useLogCutoff = Timestamp.fromDate(
      new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)
    );
    await deleteCollectionGroupOlderThan("use_log", useLogCutoff);

    // ==========================
    // 3) Delete messages older than 400 days
    // ==========================
    const messagesCutoff = Timestamp.fromDate(
      new Date(Date.now() - 400 * 24 * 60 * 60 * 1000)
    );
    await deleteCollectionOlderThan("messages", messagesCutoff);

    // ==========================
    // 4) Delete verification_tokens older than 800 days
    // ==========================
    const tokensCutoff = Timestamp.fromDate(
      new Date(Date.now() - 800 * 24 * 60 * 60 * 1000)
    );
    await deleteCollectionOlderThan("verification_tokens", tokensCutoff);

    console.log("✅ Daily cleanup finished.");
  } catch (err) {
    console.error("❌ Error in daily cleanup:", err);
  }
});

/**
 * Deletes old documents from a collectionGroup based on a timestamp field
 */
async function deleteCollectionGroupOlderThan(collectionName, cutoff) {
  const snapshot = await db.collectionGroup(collectionName)
    .where("timestamp", "<", cutoff)
    .get();

  if (snapshot.empty) {
    console.log(`✅ No old docs found in ${collectionName}`);
    return;
  }

  let batch = db.batch();
  let batchCount = 0;
  let totalDeleted = 0;

  for (const doc of snapshot.docs) {
    batch.delete(doc.ref);
    batchCount++;
    totalDeleted++;

    if (batchCount === 450) { // stay under 500 limit
      await batch.commit();
      batch = db.batch();
      batchCount = 0;
    }
  }

  if (batchCount > 0) {
    await batch.commit();
  }

  console.log(`🗑️ Deleted ${totalDeleted} docs from ${collectionName}`);
}

/**
 * Deletes old documents from a top-level collection (not subcollections)
 */
async function deleteCollectionOlderThan(collectionName, cutoff) {
  const snapshot = await db.collection(collectionName)
    .where("timestamp", "<", cutoff)
    .get();

  if (snapshot.empty) {
    console.log(`✅ No old docs found in ${collectionName}`);
    return;
  }

  let batch = db.batch();
  let batchCount = 0;
  let totalDeleted = 0;

  for (const doc of snapshot.docs) {
    batch.delete(doc.ref);
    batchCount++;
    totalDeleted++;

    if (batchCount === 450) {
      await batch.commit();
      batch = db.batch();
      batchCount = 0;
    }
  }

  if (batchCount > 0) {
    await batch.commit();
  }

  console.log(`🗑️ Deleted ${totalDeleted} docs from ${collectionName}`);
}
