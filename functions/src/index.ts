import * as logger from "firebase-functions/logger";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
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
 * Cloud Function to process a new activity and calculate credits.
 * This function handles the immediate verification and credit calculation.
 */
export const processnewactivity = onDocumentCreated(
  "users/{userId}/activities/{activityId}",
  async (event) => {
    logger.info("Processing new activity for credit calculation...", { params: event.params });

    const snapshot = event.data;
    if (!snapshot) {
      logger.log("No data associated with the event");
      return;
    }
    const activityData = snapshot.data();

    // 1. Call the AI flow to calculate credits.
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
      logger.info("AI credit analysis complete", { result: aiResult });
    } catch (error) {
      logger.error("Error calling AI flow for credits", error);
      // Update activity with error status
      await snapshot.ref.update({ verificationStatus: "Rejected", rewardPoints: 0, calculatedCredits: 0 });
      return;
    }

    const { isApproved, rewardPoints, estimatedCO2SavedKg } = aiResult;
    const userRef = db.collection("users").doc(event.params.userId);

    // 2. Update the activity document with the AI results.
    // This update will trigger the next function to generate suggestions.
    await snapshot.ref.update({
      verificationStatus: isApproved ? "Verified" : "Rejected",
      rewardPoints: rewardPoints,
      calculatedCredits: estimatedCO2SavedKg,
      // Pass advice for the next function through the document update
      reductionAdvice: aiResult.reductionAdvice
    });

    // 3. If approved, update the user's total credits.
    if (isApproved && rewardPoints > 0) {
      await userRef.update({
        totalCarbonCredits: FieldValue.increment(rewardPoints),
      });
      logger.info(`Incremented credits for user ${event.params.userId} by ${rewardPoints}`);
    } else {
        logger.info(`No credits awarded for activity ${event.params.activityId}`);
    }
  }
);


/**
 * Cloud Function to generate an AI suggestion after an activity has been verified.
 * This runs separately to avoid blocking the initial credit calculation.
 */
export const generateaisuggestion = onDocumentUpdated(
    "users/{userId}/activities/{activityId}",
    async (event) => {
        logger.info("Generating AI suggestion for updated activity...", { params: event.params });

        const snapshot = event.data;
        if (!snapshot) {
            logger.log("No data associated with the event");
            return;
        }

        const activityDataAfter = snapshot.after.data();
        const activityDataBefore = snapshot.before.data();

        // Check if the verification status just changed to 'Verified' or 'Rejected'
        const isJustVerified = activityDataAfter.verificationStatus !== 'Pending' && activityDataBefore.verificationStatus === 'Pending';
        
        if (!isJustVerified) {
            logger.info("Not a new verification, skipping suggestion generation.");
            return;
        }
        
        const { userId, activityId } = event.params;
        const reductionAdvice = activityDataAfter.reductionAdvice;

        // 4. If advice exists, save it to the 'suggestions' subcollection
        if (reductionAdvice) {
            const suggestionRef = db.collection("users").doc(userId).collection("suggestions").doc();
            await suggestionRef.set({
                userId: userId,
                relatedActivityId: activityId,
                suggestionText: reductionAdvice,
                createdAt: FieldValue.serverTimestamp(),
            });
            logger.info(`Saved new AI suggestion for activity ${activityId}`);
            
            // Clean up the advice from the activity document after it's been processed
            await snapshot.after.ref.update({ reductionAdvice: FieldValue.delete() });

        } else {
            logger.info(`No suggestion advice found for activity ${activityId}`);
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