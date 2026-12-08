
import admin from "firebase-admin";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const serviceAccount = {
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
};

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });

  console.log("✅ Firebase Admin initialized");
}

const adminDb = admin.firestore();
const adminAuth = admin.auth();

/**
 * Verify Firebase ID token from the request.
 * Requires verified email and SMS MFA.
 */
async function verifyAuthToken(request: Request) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return null;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);

    if (decodedToken.email_verified !== true) {
      return null;
    }

    // Require SMS Multi-Factor Authentication
    if (decodedToken.firebase?.sign_in_second_factor !== "phone") {
      return null;
    }

    if (decodedToken.mfaEnrolled !== true) {
      return null;
    }

    return decodedToken;
  } catch (error) {
    console.error("Firebase token verification failed:", error);
    return null;
  }
}

/**
 * Verify that the authenticated user has the admin role in Firestore.
 */
async function verifyAdminToken(request: Request) {
  const decodedToken = await verifyAuthToken(request);

  if (!decodedToken) {
    return null;
  }

  try {
    const userDoc = await adminDb
      .collection("users")
      .doc(decodedToken.uid)
      .get();

    if (!userDoc.exists || userDoc.data()?.role !== "admin") {
      return null;
    }

    return decodedToken;
  } catch (error) {
    console.error("Admin verification failed:", error);
    return null;
  }
}

async function setMfaEnrolledClaim(uid: string) {
  const userRecord = await adminAuth.getUser(uid);

  const hasPhoneFactor =
    userRecord.multiFactor?.enrolledFactors.some(
      (factor) => factor.factorId === "phone"
    ) ?? false;

  if (!userRecord.emailVerified || !hasPhoneFactor) {
    throw new Error(
      "Verified email and enrolled SMS factor are required."
    );
  }

  const existingClaims = userRecord.customClaims || {};

  await adminAuth.setCustomUserClaims(uid, {
    ...existingClaims,
    mfaEnrolled: true,
  });
}

export {
  adminDb,
  adminAuth,
  verifyAuthToken,
  verifyAdminToken,
  setMfaEnrolledClaim,
};
