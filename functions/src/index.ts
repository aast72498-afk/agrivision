import * as logger from "firebase-functions/logger";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

import { calculateCarbonCredits, CalculateCarbonCreditsInput, CalculateCarbonCreditsOutput } from "./calculate-carbon-credits";

// Initialize Firebase Admin SDK if not already initialized
if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

/**
 * Cloud Function to process a new activity, calculate credits, and generate suggestions.
 */
export const processnewactivity = onDocumentCreated(
  "users/{userId}/activities/{activityId}",
  async (event) => {
    logger.info("Processing new activity...", { params: event.params });

    const snapshot = event.data;
    if (!snapshot) {
      logger.log("No data associated with the event");
      return;
    }
    const activityData = snapshot.data();
    const { userId, activityId } = event.params;

    // 1. Call the AI flow to calculate credits and get advice
    const aiInput: CalculateCarbonCreditsInput = {
      activityName: activityData.activityName,
      area: activityData.area,
      practiceFactor: activityData.practiceFactor,
      pesticideUsed: activityData.pesticideUsed,
      pesticideAmount: activityData.pesticideAmount,
      notes: activityData.notes,
      activityPhotoUrl: activityData.activityPhotoUrl,
      cropPhotoUrl: activityData.cropPhotoUrl,
      pesticidePhotoUrl: activityData.pesticidePhotoUrl,
    };

    let aiResult: CalculateCarbonCreditsOutput;
    try {
      aiResult = await calculateCarbonCredits(aiInput);
      logger.info("AI analysis complete", { result: aiResult });
    } catch (error) {
      logger.error("Error calling AI flow", error);
      // Update activity with error status
      await snapshot.ref.update({ verificationStatus: "Rejected", rewardPoints: 0 });
      return;
    }

    const { isApproved, rewardPoints, reductionAdvice } = aiResult;

    // Start a batch to perform multiple writes atomically
    const batch = db.batch();

    // 2. Update the activity document with the AI results
    const activityRef = snapshot.ref;
    batch.update(activityRef, {
      verificationStatus: isApproved ? "Verified" : "Rejected",
      rewardPoints: rewardPoints,
      calculatedCredits: aiResult.estimatedCO2SavedKg,
    });

    // 3. If approved, update the user's total credits
    if (isApproved && rewardPoints > 0) {
      const userRef = db.collection("users").doc(userId);
      batch.update(userRef, {
        totalCarbonCredits: FieldValue.increment(rewardPoints),
      });
    }

    // 4. Save the AI suggestion to the 'suggestions' subcollection
    if (reductionAdvice) {
      const suggestionRef = db.collection("users").doc(userId).collection("suggestions").doc();
      batch.set(suggestionRef, {
        userId: userId,
        relatedActivityId: activityId,
        suggestionText: reductionAdvice,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    
    // Commit the batch
    try {
      await batch.commit();
      logger.info("Successfully processed activity and updated all documents.");
    } catch (error) {
      logger.error("Error committing batch updates", error);
    }
  }
);


/**
 * Scheduled Cloud Function to update user ranks for the leaderboard.
 */
export const updateleaderboardranks = onSchedule("every 1 hours", async () => {
    logger.info("Starting scheduled job to update leaderboard ranks...");

    const usersRef = db.collection('users');
    const snapshot = await usersRef.orderBy('totalCarbonCredits', 'desc').get();

    if (snapshot.empty) {
        logger.info("No users found to rank.");
        return;
    }

    const batch = db.batch();
    let rank = 1;

    snapshot.forEach(doc => {
        const userRef = usersRef.doc(doc.id);
        batch.update(userRef, { rank: rank });
        rank++;
    });

    try {
        await batch.commit();
        logger.info(`Successfully updated ranks for ${snapshot.size} users.`);
    } catch (error) {
        logger.error("Error updating user ranks in batch", error);
    }
});
