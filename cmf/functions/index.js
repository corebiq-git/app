const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { defineSecret } = require("firebase-functions/params");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const RAZORPAY_KEY_ID = defineSecret("RAZORPAY_KEY_ID");
const RAZORPAY_KEY_SECRET = defineSecret("RAZORPAY_KEY_SECRET");
const RAZORPAY_WEBHOOK_SECRET = defineSecret("RAZORPAY_WEBHOOK_SECRET");
const REGION = "asia-south1";
const payDb = require("firebase-admin/firestore").getFirestore("cmdb0002-cmfilings");
const requests = payDb.collection("cmf_payment_requests");

exports.createPayRequest = onCall(
  { region: REGION, secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async ({auth, data}) => {
    if (!auth) throw new HttpsError("unauthenticated", "Sign in first.");
    const profile = await payDb.collection("cmf_admins").doc(auth.uid).get();
    if (profile.get("active") !== true || profile.get("role") !== "admin")
      throw new HttpsError("permission-denied", "An approved CMF admin account is required.");
    const base = data.base;
    if (!Number.isSafeInteger(base) || base < 100 || base > 980392156)
      throw new HttpsError("invalid-argument", "Check the amount.");
    const service = cleanText(data.service, 100, "description");
    const fee = Math.round(base / 50);
    const id = "CP-" + crypto.randomBytes(16).toString("hex");
    const ref = requests.doc(id);
    const payload = { service, base, fee, status: "Creating", link: "", test: true };
    await ref.create({ownerUid: auth.uid, collection: "payments", recordId: id, payload,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()});
    let link = "";
    if (data.gateway === true) {
      const key = RAZORPAY_KEY_ID.value();
      if (!key.startsWith("rzp_test_")) throw new HttpsError("failed-precondition", "Test keys required.");
      const token = Buffer.from(key + ":" + RAZORPAY_KEY_SECRET.value()).toString("base64");
      const response = await fetch("https://api.razorpay.com/v1/payment_links", {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: {Authorization: "Basic " + token, "Content-Type": "application/json"},
        body: JSON.stringify({amount: base + fee, currency: "INR", description: service,
          reference_id: id, accept_partial: false})
      });
      const result = await response.json();
      if (!response.ok || !result.id || !result.short_url)
        throw new HttpsError("failed-precondition", "Razorpay failed. Retry or select UPI only.");
      link = result.short_url;
    }
    await ref.update({"payload.link": link, "payload.status": "Pending"});
    return {id};
  }
);

exports.readPayRequest = onCall({region: REGION}, async ({data}) => {
  if (!/^CP-[a-f0-9]{32}$/.test(data.id)) throw new HttpsError("invalid-argument", "Invalid link.");
  const record = await requests.doc(data.id).get();
  const payment = record.get("payload");
  if (!payment || payment.status === "Creating") throw new HttpsError("not-found", "Request unavailable.");
  const {service, base, fee, status, link, test} = payment;
  return {service, base, fee, status, link, test};
});
function recordDocumentId(collectionName, recordId) {
  return encodeURIComponent(collectionName + "|" + String(recordId));
}

async function requireCmfAdmin(uid) {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in with Google first.");
  const profile = await db.collection("cmf_admins").doc(uid).get();
  if (!profile.exists || profile.get("active") !== true || profile.get("role") !== "admin") {
    throw new HttpsError("permission-denied", "This account is not approved as a CMF admin.");
  }
}

function cleanText(value, maxLength, fieldName) {
  const text = String(value || "").trim();
  if (!text || text.length > maxLength) {
    throw new HttpsError("invalid-argument", "Enter a valid " + fieldName + ".");
  }
  return text;
}

function normalizedPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 13) {
    throw new HttpsError("invalid-argument", "Enter a valid customer phone number.");
  }
  if (digits.length === 10) return "+91" + digits;
  return "+" + digits;
}

