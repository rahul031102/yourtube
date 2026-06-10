"use client";

import { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

declare global {
  interface Window {
    Razorpay: any;
  }
}

const loadRazorpayScript = () => {
  return new Promise<boolean>((resolve, reject) => {
    if (typeof window === "undefined") {
      return reject(false);
    }

    if (window.Razorpay) {
      return resolve(true);
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => reject(false);
    document.body.appendChild(script);
  });
};

interface UpgradePremiumProps {
  onUpgradeSuccess?: () => void;
}

export default function UpgradePremium({ onUpgradeSuccess }: UpgradePremiumProps) {
  const { user, login } = useUser();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [scriptLoaded, setScriptLoaded] = useState(false);

  useEffect(() => {
    loadRazorpayScript()
      .then(() => setScriptLoaded(true))
      .catch(() => setScriptLoaded(false));
  }, []);

  const handleUpgrade = async () => {
    if (!user) return;
    if (!scriptLoaded) {
      setError("Unable to load payment gateway. Please try again.");
      return;
    }

    const razorpayKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (!razorpayKey) {
      setError("Payment key is not configured.");
      return;
    }

    setError("");
    setMessage("");
    setLoading(true);

    try {
      const orderResponse = await axiosInstance.post("/payment/order", {
        userId: user._id,
      });

      const order = orderResponse.data.order;
      const options = {
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency,
        name: "YourTube Premium",
        description: "Upgrade to premium for unlimited downloads",
        order_id: order.id,
        prefill: {
          name: user.name || "",
          email: user.email || "",
        },
        theme: {
          color: "#2563eb",
        },
        handler: async (response: any) => {
          try {
            const verifyResponse = await axiosInstance.post("/payment/verify", {
              userId: user._id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            login(verifyResponse.data.user);
            setMessage("Payment successful. Your account is now Premium.");
            if (onUpgradeSuccess) onUpgradeSuccess();
          } catch (verifyError: any) {
            setError(
              verifyError?.response?.data?.message ||
                "Payment verification failed."
            );
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (orderError: any) {
      setError(orderError?.response?.data?.message || "Unable to start payment.");
      setLoading(false);
    }
  };

  if (!user || user.plan === "premium") {
    return null;
  }

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <div>
        <p className="text-sm font-semibold">Upgrade to Premium</p>
        <p className="text-sm text-gray-600">
          Unlimited downloads and premium access with Razorpay Test Mode.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button
          onClick={handleUpgrade}
          disabled={loading}
          className="w-full sm:w-auto"
        >
          {loading ? "Opening payment..." : "Upgrade to Premium"}
        </Button>
        <p className="text-xs text-gray-500">
          Use Razorpay Test Mode for fake cards and test payments only.
        </p>
      </div>
      {message && <p className="text-sm text-green-700">{message}</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
