"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type FaceApiModule = typeof import("face-api.js");

const MODELS_URI = "https://justadudewhohacks.github.io/face-api.js/models";
const STABLE_MS = 700;
const MIN_FACE_SIZE = 60;
const TARGET_WIDTH = 720;
const DETECTOR_INPUT_SIZE = 224;

type Status =
  | "idle"
  | "requestingCamera"
  | "loadingModels"
  | "scanning"
  | "locked"
  | "captured"
  | "error";

type Props = {
  onCapture: (dataUrl: string) => void;
  disabled?: boolean;
};

export default function Capture({ onCapture, disabled }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const faceApiRef = useRef<FaceApiModule | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lockStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const capturedRef = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const stopStream = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return null;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;
    const scale = Math.min(1, TARGET_WIDTH / vw);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  }, []);

  const start = useCallback(async () => {
    setErrorMsg(null);
    capturedRef.current = false;
    lockStartRef.current = null;
    setProgress(0);
    setStatus("loadingModels");

    try {
      if (!faceApiRef.current) {
        const mod = await import("face-api.js");
        await mod.nets.tinyFaceDetector.loadFromUri(MODELS_URI);
        faceApiRef.current = mod;
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Couldn't load face detection model. Check your network.");
      setStatus("error");
      return;
    }

    setStatus("requestingCamera");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
    } catch (err) {
      console.error(err);
      setErrorMsg("Camera access denied. Allow camera in your browser to continue.");
      setStatus("error");
      return;
    }

    setStatus("scanning");

    const tick = async () => {
      if (capturedRef.current) return;
      const video = videoRef.current;
      const overlay = overlayRef.current;
      const faceApi = faceApiRef.current;
      if (!video || !overlay || !faceApi) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const detection = await faceApi.detectSingleFace(
        video,
        new faceApi.TinyFaceDetectorOptions({ inputSize: DETECTOR_INPUT_SIZE, scoreThreshold: 0.4 }),
      );

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (overlay.width !== vw) overlay.width = vw;
      if (overlay.height !== vh) overlay.height = vh;
      const octx = overlay.getContext("2d");
      if (octx) {
        octx.clearRect(0, 0, overlay.width, overlay.height);
        if (detection) {
          const { x, y, width, height } = detection.box;
          octx.strokeStyle = "rgba(72, 207, 173, 0.9)";
          octx.lineWidth = 4;
          octx.strokeRect(x, y, width, height);
        }
      }

      if (detection && detection.box.width >= MIN_FACE_SIZE) {
        if (lockStartRef.current == null) lockStartRef.current = performance.now();
        const elapsed = performance.now() - lockStartRef.current;
        setProgress(Math.min(1, elapsed / STABLE_MS));
        setStatus("locked");
        if (elapsed >= STABLE_MS && !capturedRef.current) {
          capturedRef.current = true;
          const dataUrl = captureFrame();
          stopStream();
          setStatus("captured");
          if (dataUrl) onCapture(dataUrl);
          return;
        }
      } else {
        lockStartRef.current = null;
        setProgress(0);
        setStatus("scanning");
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [captureFrame, onCapture, stopStream]);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const statusLabel = (() => {
    switch (status) {
      case "idle":
        return "Tap to start the camera";
      case "loadingModels":
        return "Loading face detector…";
      case "requestingCamera":
        return "Requesting camera…";
      case "scanning":
        return "Looking for a face…";
      case "locked":
        return `Locked on — hold still (${Math.round(progress * 100)}%)`;
      case "captured":
        return "Captured!";
      case "error":
        return errorMsg ?? "Something went wrong.";
    }
  })();

  const showStart = status === "idle" || status === "error";

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <div className="relative w-full max-w-xl aspect-[4/3] bg-black rounded-2xl overflow-hidden border border-neutral-800 shadow-xl">
        <video
          ref={videoRef}
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
        />
        <canvas
          ref={overlayRef}
          className="absolute inset-0 w-full h-full pointer-events-none scale-x-[-1]"
        />
        {showStart && (
          <button
            type="button"
            onClick={start}
            disabled={disabled}
            className="absolute inset-0 flex items-center justify-center bg-neutral-900/70 backdrop-blur text-white text-lg font-medium hover:bg-neutral-800/70 transition-colors disabled:opacity-50"
          >
            {status === "error" ? "Try again" : "Start camera"}
          </button>
        )}
        {status === "locked" && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-neutral-700">
            <div
              className="h-full bg-emerald-400 transition-[width] duration-100"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
      </div>
      <p className="text-sm text-neutral-400 text-center min-h-[1.25rem]">{statusLabel}</p>
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
