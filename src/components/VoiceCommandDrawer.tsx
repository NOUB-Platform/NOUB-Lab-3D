import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Zap } from 'lucide-react';
import {
  VoiceCommand,
  VoiceProviderMode,
  VoiceServerStatus,
} from '../types/sports';
import { parseLocalVoiceCommand } from '../sports/voiceCommandParser';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  readonly length: number;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface VoiceCommandDrawerProps {
  lang: 'ar' | 'en';
  onExecuteCommand: (cmd: VoiceCommand) => void;
}

const QUICK_CHIPS_AR = [
  'اعمل ٦ ضغط',
  'العب دمبل ٤ عدات',
  'البار ٥ عدات',
  'لبّسه تايكوندو',
  'الجلد البشري',
  'وقف',
];

const QUICK_CHIPS_EN = [
  '6 pushups',
  '4 dumbbell reps',
  '5 barbell reps',
  'taekwondo outfit',
  'human skin',
  'stop',
];

export const VoiceCommandDrawer: React.FC<VoiceCommandDrawerProps> = ({
  lang,
  onExecuteCommand,
}) => {
  const isAr = lang === 'ar';
  const [mode, setMode] = useState<VoiceProviderMode>('auto');
  const [serverStatus, setServerStatus] = useState<VoiceServerStatus>({
    aiConfigured: false,
    provider: 'none',
  });
  const [textInput, setTextInput] = useState('');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    heard: string;
    message: string;
    source: 'local' | 'ai' | 'error';
  } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = getSpeechRecognitionCtor() !== null;

  useEffect(() => {
    let active = true;
    fetch('/api/voice-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: VoiceServerStatus | null) => {
        if (active && data && typeof data.aiConfigured === 'boolean') {
          setServerStatus(data);
        }
      })
      .catch(() => {
        // Silent fallback to built-in instant command mode
      });
    return () => {
      active = false;
      recognitionRef.current?.stop();
    };
  }, []);

  const runCommandText = useCallback(
    async (raw: string) => {
      const cleaned = raw.trim();
      if (!cleaned) return;

      setBusy(true);
      // 1. Always try deterministic local rules first for zero-latency execution on built-in commands
      let resolved: VoiceCommand | null = parseLocalVoiceCommand(cleaned, lang);

      // 2. If not matched locally, upgrade to server-side AI API (when in Auto mode & configured)
      if (!resolved && mode === 'auto' && serverStatus.aiConfigured) {
        try {
          const resp = await fetch('/api/voice-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: cleaned, lang }),
          });
          if (resp.ok) {
            const payload = (await resp.json()) as { command?: VoiceCommand | null };
            if (payload.command) {
              resolved = payload.command;
            }
          }
        } catch {
          // Graceful fallback: report unrecognized below
        }
      }

      setBusy(false);

      if (resolved) {
        onExecuteCommand(resolved);
        setFeedback({
          ok: true,
          heard: cleaned,
          message: isAr ? resolved.replyAr : resolved.replyEn,
          source: resolved.source,
        });
      } else {
        setFeedback({
          ok: false,
          heard: cleaned,
          message: isAr
            ? 'لم أفهم الأمر — جرّب: "اعمل ٦ ضغط" أو "العب بار ٤ عدات" أو "تايكوندو".'
            : 'Command not recognized — try "6 pushups", "barbell 4 reps", or "taekwondo".',
          source: 'error',
        });
      }
    },
    [isAr, lang, mode, onExecuteCommand, serverStatus.aiConfigured],
  );

  const handleToggleMic = useCallback(() => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setFeedback({
        ok: false,
        heard: '',
        message: isAr
          ? 'هذا المتصفح لا يدعم الميكروفون مباشرة — يمكنك كتابة الأمر بالأسفل أو استخدام Chrome.'
          : 'Speech recognition is unavailable here — type a command below or use Chrome.',
        source: 'error',
      });
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = isAr ? 'ar-EG' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setTextInput(transcript);
          void runCommandText(transcript);
        }
      };
      rec.onerror = () => {
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }, [isAr, listening, runCommandText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    void runCommandText(textInput);
    setTextInput('');
  };

  const chips = isAr ? QUICK_CHIPS_AR : QUICK_CHIPS_EN;

  return (
    <div className="space-y-2.5">
      {/* Mode toggle: Hybrid AI (when server key configured) vs Instant Built-in Rules */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/25 border border-white/10">
        <button
          type="button"
          onClick={() => setMode('auto')}
          className={`min-h-[34px] px-2 rounded-md text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors ${
            mode === 'auto'
              ? 'bg-amber-400 text-slate-950'
              : 'hover:bg-white/10 opacity-80'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isAr ? 'تلقائي ذكي' : 'Smart Auto'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('local')}
          className={`min-h-[34px] px-2 rounded-md text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors ${
            mode === 'local'
              ? 'bg-amber-400 text-slate-950'
              : 'hover:bg-white/10 opacity-80'
          }`}
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isAr ? 'أوامر فورية' : 'Instant Rules'}</span>
        </button>
      </div>

      {/* Subtle status line (no API key input UI!) */}
      <p className="text-[10px] leading-snug opacity-75">
        {serverStatus.aiConfigured && mode === 'auto'
          ? isAr
            ? 'الفهم الذكي متصل بالخادم، مع تحويل فوري للأوامر الجاهزة.'
            : 'Smart AI parser connected on server with instant rule fallback.'
          : isAr
            ? 'يعمل بالأوامر العربية الجاهزة فوراً (وجاهز تلقائياً عند إضافة مفتاح API في الخادم).'
            : 'Running instant built-in commands (auto-upgrades when a server API key is added).'}
      </p>

      {/* Big Tactile Microphone Button */}
      <button
        type="button"
        onClick={handleToggleMic}
        disabled={busy}
        className={`w-full min-h-[48px] rounded-xl border font-extrabold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
          listening
            ? 'bg-rose-500 text-white border-rose-300 shadow-[0_0_18px_rgba(244,63,94,0.55)]'
            : 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border-amber-300/60'
        }`}
      >
        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        <span>
          {busy
            ? isAr
              ? 'جارٍ تنفيذ الأمر...'
              : 'Running command...'
            : listening
              ? isAr
                ? 'جارٍ الاستماع... اضغط للإيقاف'
                : 'Listening... tap to stop'
              : speechSupported
                ? isAr
                  ? 'تحدث الآن (مثال: اعمل ٦ ضغط)'
                  : 'Speak command (e.g. 6 pushups)'
                : isAr
                  ? 'استخدم المايك (Chrome) أو اكتب أدناه'
                  : 'Use Chrome mic or type below'}
        </span>
      </button>

      {/* Type-to-command input (works everywhere) */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={isAr ? 'اكتب الأمر: اعمل 6 ضغط...' : 'Type: do 6 pushups...'}
          aria-label={isAr ? 'كتابة أمر صوتي' : 'Type voice command'}
          className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-black/30 border border-white/15 text-xs placeholder:opacity-55 focus:outline-none focus:border-amber-300"
        />
        <button
          type="submit"
          disabled={busy || !textInput.trim()}
          aria-label={isAr ? 'تنفيذ الأمر' : 'Run command'}
          className="w-9 h-9 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 flex items-center justify-center shrink-0 transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

      {/* Quick one-tap example chips */}
      <div className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => void runCommandText(chip)}
            className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/18 border border-white/12 text-[10.5px] font-semibold transition-colors"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Live execution feedback */}
      {feedback && (
        <div
          className={`rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${
            feedback.ok
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
          }`}
        >
          {feedback.heard && (
            <div className="text-[10px] opacity-75 mb-0.5">
              “{feedback.heard}” {feedback.source === 'ai' ? '· AI' : ''}
            </div>
          )}
          <div className="font-bold">{feedback.message}</div>
        </div>
      )}
    </div>
  );
};
