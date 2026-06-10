import Razorpay from "razorpay";
import crypto from "crypto";
import users from "../Modals/Auth.js";
import paymentModel from "../Modals/payment.js";

const razorpayInstance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

export const createOrder = async (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ message: "User id is required." });
  }

  try {
    const user = await users.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const amount = 19900; // ₹199 in paise
    const options = {
      amount,
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
      payment_capture: 1,
    };

    const order = await razorpayInstance.orders.create(options);

    return res.status(201).json({
      order,
      message: "Order created successfully.",
    });
  } catch (error) {
    console.error("Create order error:", error);
    return res.status(500).json({ message: "Unable to create order." });
  }
};

export const verifyPayment = async (req, res) => {
  const { userId, razorpay_payment_id, razorpay_order_id, razorpay_signature } = req.body;

  if (!userId || !razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
    return res.status(400).json({ message: "Missing payment verification fields." });
  }

  try {
    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({ message: "Payment verification failed." });
    }

    const user = await users.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const paymentRecord = await paymentModel.create({
      viewer: userId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      amount: 19900,
      currency: "INR",
      status: "paid",
    });

    user.plan = "premium";
    await user.save();

    return res.status(200).json({
      message: "Payment verified and account upgraded.",
      payment: paymentRecord,
      user,
    });
  } catch (error) {
    console.error("Verify payment error:", error);
    return res.status(500).json({ message: "Unable to verify payment." });
  }
};
