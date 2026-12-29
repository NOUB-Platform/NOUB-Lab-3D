import {
  AthleteId,
  CameraAngleId,
  GenderGroup,
  OutfitId,
  VoiceCommand,
  WorkoutId,
} from '../types/sports';
import { clampSpeed } from './workoutRules';

const EASTERN_TO_WESTERN: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function normalizeText(raw: string): string {
  let out = raw.trim().toLowerCase();
  out = out.replace(/[٠-٩۰-۹]/g, (ch) => EASTERN_TO_WESTERN[ch] ?? ch);
  // Remove Arabic diacritics / tatweel and unify alef / ta-marbuta / ya
  out = out
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s#]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}

const ARABIC_WORD_NUMBERS: Array<[RegExp, number]> = [
  [/\b(?:واحد|واحده|مره|عده واحده|one|single)\b/, 1],
  [/\b(?:اتنين|اثنين|تنين|اتنان|مرتين|عدتين|two|twice|pair)\b/, 2],
  [/\b(?:تلاته|ثلاثه|تلات|ثلاث|three)\b/, 3],
  [/\b(?:اربعه|اربع|four)\b/, 4],
  [/\b(?:خمسه|خمس|five)\b/, 5],
  [/\b(?:سته|ست|six)\b/, 6],
  [/\b(?:سبعه|سبع|seven)\b/, 7],
  [/\b(?:تمانيه|ثمانيه|تمن|ثمان|eight)\b/, 8],
  [/\b(?:تسعه|تسع|nine)\b/, 9],
  [/\b(?:عشره|عشر|ten)\b/, 10],
  [/\b(?:حداشر|احداشر|eleven)\b/, 11],
  [/\b(?:اتناشر|اثناشر|twelve)\b/, 12],
  [/\b(?:خمسطاشر|خمسه عشر|fifteen)\b/, 15],
  [/\b(?:عشرين|twenty)\b/, 20],
];

function extractWordNumber(text: string): number | null {
  for (const [rx, val] of ARABIC_WORD_NUMBERS) {
    if (rx.test(text)) return val;
  }
  return null;
}

export function clampReps(reps: number): number {
  if (!Number.isFinite(reps)) return 3;
  return Math.max(1, Math.min(20, Math.round(reps)));
}

export function clampSets(sets: number): number {
  if (!Number.isFinite(sets)) return 1;
  return Math.max(1, Math.min(5, Math.round(sets)));
}

function extractSets(norm: string): number | undefined {
  if (/\b(?:مجموعتين|مجموعتان|2 sets|two sets)\b/.test(norm)) return 2;
  if (/\b(?:مجموعه واحده|مجموعه|1 set|one set|single set)\b/.test(norm)) return 1;

  const digitMatch = norm.match(/(\d{1,2})\s*(?:مجموعات|مجموعه|سيت|sets?|rounds?)\b/);
  if (digitMatch) {
    return clampSets(Number(digitMatch[1]));
  }
  const reverseMatch = norm.match(/\b(?:مجموعات|مجموعه|سيت|sets?)\s*(\d{1,2})\b/);
  if (reverseMatch) {
    return clampSets(Number(reverseMatch[1]));
  }
  const wordSetMatch = norm.match(
    /\b(تلات|ثلاث|تلاته|ثلاثه|اربع|اربعه|خمس|خمسه|three|four|five)\s*(?:مجموعات|مجموعه|sets?)\b/,
  );
  if (wordSetMatch) {
    const num = extractWordNumber(wordSetMatch[1]);
    if (num) return clampSets(num);
  }
  return undefined;
}

function extractReps(norm: string, setsDetected?: number): number | undefined {
  // Strip explicit set phrase so its number isn't mistaken for reps
  let stripped = norm
    .replace(/\b(\d{1,2})\s*(?:مجموعات|مجموعه|سيت|sets?|rounds?)\b/g, ' ')
    .replace(/\b(?:مجموعات|مجموعه|سيت|sets?)\s*(\d{1,2})\b/g, ' ')
    .replace(/\b(?:مجموعه واحده|مجموعتين|مجموعتان|one set|single set|two sets)\b/g, ' ');

  // Remove athlete selection number like "#3" or "رقم 3"
  stripped = stripped.replace(/(?:#|رقم|لاعب|شخصيه|athlete|player)\s*\d{1,2}\b/g, ' ');

  const repDigit = stripped.match(
    /(\d{1,2})\s*(?:عدات|عده|تكرارات|تكرار|مرات|مره|ضغط|بوش اب|دمبل|دابل|بار|reps?|times?|pushups?|push ups?|curls?)\b/,
  );
  if (repDigit) {
    return clampReps(Number(repDigit[1]));
  }

  const standaloneDigit = stripped.match(/\b(\d{1,2})\b/);
  if (standaloneDigit) {
    const v = Number(standaloneDigit[1]);
    if (v >= 1 && v <= 20) return clampReps(v);
  }

  // Word numbers (avoid picking up "واحده" if it belonged to "مجموعة واحدة")
  if (setsDetected === undefined || /\b(?:عده|عدات|تكرار|مره|مرات|ضغط|دمبل|دابل|بار)\b/.test(stripped)) {
    const wordNum = extractWordNumber(stripped);
    if (wordNum !== null) {
      return clampReps(wordNum);
    }
  }
  return undefined;
}

function detectWorkout(norm: string): WorkoutId | undefined {
  if (/(?:ضغط|بوش اب|push ?ups?|pressup)/.test(norm)) return 'pushup';
  if (/(?:دمبل|دابل|دامبل|دامبيل|دومبل|dumbbells?)/.test(norm)) return 'dumbbell_curl';
  if (/(?:بار|البار|باربيل|حديد|barbells?)/.test(norm)) return 'barbell_curl';
  return undefined;
}

function detectOutfit(norm: string): OutfitId | undefined {
  if (/(?:تايكوندو|دوبوك|كاراتيه|taekwondo|dobok)/.test(norm)) return 'taekwondo';
  if (/(?:بروس لي|بروسلي|bruce ?lee)/.test(norm)) return 'bruce_lee';
  if (/(?:كيل بل|كيلبيل|kill ?bill)/.test(norm)) return 'kill_bill';
  if (/(?:غطاس|غوص|غطس|سباحه|wetsuit|diver|diving|neoprene)/.test(norm)) return 'wetsuit';
  if (/(?:الجلد البشري|جلد بشري|بشره|جلد طبيعي|شورت|اساس|بدون بدله|عاري|skin|base skin|human skin|shorts)/.test(norm)) {
    return 'base_skin';
  }
  if (/\bجلد\b/.test(norm)) return 'base_skin';
  return undefined;
}

function detectAngle(norm: string): CameraAngleId | undefined {
  if (/(?:وجه|وش|الوش|face|closeup)/.test(norm)) return 'face';
  if (/(?:خلفي|ورا|ظهر|ضهر|back|rear)/.test(norm)) return 'back';
  if (/(?:يمين|right)/.test(norm)) return 'right';
  if (/(?:يسار|شمال|left)/.test(norm)) return 'left';
  if (/(?:علوي|فوق|upper|top)/.test(norm)) return 'upper';
  if (/(?:مايل|تلات ارباع|3\/4|quarter)/.test(norm)) return 'three_quarter';
  if (/(?:امامي|قدام|امام|front)/.test(norm)) return 'front';
  return undefined;
}

function detectGender(norm: string): GenderGroup | undefined {
  if (/(?:رجاله|رجال|شباب|اولاد|men|male|boys|guys)/.test(norm)) return 'male';
  if (/(?:سيدات|بنات|ستات|نساء|women|female|girls|ladies)/.test(norm)) return 'female';
  return undefined;
}

function detectAthleteId(norm: string): AthleteId | undefined {
  const m = norm.match(/(?:#|رقم|لاعب|شخصيه|athlete|player)\s*(\d{1,2})\b/);
  if (!m) return undefined;
  const n = Number(m[1]);
  if (n >= 1 && n <= 10) {
    return String(n).padStart(2, '0') as AthleteId;
  }
  return undefined;
}

function detectSpeed(norm: string): number | undefined {
  if (/(?:اسرع|بسرعه|سريع|faster|fast|quick)/.test(norm)) return clampSpeed(1.5);
  if (/(?:ابطا|بالراحه|بشويش|بطيء|هادي|slower|slow)/.test(norm)) return clampSpeed(0.5);
  if (/(?:سرعه عاديه|طبيعي|normal speed|regular speed)/.test(norm)) return 1.0;
  return undefined;
}

const WORKOUT_AR: Record<WorkoutId, string> = {
  dumbbell_curl: 'دمبل',
  barbell_curl: 'بار',
  pushup: 'ضغط',
};
const WORKOUT_EN: Record<WorkoutId, string> = {
  dumbbell_curl: 'dumbbell curls',
  barbell_curl: 'barbell curls',
  pushup: 'push-ups',
};
const OUTFIT_AR: Record<OutfitId, string> = {
  kill_bill: 'بدلة كيل بل الصفراء',
  bruce_lee: 'بدلة بروس لي',
  taekwondo: 'طقم التايكوندو',
  wetsuit: 'بدلة الغطاس',
  base_skin: 'الجلد البشري والشورت الرياضي',
};
const OUTFIT_EN: Record<OutfitId, string> = {
  kill_bill: 'Kill Bill tracksuit',
  bruce_lee: 'Bruce Lee jumpsuit',
  taekwondo: 'Taekwondo dobok',
  wetsuit: 'Diver wetsuit',
  base_skin: 'Human Skin & Athletic Shorts',
};

/**
 * Deterministic Arabic (Egyptian colloquial + MSA) & English voice command parser.
 * Runs instantaneously with zero external API keys required.
 */
export function parseLocalVoiceCommand(rawText: string, lang: 'ar' | 'en' = 'ar'): VoiceCommand | null {
  const norm = normalizeText(rawText);
  if (!norm) return null;

  const cmd: VoiceCommand = {
    rawText: rawText.trim(),
    replyAr: '',
    replyEn: '',
    source: 'local',
    provider: 'none',
  };

  let matched = false;

  // Immediate control verbs (check pause before standalone stop)
  if (/(?:وقف مؤقت|بوز|pause|استني|استنى|هولد|hold)/.test(norm)) {
    cmd.action = 'pause';
    matched = true;
  } else if (/(?:وقف خالص|انهاء|انهي|ستوب|stop|finish|reset|cancel|اقف|(?:^|\s)وقف(?:\s|$))/.test(norm)) {
    cmd.action = 'stop';
    matched = true;
  } else if (/(?:كمل|شغل|ابدا تاني|استمر|resume|continue|\bplay\b)/.test(norm)) {
    cmd.action = 'resume';
    matched = true;
  } else if (/(?:عيد|اعاده|كرر|replay|repeat|again)/.test(norm)) {
    cmd.action = 'replay';
    matched = true;
  }

  if (/(?:اخفي القوايم|اخفي القائمه|اخفي الزراير|hide ui|hide menu|zen)/.test(norm)) {
    cmd.action = 'hide_ui';
    matched = true;
  } else if (/(?:اظهر القوايم|اظهر القائمه|show ui|show menu)/.test(norm)) {
    cmd.action = 'show_ui';
    matched = true;
  } else if (/(?:كلهم|الجميع|اعرض الكل|العشره|all 10|everyone|show all)/.test(norm)) {
    if (!/(?:لبس|طقم|بدله|outfit)/.test(norm)) {
      cmd.action = 'set_view_all';
      matched = true;
    }
  }

  const workout = detectWorkout(norm);
  const sets = extractSets(norm);
  const reps = extractReps(norm, sets);
  const outfit = detectOutfit(norm);
  const angle = detectAngle(norm);
  const gender = detectGender(norm);
  const athleteId = detectAthleteId(norm);
  const speed = detectSpeed(norm);

  if (workout) {
    cmd.workout = workout;
    cmd.action = 'start_workout';
    cmd.reps = reps ?? 3;
    cmd.sets = sets ?? 1;
    matched = true;
  } else if (reps !== undefined || sets !== undefined) {
    // Allow "اعمل 6 عدات" or "مجموعة واحدة" to apply to current workout (caller handles fallback)
    if (reps !== undefined) cmd.reps = reps;
    if (sets !== undefined) cmd.sets = sets;
    matched = true;
  }

  if (outfit) {
    cmd.outfit = outfit;
    if (/(?:كلهم|الجميع|الكل|للكل|العشره|all|everyone)/.test(norm)) {
      cmd.applyOutfitToAll = true;
    }
    matched = true;
  }
  if (angle) {
    cmd.angle = angle;
    matched = true;
  }
  if (gender) {
    cmd.gender = gender;
    matched = true;
  }
  if (athleteId) {
    cmd.athleteId = athleteId;
    matched = true;
  }
  if (speed !== undefined) {
    cmd.speed = speed;
    matched = true;
  }

  if (!matched) {
    return null;
  }

  // Build concise confirmation copy
  const arParts: string[] = [];
  const enParts: string[] = [];

  if (cmd.workout) {
    const r = cmd.reps ?? 3;
    const s = cmd.sets ?? 1;
    arParts.push(
      s > 1
        ? `تمرين ${WORKOUT_AR[cmd.workout]} (${s} مجموعات × ${r} عدات)`
        : `تمرين ${WORKOUT_AR[cmd.workout]} (${r} ${r === 1 ? 'عدة' : r === 2 ? 'عدتين' : r <= 10 ? 'عدات' : 'عدة'})`,
    );
    enParts.push(
      s > 1
        ? `${WORKOUT_EN[cmd.workout]} (${s} sets × ${r} reps)`
        : `${WORKOUT_EN[cmd.workout]} (${r} rep${r === 1 ? '' : 's'})`,
    );
  } else if (cmd.reps !== undefined || cmd.sets !== undefined) {
    arParts.push(`تحديث العدد إلى ${cmd.reps ?? 3} عدات${cmd.sets && cmd.sets > 1 ? ` × ${cmd.sets} مجموعات` : ''}`);
    enParts.push(`Updated target to ${cmd.reps ?? 3} reps${cmd.sets && cmd.sets > 1 ? ` × ${cmd.sets} sets` : ''}`);
  }

  if (cmd.outfit) {
    arParts.push(`تغيير الطقم إلى ${OUTFIT_AR[cmd.outfit]}`);
    enParts.push(`Outfit set to ${OUTFIT_EN[cmd.outfit]}`);
  }
  if (cmd.gender) {
    arParts.push(cmd.gender === 'male' ? 'عرض الرجال' : 'عرض السيدات');
    enParts.push(cmd.gender === 'male' ? 'Switched to Men' : 'Switched to Women');
  }
  if (cmd.athleteId) {
    arParts.push(`اختيار اللاعب #${cmd.athleteId}`);
    enParts.push(`Selected athlete #${cmd.athleteId}`);
  }
  if (cmd.speed !== undefined) {
    arParts.push(`السرعة ${cmd.speed}x`);
    enParts.push(`Speed ${cmd.speed}x`);
  }
  if (cmd.angle) {
    arParts.push(`تحريك الكاميرا`);
    enParts.push(`Moved camera`);
  }
  if (arParts.length === 0) {
    if (cmd.action === 'stop') {
      arParts.push('تم إيقاف التمرين');
      enParts.push('Workout stopped');
    } else if (cmd.action === 'pause') {
      arParts.push('إيقاف مؤقت');
      enParts.push('Paused');
    } else if (cmd.action === 'resume') {
      arParts.push('متابعة التمرين');
      enParts.push('Resumed');
    } else if (cmd.action === 'replay') {
      arParts.push('إعادة التمرين');
      enParts.push('Replaying workout');
    } else if (cmd.action === 'set_view_all') {
      arParts.push('عرض الشخصيات العشر');
      enParts.push('Showing all 10 athletes');
    } else if (cmd.action === 'hide_ui') {
      arParts.push('إخفاء القوائم');
      enParts.push('Hidden controls');
    } else if (cmd.action === 'show_ui') {
      arParts.push('إظهار القوائم');
      enParts.push('Showing controls');
    }
  }

  cmd.replyAr = arParts.join(' · ') || (lang === 'ar' ? 'تم التنفيذ' : 'Done');
  cmd.replyEn = enParts.join(' · ') || 'Done';
  return cmd;
}
