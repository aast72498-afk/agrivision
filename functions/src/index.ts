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
 * Scheduled Cloud Function to update user ranks and populate the public leaderboard.
 */
export const updateleaderboardranks = onSchedule("every 1 hours", async () => {
    logger.info("Starting scheduled job to update leaderboard...");

    const usersRef = db.collection('users');
    const leaderboardRef = db.collection('leaderboard');
    
    // Get all users ordered by their carbon credits
    const usersSnapshot = await usersRef.orderBy('totalCarbonCredits', 'desc').get();

    if (usersSnapshot.empty) {
        logger.info("No users found to rank.");
        return;
    }

    const batch = db.batch();
    let rank = 1;

    // First, clear the existing leaderboard to remove old entries
    const oldLeaderboardSnapshot = await leaderboardRef.get();
    oldLeaderboardSnapshot.forEach(doc => {
        batch.delete(doc.ref);
    });

    // Now, populate the leaderboard and update user ranks
    usersSnapshot.forEach(userDoc => {
        const userData = userDoc.data();
        
        // Update the rank on the private user document
        const userRef = usersRef.doc(userDoc.id);
        batch.update(userRef, { rank: rank });

        // Create a new entry in the public leaderboard collection
        const leaderboardDocRef = leaderboardRef.doc(userDoc.id);
        batch.set(leaderboardDocRef, {
            userId: userDoc.id,
            fullName: userData.fullName || 'Anonymous Farmer',
            totalCarbonCredits: userData.totalCarbonCredits || 0,
            rank: rank,
        });

        rank++;
    });

    try {
        await batch.commit();
        logger.info(`Successfully updated ranks and leaderboard for ${usersSnapshot.size} users.`);
    } catch (error) {
        logger.error("Error committing leaderboard batch update", error);
    }
});

    