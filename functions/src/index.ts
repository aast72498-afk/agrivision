import * as logger from "firebase-functions/logger";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

// Initialize Firebase Admin SDK if not already initialized
if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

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
