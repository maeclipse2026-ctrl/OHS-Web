import React, { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Send, Square, Trash2, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RippleButton } from './UI';

interface VoiceRecorderProps {
  maxSeconds?: number;
  disabled?: boolean;
  sending?: boolean;
  onSend: (blob: Blob, durationSec: number, mimeType: string) => Promise<void>;
  onSwitchToText?: () => void;
}

function pickSupportedMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return '';
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  maxSeconds = 60,
  disabled = false,
  sending = false,
  onSend,
  onSwitchToText,
}) => {
  const { lang, a11y } = useApp();
  const [state, setState] = useState<'idle' | 'recording' | 'preview'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [mimeType, setMimeType] = useState('audio/webm');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);

  const cleanupMedia = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupMedia();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg(
        lang === 'ar'
          ? 'متصفحك لا يدعم تسجيل الصوت. يمكنك كتابة رسالة نصية بدلاً من ذلك.'
          : 'Voice recording is not supported in this browser. You can write a text message instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickSupportedMime();
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsed(0);
      setMimeType(recorder.mimeType || mime || 'audio/webm');

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mime || 'audio/webm';
        const finalBlob = new Blob(chunksRef.current, { type: finalMime });
        cleanupMedia();
        if (finalBlob.size < 64) {
          setState('idle');
          return;
        }
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setBlob(finalBlob);
        setMimeType(finalMime);
        setPreviewUrl(URL.createObjectURL(finalBlob));
        setState('preview');
      };

      recorder.start(250);
      setState('recording');

      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsed(elapsedRef.current);
        if (elapsedRef.current >= maxSeconds) {
          stopRecording();
        }
      }, 1000);
    } catch {
      cleanupMedia();
      setErrorMsg(
        lang === 'ar'
          ? 'لم يتم السماح بالوصول إلى الميكروفون. فعّل إذن الميكروفون أو أرسل رسالة نصية.'
          : 'Microphone permission was denied. Enable microphone access or switch to text.'
      );
    }
  };

  const resetRecording = () => {
    cleanupMedia();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setBlob(null);
    setElapsed(0);
    setState('idle');
  };

  const handleSend = async () => {
    if (!blob || sending) return;
    await onSend(blob, Math.max(1, elapsed), mimeType);
    resetRecording();
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      {errorMsg && (
        <div className="rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/25 p-3 text-xs font-semibold text-[var(--color-danger)] flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {onSwitchToText && (
            <button
              type="button"
              onClick={onSwitchToText}
              className="self-start underline font-extrabold cursor-pointer"
            >
              {lang === 'ar' ? 'التبديل إلى الرسالة النصية' : 'Switch to text message'}
            </button>
          )}
        </div>
      )}

      {state === 'idle' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold">
              {lang === 'ar' ? 'تسجيل رسالة صوتية خاصة' : 'Record a private voice message'}
            </p>
            <p className="text-[11px] text-[var(--color-muted)] tabular-nums">
              {lang === 'ar'
                ? `الحد الأقصى للتسجيل ${maxSeconds} ثانية — يعمل على جميع الأجهزة`
                : `Maximum duration ${maxSeconds} seconds — plays on all devices`}
            </p>
          </div>
          <RippleButton size="sm" onClick={startRecording} disabled={disabled || sending}>
            <Mic className="w-4 h-4" />
            <span>{lang === 'ar' ? 'بدء التسجيل' : 'Start Recording'}</span>
          </RippleButton>
        </div>
      )}

      {state === 'recording' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-[var(--color-danger)] animate-pulse" />
              <span className="text-sm font-extrabold tabular-nums">
                {formatTimer(elapsed)} / {formatTimer(maxSeconds)}
              </span>
            </div>
            {/* Simple responsive waveform bars */}
            <div className="flex items-end gap-1 h-6" aria-hidden="true">
              {[0.5, 0.9, 0.65, 1, 0.75, 0.55, 0.85, 0.6, 0.95, 0.7].map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full bg-[var(--color-primary)] ${
                    a11y.reduceMotion ? '' : 'animate-pulse'
                  }`}
                  style={{
                    height: `${Math.round(h * 100)}%`,
                    animationDelay: `${i * 75}ms`,
                  }}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <RippleButton size="sm" variant="secondary" onClick={resetRecording}>
              <Trash2 className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</span>
            </RippleButton>
            <RippleButton size="sm" variant="danger" onClick={stopRecording}>
              <Square className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إيقاف ومعاينة' : 'Stop & Preview'}</span>
            </RippleButton>
          </div>
        </div>
      )}

      {state === 'preview' && previewUrl && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{lang === 'ar' ? 'معاينة التسجيل الصوتي' : 'Voice Preview'}</span>
            <span className="text-[var(--color-muted)] tabular-nums">{formatTimer(elapsed)}</span>
          </div>
          <audio controls src={previewUrl} className="w-full h-10" />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <RippleButton size="sm" variant="secondary" onClick={resetRecording} disabled={sending}>
              <RotateCcw className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إعادة التسجيل' : 'Re-record'}</span>
            </RippleButton>
            <RippleButton size="sm" onClick={handleSend} disabled={sending}>
              <Send className="w-4 h-4" />
              <span>
                {sending
                  ? lang === 'ar'
                    ? 'جارٍ الإرسال…'
                    : 'Sending…'
                  : lang === 'ar'
                    ? 'إرسال الصوت'
                    : 'Send Voice'}
              </span>
            </RippleButton>
          </div>
        </div>
      )}
    </div>
  );
};