exports.createRazorpayPaymentLink = onCall(
  { region: REGION, secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async request => {
    const uid = request.auth && request.auth.uid;
    await requireCmfAdmin(uid);

    const data = request.data || {};
    const recordId = cleanText(data.recordId, 40, "payment reference");
    if (!/^PL-[A-Za-z0-9_-]+$/.test(recordId)) {
      throw new HttpsError("invalid-argument", "The payment reference is invalid.");
    }

    const professionalFee = Number(data.professionalFee);
    const governmentFee = Number(data.governmentFee);
    const gstApplied = data.gstApplied === true;
    if (!Number.isSafeInteger(professionalFee) || professionalFee < 0 ||
        !Number.isSafeInteger(governmentFee) || governmentFee < 0) {
      throw new HttpsError("invalid-argument", "Enter valid fee amounts.");
    }
    const totalRupees = professionalFee + governmentFee + (gstApplied ? Math.round(professionalFee * 0.18) : 0);
    if (!Number.isSafeInteger(totalRupees) || totalRupees < 1 || totalRupees > 10000000) {
      throw new HttpsError("invalid-argument", "The payment amount must be between ₹1 and ₹1 crore.");
    }

    const client = cleanText(data.client, 120, "client name");
    const service = cleanText(data.service, 180, "service description");
    const phone = normalizedPhone(data.phone);
    const reference = db.collection("cmf_records").doc(recordDocumentId("payments", recordId));

    const reservation = await db.runTransaction(async transaction => {
      const existing = await transaction.get(reference);
      if (existing.exists) return { existing: existing.data() };
      const payment = {
        id: recordId,
        client,
        phone: String(data.phone || "").trim(),
        service,
        professionalFee,
        governmentFee,
        gstApplied,
        total: totalRupees,
        status: "Creating",
        date: new Date().toISOString().slice(0, 10),
        link: "",
        razorpayId: ""
      };
      transaction.create(reference, {
        ownerUid: uid,
        collection: "payments",
        recordId,
        payload: payment,
        deleted: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return { payment };
    });

    if (reservation.existing) {
      const existingPayment = reservation.existing.payload || {};
      if (existingPayment.link && existingPayment.razorpayId) {
        return {
          shortUrl: existingPayment.link,
          razorpayId: existingPayment.razorpayId,
          status: existingPayment.status || "Pending"
        };
      }
      throw new HttpsError("already-exists", "A payment link request with this ID is already being processed.");
    }

    const keyId = RAZORPAY_KEY_ID.value();
    const keySecret = RAZORPAY_KEY_SECRET.value();
    if (!keyId.startsWith("rzp_test_")) {
      throw new HttpsError("failed-precondition", "CMF is currently configured for Razorpay Test Mode only.");
    }
    const basicAuth = Buffer.from(keyId + ":" + keySecret).toString("base64");
    const requestBody = {
      amount: totalRupees * 100,
      currency: "INR",
      accept_partial: false,
      reference_id: recordId,
      description: service,
      customer: { name: client, contact: phone },
      notes: { cmf_record_id: recordId, app: "cmf" }
    };

    try {
      const response = await fetch("https://api.razorpay.com/v1/payment_links", {
        method: "POST",
        headers: {
          "Authorization": "Basic " + basicAuth,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(20000)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.id || !result.short_url) {
        console.error("Razorpay Payment Link API rejected the request:", result.error && result.error.code);
        await reference.update({
          "payload.status": "Failed",
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        throw new HttpsError("failed-precondition", "Razorpay could not create this link. Check the Test Mode keys and account activation.");
      }

      await reference.update({
        payload: {
          ...reservation.payment,
          status: "Pending",
          link: result.short_url,
          razorpayId: result.id,
          razorpayStatus: result.status || "created"
        },
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return { shortUrl: result.short_url, razorpayId: result.id, status: "Pending" };
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      console.error("Razorpay API request failed:", error.message);
      await reference.update({
        "payload.status": "Failed",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }).catch(() => {});
      throw new HttpsError("unavailable", "Razorpay is temporarily unavailable. The payment record is saved; try again with a new link.");
    }
  }
);

exports.razorpayWebhook = onRequest(
  { region: REGION, secrets: [RAZORPAY_WEBHOOK_SECRET] },
  async (request, response) => {
    if (request.method !== "POST") {
      response.status(405).send("Method not allowed");
      return;
    }
    const rawBody = request.rawBody;
    const signature = String(request.get("X-Razorpay-Signature") || "");
    if (!Buffer.isBuffer(rawBody) || !signature) {
      response.status(400).send("Missing signature or body");
      return;
    }

    const expected = crypto.createHmac("sha256", RAZORPAY_WEBHOOK_SECRET.value()).update(rawBody).digest("hex");
    const receivedBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expected, "hex");
    if (receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) {
      response.status(401).send("Invalid signature");
      return;
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch (error) {
      response.status(400).send("Invalid JSON");
      return;
    }

    const eventName = String(payload.event || "");
    const statusByEvent = {
      "payment_link.paid": "Paid",
      "payment_link.partially_paid": "Partially Paid",
      "payment_link.expired": "Expired",
      "payment_link.cancelled": "Cancelled"
    };
    const nextStatus = statusByEvent[eventName];
    if (!nextStatus) {
      response.status(200).json({ received: true, ignored: true });
      return;
    }

    const link = payload.payload && payload.payload.payment_link && payload.payload.payment_link.entity;
    const referenceId = link && String(link.reference_id || "");
    if (!referenceId) {
      response.status(200).json({ received: true, ignored: true });
      return;
    }

    const razorpayEventId = String(request.get("x-razorpay-event-id") || "");
    const eventId = crypto.createHash("sha256")
      .update(razorpayEventId || rawBody)
      .digest("hex");
    const isRequest = /^CP-[a-f0-9]{32}$/.test(referenceId);
    const store = isRequest ? payDb : db;
    const eventRef = store.collection("cmf_webhook_events").doc(eventId);
    const paymentRef = isRequest ? requests.doc(referenceId) : db.collection("cmf_records").doc(recordDocumentId("payments", referenceId));
    let result = "updated";

    try {
      result = await store.runTransaction(async transaction => {
        const eventSnapshot = await transaction.get(eventRef);
        if (eventSnapshot.exists) return "duplicate";
        const paymentSnapshot = await transaction.get(paymentRef);
        if (!paymentSnapshot.exists) return "missing";
        const current = paymentSnapshot.data();
        if (current.collection !== "payments" || current.recordId !== referenceId) return "invalid";
        const currentStatus = current.payload && current.payload.status;
        const paymentEntity = payload.payload && payload.payload.payment && payload.payload.payment.entity;
        const paymentId = paymentEntity && paymentEntity.id ? String(paymentEntity.id) : "";
        if (currentStatus !== "Paid" || nextStatus === "Paid") {
          transaction.update(paymentRef, {
            "payload.status": nextStatus,
            "payload.razorpayStatus": String(link.status || ""),
            "payload.razorpayPaymentId": paymentId,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          });
        }
        transaction.create(eventRef, {
          event: eventName,
          referenceId,
          receivedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return "updated";
      });
    } catch (error) {
      console.error("Razorpay webhook processing failed:", error.message);
      response.status(500).send("Webhook processing failed");
      return;
    }

    if (result === "missing") {
      response.status(404).send("Payment record not found");
      return;
    }
    if (result === "invalid") {
      response.status(403).send("Invalid payment record");
      return;
    }
    response.status(200).json({ received: true, result });
  }
);
