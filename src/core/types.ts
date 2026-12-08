import type { BreakLog, BreakSettings } from './breaks';
import type { MemoryItem } from './memory';
import type { PaletteId } from './palette';
import type { QueuedPhoto } from './queue';
import type { PlanLine, Routine, SpendLog } from './routine';
import type { WorkSchedule } from './schedule';
import type { UsageBucket } from './usage';

export type Lang = 'en' | 'mr' | 'hi';
export type ISODate = string;

export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active';
export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export type Profile = {
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goalWeightKg: number;
  /** The foot of the mountain: set once at the first weigh-in and never moved by later ones. */
  startWeightKg?: number;
  rateKgPerWeek: number;
  lang: Lang;
  onboarded: boolean;
  /** The day setup was finished, when no meal-time prompt goes out. Missing on older profiles: they are not on day one. */
  onboardedOn?: ISODate;
  /** The day the current chapter began ("Start a new chapter"): the climb and the streak count from it. */
  chapterStart?: ISODate;
  /** The start weight before the first new chapter: the kilo medals keep counting from it. */
  firstStartWeightKg?: number;
  /** No meal is filled in from the plan on or before this date: the day the store moved to version 7, so an update never fills in a day already lived. */
  autoFillFrom?: ISODate;
};

export type Settings = {
  ollamaUrl: string;
  ollamaFallbackUrl: string;
  textModel: string;
  visionModel: string;
  nudgeMinutes: number;
  nudgesEnabled: boolean;
  /** Minimum minutes between any two reminders the app sends on its own. */
  notifyGapMinutes: number;
  quietStartHour: number;
  quietEndHour: number;
  waterGoalMl: number;
  /** One tap on the water tile adds a bottle of this many ml. */
  bottleMl: number;
  /** Minutes of walking a day the walk tile fills toward. */
  walkGoalMin: number;
  /** Extra tabs beside Today, ➕ and Me, in order; at most two. */
  tabs: TabId[];
  /** The cards on Today under the calories left, in order, each on or off. */
  todayCards: { id: TodayCardId; on: boolean }[];
  /** Parts of the app that stay off unless switched on in Settings. */
  features: { breaks: boolean; mantra: boolean; autoPlates: boolean };
  /** Which reminders go out, one switch each. The meal-time prompt, Abhyas and the day so far are on by default. */
  reminders: {
    mealPrompt: boolean;
    /** Each Abhyas item at its own times, until it is done. */
    abhyas: boolean;
    /** "Day so far": what is done today and what is not yet, at `checklistTimes`. */
    checklist: boolean;
    fillYesterday: boolean;
    planWeek: boolean;
    weeklyReport: boolean;
    /** The lines after two to four days without a log. */
    away: boolean;
    /** Water at 15:00. */
    water: boolean;
    /** The morning check-in at 07:30. */
    sleepCheckin: boolean;
    /** The evening review at 21:30. */
    dayReview: boolean;
  };
  /**
   * When "Day so far" comes, "HH:MM", at most three. Beside the switches, not among them: the switches are read
   * and merged one boolean each. A store from before it existed has none; read it through `checklistTimes`.
   */
  checklistTimes: string[];
  /** Mondays of the weeks the person looked over and saved on the plan screen, newest first. */
  reviewedWeeks?: ISODate[];
  /** When the last Google Drive backup was written, ISO time. */
  driveBackupAt?: string;
  /** What the food list may show. 'veg' hides meat, fish and eggs. */
  diet: Diet;
  /** Follow the phone, or force light or dark. */
  appearance: 'system' | 'light' | 'dark';
  /** The colours, one of the three palettes (core/palette.ts); the same on every device, as the person chose it. */
  palette: PaletteId;
  /** Multiplier on every type size; 1 is the design size. */
  textScale: number;
  /** Web only: reminders through the relay while the app is closed. */
  pushRelay: boolean;
  /** The day the user put away the reminders line on Today, on this device; it comes back the next day. */
  remindersBannerHiddenOn?: ISODate;
  /** Weekday to weigh in, 0 = Sunday. */
  weighDay: number;
  /** Weekdays (Date.getDay(), 0 = Sunday) the person takes off: nothing is tracked or judged. */
  offDays: number[];
  /** The activities the person picked to track; empty until chosen. */
  myActivities: string[];
  /** Hide high-impact activities (knee, back, heart). */
  lowImpactOnly: boolean;
};

