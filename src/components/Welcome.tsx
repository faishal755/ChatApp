"use client";
import React from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  MessageCircle,
  MessageCircleAlertIcon,
} from "lucide-react";
import Link from "next/link";

interface WelcomeProps {
  onNext?: () => void;
}

function Welcome({ onNext }: WelcomeProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen text-center p-6 bg-white text-gray-900">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="flex items-center gap-3"
      >
        <MessageCircle className="w-10 h-10 text-green-600" />
        <h1 className="text-4xl md:text-5xl font-extrabold text-green-700">
          ChatApp
        </h1>
      </motion.div>

      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.3 }}
        className="mt-2 text-gray-700 text-lg md:text-xl max-w-lg"
      >
        Welcome to ChatApp . Tap &quot;Next&quot; to
        signIn and continue to chat across the world.
      </motion.p>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.45 }}
        className="mt-10 flex items-center justify-center gap-10"
      >
        <MessageCircleAlertIcon className="w-24 h-24 md:w-32 md:h-32 text-green-600" />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.6 }}
        className="mt-10 flex flex-col items-center gap-3"
      >
        {onNext ? (
          <button
            type="button"
            onClick={onNext}
            className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-8 rounded-3xl shadow-md transition-all duration-200 cursor-pointer"
          >
            Next
            <ArrowRight className="w-5 h-5" />
          </button>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-8 rounded-3xl shadow-md transition-all duration-200"
          >
            Next
            <ArrowRight className="w-5 h-5" />
          </Link>
        )}

        <p className="text-sm text-gray-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-green-700 font-semibold hover:underline"
          >
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  );
}

export default Welcome;
