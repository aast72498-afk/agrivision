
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

logger.info("Firebase functions initialized.");

// This function triggers when a new activity is created.
export const onNewActivity = onDocumentCreated("activities/{activityId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) {
    logger.log("No data associated with the event");
    return;
  }
  const activity = snapshot.data();
  const activityId = event.params.activityId;
  const userId = activity.userId;

  logger.log(`New activity detected for user ${userId}:`, activity);

  try {
    // 1. Call Gemini to analyze the activity
    const analysisResult = await calculateCarbonCredits({
        ...activity,
        userId,
        // The flow expects these as data URIs, but the function receives them from the client
        // after they've been uploaded. For now, we'll pass empty strings if they don't exist.
        activityPhotoUrl: activity.photoUrls?.[0] || '',
        cropPhotoUrl: activity.photoUrls?.[1] || '',
        pesticidePhotoUrl: activity.photoUrls?.[2] || '',
    });

    // 2. Update the activity document with Gemini's results
    await snapshot.ref.update({
      calculatedCredits: analysisResult.estimatedCO2SavedKg,
      status: "Approved", // Always set status to Approved
      advice: analysisResult.reductionAdvice,
    });
    logger.log(`Activity ${activityId} updated with AI analysis and approved.`);

    // 3. Atomically update the user's total credits
    const userRef = db.collection("users").doc(userId);
    await userRef.update({
      totalCarbonCredits: FieldValue.increment(analysisResult.estimatedCO2SavedKg),
    });
    logger.log(`User ${userId} credits incremented by ${analysisResult.estimatedCO2SavedKg}.`);
    
    // 4. Create a new suggestion document
    const suggestionRef = db.collection("suggestions").doc();
    await suggestionRef.set({
        userId: userId,
        relatedActivityId: activityId,
        suggestionText: analysisResult.climateImpactAnalysis, // Using this field for the main suggestion
        createdAt: FieldValue.serverTimestamp(),
        isRead: false
    });
    logger.log(`Suggestion created for activity ${activityId}.`);


  } catch (error) {
    logger.error(`Error processing activity ${activityId}:`, error);
    // Optionally, update the activity to a "failed" state, though we are auto-approving
    await snapshot.ref.update({ status: 'Approved', advice: 'AI analysis could not be completed, but activity was approved.' });
  }
});


// This scheduled function runs every hour to update user ranks.
export const updateleaderboardranks = onSchedule("every 60 minutes", async (event) => {
    logger.log("Running scheduled job to update leaderboard ranks.");

    const usersSnapshot = await db.collection('users').orderBy('totalCarbonCredits', 'desc').get();

    if (usersSnapshot.empty) {
        logger.log("No users to rank.");
        return;
    }

    const batch = db.batch();
    let rank = 1;

    usersSnapshot.forEach(doc => {
        const userRef = db.collection('users').doc(doc.id);
        batch.update(userRef, { rank: rank++ });
    });

    await batch.commit();
    logger.log(`Leaderboard ranks updated for ${usersSnapshot.size} users.`);
});