export type Diet = 'veg' | 'egg' | 'nonveg';

/** A tab the person may add beside Today, ➕ and Me. */
export type TabId = 'progress' | 'coach' | 'body' | 'sleep' | 'plan' | 'abhyas';
/** A card the person may show on Today, under the calories left. */
export type TodayCardId = 'coach' | 'waterWalk' | 'menu' | 'weight' | 'sleep' | 'steps' | 'climb' | 'mantra' | 'abhyas';

export type MealItem = {
  foodId?: string;
  name_en: string;
  name_mr: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  estimated: boolean;
};

/** Where a meal came from: typed, searched, a photo or a barcode ('manual'); eaten as planned or confirmed ('plan'); filled in by the app from the plan and not confirmed yet ('auto'). */
export type MealSource = 'manual' | 'plan' | 'auto';

export type Meal = {
  id: string;
  at: string;
  date: ISODate;
  type: MealType;
  items: MealItem[];
  kcal: number;
  protein: number;
  photoUri?: string;
  note?: string;
  /** The pattern slot this meal was logged against. Older meals have none and are matched by type and time. */
  slotId?: string;
  /** Missing means 'manual', for meals logged before there was a plan to log from. */
  source?: MealSource;
};

export type WaterLog = { id: string; at: string; date: ISODate; ml: number };
export type WeightLog = { date: ISODate; kg: number; waistCm?: number };
export type MoodLog = { id: string; at: string; date: ISODate; score: number; note?: string };

export type SleepLog = {
  date: ISODate;
  bed: string;
  wake: string;
  quality: number;
  wakeups: number;
  energy: number;
  minutes: number;
  score: number;
};

/** One bout of an activity the person chose: what, how long, how hard, and the calories it cost at their weight then. */
export type ActivityLog = {
  id: string;
  date: ISODate;
  at: string;
  activityId: string;
  minutes: number;
  /** 0 easy, 1 normal, 2 hard. */
  intensity: 0 | 1 | 2;
  kcal: number;
};

export type WorkoutLog = {
  id: string;
  date: ISODate;
  exerciseIds: string[];
  minutes: number;
  status: 'done' | 'skipped';
  felt?: number;
  pain?: boolean;
};

export type NudgeLog = { id: string; at: string; date: ISODate; type: string; action: 'done' | 'snooze' | 'skip' };
/** A slot not eaten on purpose on one date. One per date and slot. */
export type SlotSkip = { id: string; date: ISODate; slotId: string };
/** A meal the person logs often, saved under their own name ("my usual thali"). */
export type SavedMeal = { id: string; name: string; lines: PlanLine[] };

/** One job on the user's own list (Abhyas): repeating on chosen weekdays, or for one date. */
export type AbhyasItem = {
  id: string;
  name: string;
  /** An Ionicons name from the picker's short list. */
  icon: string;
  kind: 'repeat' | 'once';
  /** Weekdays it repeats on, 0 = Sunday. Empty for a one-off. */
  days: number[];
  /** The one day a one-off belongs to. */
  date?: ISODate;
  /** Minutes a day the timer fills toward; absent for a tick-only item. */
  targetMin?: number;
  /** Reminder times, "HH:MM", at most three. */
  times: string[];
  order: number;
  createdAt: string;
  /** Set when the user removes it; history stays readable. */
  archivedAt?: string;
};

/** Minutes the timer counted for an item, on the date it started. */
export type AbhyasSession = { id: string; itemId: string; date: ISODate; startedAt: string; endedAt: string; minutes: number };
/** An item ticked done on a date. */
export type AbhyasTick = { id: string; itemId: string; date: ISODate; at: string };
/** The one timer running: which item, and when it started. */
export type AbhyasRunning = { itemId: string; startedAt: string };
export type ChatOption = { foodId: string; name_en: string; name_mr: string; grams: number; kcal: number; protein: number };

export type ChatMsg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  /** Real options from the food database, so a suggestion can be logged in one tap. */
  options?: ChatOption[];
};

export type FoodPortion = { unit: string; label_en: string; label_mr: string; label_hi: string; grams: number };

