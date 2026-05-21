"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type FaceApiModule = typeof import("face-api.js");

const MODELS_URI = "https://justadudewhohacks.github.io/face-api.js/models";
const COUNTDOWN_SECONDS = 3;
const MIN_FACE_SIZE = 60;
const TARGET_WIDTH = 720;
const DETECTOR_INPUT_SIZE = 224;

type Status =
  | "idle"
  | "requestingCamera"
  | "loadingModels"
  | "scanning"
  | "counting"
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
  const countdownStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const capturedRef = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);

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

  const drawCorners = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    locked: boolean,
  ) => {
    const armLen = Math.max(16, Math.min(w, h) * 0.18);
    ctx.lineWidth = 6;
    ctx.strokeStyle = locked
      ? "rgba(52, 211, 153, 1)" // emerald-400 when counting
      : "rgba(255, 255, 255, 0.85)"; // white while scanning
    ctx.lineCap = "round";

    const corners: Array<[number, number, number, number, number, number]> = [
      [x, y + armLen, x, y, x + armLen, y], // top-left
      [x + w - armLen, y, x + w, y, x + w, y + armLen], // top-right
      [x, y + h - armLen, x, y + h, x + armLen, y + h], // bottom-left
      [x + w - armLen, y + h, x + w, y + h, x + w, y + h - armLen], // bottom-right
    ];
    for (const [x1, y1, x2, y2, x3, y3] of corners) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    }
  };

  const start = useCallback(async () => {
    setErrorMsg(null);
    capturedRef.current = false;
    countdownStartRef.current = null;
    setCountdown(null);
    setFlash(false);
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
      const faceOk = detection && detection.box.width >= MIN_FACE_SIZE;

      if (octx) {
        octx.clearRect(0, 0, overlay.width, overlay.height);
        if (detection) {
          const { x, y, width, height } = detection.box;
          drawCorners(octx, x, y, width, height, Boolean(faceOk && countdownStartRef.current != null));
        }
      }

      if (faceOk) {
        if (countdownStartRef.current == null) {
          countdownStartRef.current = performance.now();
          setStatus("counting");
        }
        const elapsed = performance.now() - countdownStartRef.current;
        const remaining = Math.max(0, COUNTDOWN_SECONDS - elapsed / 1000);
        const display = remaining > 0 ? Math.ceil(remaining) : 0;
        setCountdown(display);

        if (elapsed >= COUNTDOWN_SECONDS * 1000 && !capturedRef.current) {
          capturedRef.current = true;
          const dataUrl = captureFrame();
          setFlash(true);
          setStatus("captured");
          setTimeout(() => {
            stopStream();
            if (dataUrl) onCapture(dataUrl);
          }, 180);
          return;
        }
      } else {
        if (countdownStartRef.current != null) {
          countdownStartRef.current = null;
          setCountdown(null);
          setStatus("scanning");
        }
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
        return "> tap_to_start";
      case "loadingModels":
        return "> loading_detector";
      case "requestingCamera":
        return "> requesting_camera_access";
      case "scanning":
        return "> scanning_for_face";
      case "counting":
        return countdown && countdown > 0 ? "> hold_still" : "> snap";
      case "captured":
        return "> frame_captured";
      case "error":
        return `ERR: ${errorMsg ?? "unknown"}`;
    }
  })();

  const showStart = status === "idle" || status === "error";

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="relative w-full max-w-xl aspect-[4/3] bg-black overflow-hidden border border-emerald-400/30">
        {/* corner ticks */}
        <span className="absolute -top-px -left-px w-3 h-3 border-t border-l border-emerald-400/60 z-10" />
        <span className="absolute -top-px -right-px w-3 h-3 border-t border-r border-emerald-400/60 z-10" />
        <span className="absolute -bottom-px -left-px w-3 h-3 border-b border-l border-emerald-400/60 z-10" />
        <span className="absolute -bottom-px -right-px w-3 h-3 border-b border-r border-emerald-400/60 z-10" />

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

        {/* top HUD overlay */}
        {!showStart && (
          <div className="absolute top-2 left-2 right-2 flex justify-between font-mono text-[10px] text-emerald-300/90 pointer-events-none z-10">
            <span>// CAM_IN</span>
            <span className="tabular">DETECT_v224</span>
          </div>
        )}

        {status === "counting" && countdown != null && countdown > 0 && (
          <div
            key={countdown}
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
          >
            <span className="font-mono text-[10rem] sm:text-[14rem] leading-none font-bold text-emerald-300 drop-shadow-[0_0_30px_rgba(0,0,0,0.9)] animate-[countdownPop_1s_ease-out_forwards] tabular">
              {countdown}
            </span>
          </div>
        )}

        {flash && (
          <div className="pointer-events-none absolute inset-0 bg-white animate-[flash_180ms_ease-out_forwards] z-30" />
        )}

        {showStart && (
          <button
            type="button"
            onClick={start}
            disabled={disabled}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-950/80 backdrop-blur-sm hover:bg-neutral-900/80 transition-colors disabled:opacity-50 z-20 group"
          >
            <span className="font-mono text-[10px] text-emerald-300/80 uppercase tracking-[0.2em]">
              {status === "error" ? "// retry" : "// initialize"}
            </span>
            <span className="font-mono text-2xl text-neutral-50 uppercase tracking-[0.1em] group-hover:text-emerald-300 transition-colors">
              {status === "error" ? "try_again" : "start_camera"}
            </span>
          </button>
        )}
      </div>
      <p className="font-mono text-xs text-emerald-300/90 text-center min-h-[1rem] tracking-wider">
        {statusLabel}
        {(status === "scanning" || status === "loadingModels" || status === "requestingCamera") && (
          <span className="cursor"></span>
        )}
      </p>
      <canvas ref={canvasRef} className="hidden" />

      <style jsx global>{`
        @keyframes countdownPop {
          0% { transform: scale(0.4); opacity: 0; }
          25% { transform: scale(1.15); opacity: 1; }
          80% { transform: scale(1); opacity: 1; }
          100% { transform: scale(0.9); opacity: 0; }
        }
        @keyframes flash {
          0% { opacity: 0.9; }
          100% { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
