"use client";

import { useEffect, useRef } from "react";
import { CheckCircleIcon, ExclamationCircleIcon } from "@heroicons/react/24/outline";

export default function FormFeedback({ kind = "error", message, id }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!message || kind !== "error") return;
    // Let a closing confirmation dialog restore focus before announcing the error.
    const frame = requestAnimationFrame(() => ref.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [message, kind]);
  if (!message) return null;
  const Icon = kind === "error" ? ExclamationCircleIcon : CheckCircleIcon;
  return <div id={id} ref={ref} tabIndex={-1} className={`form-feedback ${kind}`} role={kind === "error" ? "alert" : "status"} aria-atomic="true"><Icon aria-hidden="true" /><p>{message}</p></div>;
}