export type FoodItem = {
  id: string;
  name_en: string;
  name_mr: string;
  name_hi: string;
  category: string;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  portions: FoodPortion[];
  default_portion: string;
  tags: string[];
  /** Other names people type, often Marathi in English letters: "flower batata", "patal bhaji". */
  aliases?: string[];
  source: string;
};

export type Exercise = {
  id: string;
  name_en: string;
  name_mr: string;
  name_hi: string;
  category: 'walk' | 'mobility' | 'strength' | 'cardio_low' | 'stretch' | 'breathing' | 'balance';
  impact: 'low' | 'medium';
  level: 1 | 2 | 3;
  equipment: string;
  mode: 'time' | 'reps';
  default_seconds?: number;
  default_reps?: number;
  default_sets: number;
  rest_seconds: number;
  instructions_en: string[];
  instructions_mr: string[];
  instructions_hi: string[];
  safety_en: string;
  muscles: string[];
};

export type DailyTip = { date: ISODate; text: string; lang: Lang };

export type AppState = {
  /** 1 = the original single-timer break settings. 2 = four break kinds. */
  version: number;
  profile: Profile;
  settings: Settings;
  meals: Meal[];
  water: WaterLog[];
  weights: WeightLog[];
  sleep: SleepLog[];
  moods: MoodLog[];
  workouts: WorkoutLog[];
  nudges: NudgeLog[];
  chat: ChatMsg[];
  customFoods: FoodItem[];
  memory: MemoryItem[];
  usage: UsageBucket[];
  /** The dates the app was opened on, on this device only, the newest 14: yesterday is filled in from the plan only if the app was open then. */
  openedDates: ISODate[];
  breaks: BreakLog[];
  breakSettings: BreakSettings;
  tips: DailyTip[];
  photoQueue: QueuedPhoto[];
  steps: StepLog[];
  /** Decision-card actions ticked off, kept only for the day they belong to. */
  actionsDone: { date: ISODate; key: string }[];
  /** Slots skipped on purpose, by date. A meal later logged in the slot takes its skip away. */
  slotSkips: SlotSkip[];
  /** Meals saved to log again in one tap. */
  savedMeals: SavedMeal[];
  /** The user's own list (Abhyas): the items, removed ones included, the minutes the timer counted, and the ticks. */
  abhyasItems: AbhyasItem[];
  abhyasSessions: AbhyasSession[];
  abhyasTicks: AbhyasTick[];
  /** The timer running now, started on any device; null when none is. */
  abhyasRunning: AbhyasRunning | null;
  /** The fixed daily food routine: weekly bhaji, meal slots, avoid list, budget. */
  routine: Routine;
  /** Rupees spent on food. */
  spend: SpendLog[];
  /** The office day: start, breaks, lunch, tea, end. */
  schedule: WorkSchedule;
  /** Retired in version 7: the one-week template became this week's `menus`. Always null after a load; kept so a merge with an older file clears it. */
  weekPlan?: import('./weekPlan').WeekPlan | null;
  /** Wins already celebrated (medal: and challenge:day: ids, and the badge:, level: and challenge: ids of the game before medals; the streak, kilo, halfway and summit badges count as the medals they became). Null until first seeded. */
  celebrated?: string[] | null;
  /** Activities done, by the person's own choice. */
  activities: ActivityLog[];
  /** Grocery lines ticked off, each week's on its own (core/grocery.ts `GroceryTicks`); an older version kept one week, `{ week, ids }`, which is still read. */
  groceryTicks?: Record<string, string[]> | { week: string; ids: string[] } | null;
  /** The foods ticked as at home on the shopping list, kept until unticked (core/pantry.ts). Replaces the weekly ticks above, which nothing writes now. */
  pantry: import('./pantry').PantryItem[];
  /** The menu of each date that was written: edited, or carried over from the old week plan. Other dates show as they start (see core/menu.ts). */
  menus: import('./menu').DayMenu[];
  /** The days Today's puzzle was solved: one record a day, the seconds it took and the level it was (core/puzzleDay.ts). */
  puzzles: PuzzleLog[];
};

/**
 * A day's puzzle solved: the date, the seconds from the first move to the last square, and the level it was built at. The level is a
 * whole number from 1, not only a `ZipLevel`: a record from a newer build may have a level this one lacks, and is kept (core/puzzleDay.ts).
 */
export type PuzzleLog = { date: ISODate; seconds: number; level: number };

export type StepLog = { date: ISODate; count: number };
