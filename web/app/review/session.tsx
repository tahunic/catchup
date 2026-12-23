"use client";

import { useState } from "react";

/** Keeps the finished review on screen when the page refreshes and nothing is due any more. */
export function ReviewSession({ quiz, empty }: { quiz: React.ReactNode; empty: React.ReactNode }) {
  const [first] = useState(quiz);
  return first || empty;
}
