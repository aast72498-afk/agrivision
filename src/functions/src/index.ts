import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

logger.info("Firebase functions initialized.");

// This scheduled function runs periodically to update user ranks.
export const updateleaderboardranks = onSchedule("every 60 minutes", async (event) => {
    logger.log("Running scheduled job to update leaderboard ranks.");

    try {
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
    } catch (error) {
        logger.error("Error updating leaderboard ranks:", error);
    }
});
