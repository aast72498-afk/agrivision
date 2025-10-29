import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { calculateCarbonCredits } from "./calculate-carbon-credits";

if (!getApps().length) {
  initializeApp();
}
const db = getFirestore();

// Internal map for credit calculation
const practiceCreditMap: Record<string, number> = {
  "Reduced Tillage": 1.2,
  "Zero Tillage": 1.5,
  "Cover Cropping": 1.8,
  "Crop Rotation": 1.4,
  "Compost Application": 2.5,
  "Organic Fertilizer Application": 1.1,
  "Integrated Pest Management (IPM)": 1.3,
  // Add other practices here
};

/**
 * 1. Triggered when a new activity is created.
 * 2. Calculates credits for the activity.
 * 3. Updates the activity document with the credits and "Approved" status.
 * 4. Atomically increments the user's totalCarbonCredits.
 * 5. Calls the Gemini AI to generate a suggestion.
 * 6. Saves the suggestion to the 'suggestions' collection.
 */
export const onActivityCreate = onDocumentCreated("activities/{activityId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) {
    logger.log("No data associated with the event");
    return;
  }
  const activityData = snapshot.data();
  const { userId, activityType, area, pesticideUsed } = activityData;
  const activityId = event.params.activityId;

  logger.info(`Processing new activity ${activityId} for user ${userId}`);

  // --- Step 1: Calculate Credits ---
  const baseCredits = practiceCreditMap[activityType] || 0;
  let calculatedCredits = baseCredits * (area || 1);
  if (pesticideUsed) {
    calculatedCredits *= 0.85; // 15% penalty for pesticide use
  }
  calculatedCredits = Math.round(calculatedCredits);

  // --- Step 2: Update Activity & User Profile in a Transaction ---
  const userRef = db.collection("users").doc(userId);
  const activityRef = snapshot.ref;

  try {
    await db.runTransaction(async (transaction) => {
      transaction.update(activityRef, {
        calculatedCredits: calculatedCredits,
        status: "Approved",
      });
      transaction.update(userRef, {
        totalCarbonCredits: FieldValue.increment(calculatedCredits),
      });
    });
    logger.info(`Successfully awarded ${calculatedCredits} credits to user ${userId}.`);
  } catch (error) {
    logger.error(`Transaction failed for activity ${activityId}:`, error);
    // Optionally, update activity status to "Rejected" on failure
    await activityRef.update({ status: "Rejected", calculatedCredits: 0 });
    return; // Stop if the transaction fails
  }

  // --- Step 3: Generate AI Suggestion ---
  try {
    const aiResponse = await calculateCarbonCredits(activityData as any);

    if (aiResponse.reductionAdvice) {
      const suggestionRef = db.collection("suggestions").doc();
      await suggestionRef.set({
        userId: userId,
        relatedActivityId: activityId,
        suggestionText: aiResponse.reductionAdvice,
        createdAt: FieldValue.serverTimestamp(),
        isRead: false,
      });
      logger.info(`Successfully generated and saved suggestion for activity ${activityId}.`);
    }
  } catch (error) {
    logger.error(`Failed to generate AI suggestion for activity ${activityId}:`, error);
  }
});


/**
 * Scheduled Cloud Function to update user ranks and populate the public leaderboard.
 */
export const updateleaderboard = onSchedule("every 1 hours", async () => {
    logger.info("Starting scheduled job to update leaderboard...");

    const usersRef = db.collection('users');
    const leaderboardRef = db.collection('leaderboard');
    
    const usersSnapshot = await usersRef.orderBy('totalCarbonCredits', 'desc').get();

    if (usersSnapshot.empty) {
        logger.info("No users found to rank.");
        return;
    }

    const batch = db.batch();
    const userDocs = usersSnapshot.docs;

    // Clear the existing leaderboard to remove old/deleted users
    const oldLeaderboardSnapshot = await leaderboardRef.get();
    oldLeaderboardSnapshot.forEach(doc => {
        batch.delete(doc.ref);
    });

    // Populate leaderboard and update ranks on user docs
    for (let i = 0; i < userDocs.length; i++) {
        const userDoc = userDocs[i];
        const userData = userDoc.data();
        const rank = i + 1;

        // Update rank on the private user document
        batch.update(userDoc.ref, { rank: rank });

        // Create a new entry in the public leaderboard collection
        const leaderboardDocRef = leaderboardRef.doc(userDoc.id);
        batch.set(leaderboardDocRef, {
            userId: userDoc.id,
            fullName: userData.fullName || 'Anonymous Farmer',
            totalCarbonCredits: userData.totalCarbonCredits || 0,
            rank: rank,
        });
    }

    try {
        await batch.commit();
        logger.info(`Successfully updated ranks and leaderboard for ${usersSnapshot.size} users.`);
    } catch (error) {
        logger.error("Error committing leaderboard batch update", error);
    }
});

    