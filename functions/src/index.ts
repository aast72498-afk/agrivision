import * as logger from "firebase-functions/logger";
import { initializeApp, getApps } from "firebase-admin/app";

if (!getApps().length) {
  initializeApp();
}

logger.info("Firebase functions initialized.");
