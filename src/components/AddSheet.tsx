import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { createContext, useContext, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import {
  addRows,
  addsIntoMeal,
  alreadySaved,
  menuSave,
  offersPlanned,
  offersYesterday,
  opensHome,
  plannedSummary,
  planTaps,
  quickActions,
  repeatItems,
  sheetMode,
  slotAllowance,
  slotBefore,
  slotLine,
  slotLineText,
  startLines,
  startSlot,
  switchDraft,
  undoSteps,
  yesterdayIn,
  type AddRow,
  type QuickAction,
  type QuickKey,
} from '../core/addSheet';
import { addLine, basketFromItems, basketFromLines, basketMeal, basketTotals, itemsMeal, lineOf, linesFromBasket, putLine, setCount, setGrams, slotPreview, stepCount, type BasketLine } from '../core/basket';
import { addDays } from '../core/date';
import { findFoods, itemName, recentFoodIds } from '../core/foods';
import { newId } from '../core/id';
import { mealFromLines, skippedOn } from '../core/menu';
import { slotStates } from '../core/pattern';
import { slotLabel, type PlanLine } from '../core/routine';
import type { FoodItem, ISODate, Meal, SavedMeal } from '../core/types';
import { runUndo } from '../core/undo';
import { plannedKcal, type PlanMeal } from '../core/weekPlan';
import { fill, makeT, numberText } from '../i18n';
import { useFeedback } from '../services/feedback';
import { useMinute } from '../services/useClock';
import { useApp } from '../store/AppProvider';
import { Btn, Empty, Field, Micro, Pill } from '../ui/components';
import { IconButton } from '../ui/IconButton';
import { SheetFrame } from '../ui/Sheet';
import { C, F, lh, S } from '../ui/theme';
import { addedText, type Added } from '../ui/tileWords';
import { FoodRow, OneTapRow, PlannedCard, SaveAsOffer, ToolsRow } from './AddSheetRows';
import { CustomFoodForm } from './CustomFoodForm';
import { FoodDetailSheet } from './FoodDetailSheet';
import { UndoLine, useUndoable } from './tiles/UndoLine';
import { WeightSheet } from './WeightSheet';

/**
 * What the add sheet is opened for: a date and a slot, the foods to start
 * with ("Change" puts a meal's planned foods in), and whether saving logs a
 * meal or changes that date's menu.
 */
export type AddRequest = { date: ISODate; slotId?: string; lines?: PlanLine[]; mode?: 'log' | 'plan' };

type AddSheetApi = { open: (r: AddRequest) => void };
const AddCtx = createContext<AddSheetApi | null>(null);

/** Opens the add sheet from anywhere under the tabs: the ➕, the sidebar, Today's menu, the old /log address. */
export function useAddSheet(): AddSheetApi {
  const c = useContext(AddCtx);
  if (!c) throw new Error('useAddSheet must be used inside AddSheetProvider');
  return c;
}

/** Holds the one add sheet. Each opening starts it fresh. */
export function AddSheetProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<(AddRequest & { n: number }) | null>(null);
  const api = useMemo<AddSheetApi>(() => ({ open: (r) => setRequest((p) => ({ ...r, n: (p?.n ?? 0) + 1 })) }), []);
  return (
    <AddCtx.Provider value={api}>
      {children}
      {request ? <AddSheet key={request.n} request={request} onClose={() => setRequest(null)} /> : null}
    </AddCtx.Provider>
  );
}

/**
 * The ➕ sheet logs anything. Opened from the ➕ it starts on its first view,
 * "What to log?": the search box, four big tiles (Food, Water, Weight, Sleep;
 * core/addSheet.ts `quickActions`) and the day's planned meals still open, each
 * logged as planned in one tap (`planTaps`), the row then saying it is done
 * with an Undo line in the sheet, which stays open for the next. Typing in the
 * search, or Food, goes on to the food search, with a way back while it is not
 * the only view. Water adds a bottle to the date in one tap with Undo on the
 * toast, and the sheet closes (unless foods are being chosen: then it stays
 * open with the meal as it was, and the Undo is a line in the sheet, which
 * would cover the toast); Weight opens the weight entry, and closes the sheet
 * with it unless foods are being chosen; Sleep closes the sheet for the
 * morning check-in of the date. Opened for a slot or with foods (a meal's
 * "Change"), or to change a menu, it starts on the food search.
 * The food search is anything eaten that is not ticked off the menu, for the
 * date and slot being looked at. Search sits at the top so its matches stay above
 * the keyboard; under it any food with a − / + and a grams box, and a bar
 * with "N items · X kcal" and Save. Every meal goes through the store's
 * addMeal (or addMealFromPlan) with calories from the database. The fast ways
 * in log in one tap with Undo: the slot as planned, the same slot yesterday, a
 * saved meal; while foods are being chosen the last two add into the meal
 * instead. After a meal of two or more foods that is not one of the saved
 * meals already, the sheet offers to save it under a name. Opened in plan
 * mode, or on a date after today (nothing is logged into the future), Save
 * changes that date's menu instead, and a saved meal goes into it.
 */
function AddSheet({ request, onClose }: { request: AddRequest; onClose: () => void }) {
  const app = useApp();
  const fb = useFeedback();
  const router = useRouter();
  const minute = useMinute();
  const { state, today, targets } = app;
  const lang = state.profile.lang;
  const t = makeT(lang);
  const date = request.date;
  const mode = sheetMode(date, today, request.mode);
  const isToday = date === today;
  const foods = app.planFoods;

  const [query, setQuery] = useState('');
  // Typing stays quick: the search runs on the deferred text.
  const deferred = useDeferredValue(query);
  const results = useMemo(() => findFoods(app.foods, deferred), [app.foods, deferred]);
  const [detail, setDetail] = useState<FoodItem | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  // After a logged meal of two or more foods: its lines, offered as a saved meal, and the words saying it was logged.
  const [offer, setOffer] = useState<{ lines: PlanLine[]; logged: string } | null>(null);
  const quick = quickActions(mode, isToday);
  // The first view ("What to log?") or the food search; the way back shows while the sheet has a first view.
  const hasHome = quick.length > 0;
  const [panel, setPanel] = useState<'home' | 'food'>(() => (hasHome && opensHome(request, mode) ? 'home' : 'food'));
  const [weightOpen, setWeightOpen] = useState(false);
  // Water logged with foods in the basket: the sheet stays open and covers the app's toast, so its Undo line is here, inside the sheet.
  const addedHere = useUndoable<{ added: Added; undo: () => void }>((a) => addedText(a.added, t), t('undo'));
  // A planned meal logged from the first view: the sheet stays open for the next, so its Undo is a line in the sheet too.
  const loggedHere = useUndoable<{ words: string; undo: () => void }>((a) => a.words, t('undo'));
  // The slots logged from the first view while the sheet is open, kept in the list as done.
  const [doneHere, setDoneHere] = useState<ReadonlySet<string>>(() => new Set());

  // The slot: the one asked for; else, today, the one whose turn it is; else the day's first still open.
  const { menuOn } = app;
  const menu = useMemo(() => menuOn(date), [menuOn, date]);
  const dayMeals = state.meals.filter((m) => m.date === date);
  const states = slotStates({ routine: state.routine, target: targets.kcal, meals: dayMeals, nowMinutes: isToday ? minute : 1440, skippedSlots: skippedOn(state.slotSkips, date) });
  const [slotId, setSlotId] = useState(() => startSlot({ asked: request.slotId, ids: menu.meals.map((m) => m.id), isToday, states, minute }));
  const slot: PlanMeal | undefined = menu.meals.find((m) => m.id === slotId) ?? menu.meals[0];
  // The foods handed over; else, changing a menu, the slot's planned foods, so Save never drops them.
  const [basket, setBasket] = useState<BasketLine[]>(() => basketFromLines(startLines({ lines: request.lines, mode, planned: slot?.lines ?? [] }), foods));
  // Changing a menu: the meals of the other slots worked on, as they were left, so moving between slots drops nothing.
  const [drafts, setDrafts] = useState<Record<string, BasketLine[]>>({});
  const slotName = (m: Pick<PlanMeal, 'id' | 'type'>) => {
    const s = state.routine.slots.find((x) => x.id === m.id);
    return (s && slotLabel(s, lang)) || t(m.type);
  };

  const totals = basketTotals(basket, foods);
  // What saving does to the slot and the day. The slot holds what the menu plans for it, or its share with nothing planned.
  // A slot holding only the meal filled in from the plan gets that meal replaced (the store drops it when a real meal lands
  // there), so its calories are not counted against the basket.
  const st = slot ? states.find((s) => s.slot.id === slot.id) : undefined;
  const autoKcal = st ? st.meals.filter((m) => m.source === 'auto').reduce((a, m) => a + m.kcal, 0) : 0;
  const dayLeft = isToday ? app.budget.remaining : targets.kcal - dayMeals.reduce((a, m) => a + m.kcal, 0);
  const line =
    mode === 'log' && st && slot
      ? slotLine({ preview: slotPreview({ allowance: slotAllowance({ lines: slot.lines, foods, share: st.allowance }), eaten: st.eaten, autoKcal, basketKcal: totals.kcal, dayLeft }), autoKcal, slot: slotName(slot), isToday })
      : null;
  const lineText = line ? slotLineText(line.parts, t) : '';
  const lineColor = line?.tone === 'over' ? C.red : line?.tone === 'warn' ? C.amber : C.textDim;

  const recents = useMemo(() => recentFoodIds(state.meals, addDays(today, -30), 8), [state.meals, today]);
  // The fast ways in. Eat as planned only on today or an earlier date (the store logs nothing into the future), while the slot
  // holds nothing but the meal filled in from the plan; the same slot yesterday; and saved meals, which go into the meal in plan mode.
  const slotMeals = st?.meals ?? (slot ? dayMeals.filter((m) => m.slotId === slot.id) : []);
  const planned = !!slot && offersPlanned({ mode, date, today, lines: slot.lines, foods, slotMeals });
  const yesterdayItems = slot ? repeatItems(yesterdayIn(state.meals, date, slot), foods) : [];
  const saved = state.savedMeals;
  const rows = addRows({ mode, query: deferred, results: results.map((f) => f.id), basket, planned, yesterday: offersYesterday({ mode, basket, items: yesterdayItems, foods }), saved: saved.map((s) => s.id), recents });
  const linesKcal = (lines: PlanLine[]) => plannedKcal(lines, foods);
  // The same as yesterday and a saved meal add into the meal while foods are being chosen (and always while changing a menu).
  const into = addsIntoMeal(mode, basket);
  const editing = detail ? (basket.find((b) => b.foodId === detail.id) ?? null) : null;
  const taps = panel === 'home' ? planTaps({ mode, date, today, meals: menu.meals, foods, states, done: doneHere }) : [];

  function pickSlot(id: string) {
    if (id === slot?.id) return;
    setSlotId(id);
    // Changing a menu edits the chosen slot's own foods; the slot left keeps its changes until Save writes them all.
    if (mode === 'plan') {
      const next = switchDraft({ drafts, from: slot?.id, basket, to: id, planned: menu.meals.find((m) => m.id === id)?.lines ?? [], foods });
      setDrafts(next.drafts);
      setBasket(next.basket);
    }
  }

  function addFood(food: FoodItem) {
    fb.haptic('light');
    setBasket((b) => addLine(b, lineOf(food)));
  }

  function step(foodId: string, by: 1 | -1) {
    setBasket((b) => {
      const l = b.find((x) => x.foodId === foodId);
      return l ? setCount(b, foodId, stepCount(l.count, l.unit, by)) : b;
    });
  }

  /**
   * After a one-tap log in a slot: the toast with Undo, and the sheet closes. The slot as it was is taken at the tap, so
   * the Undo (undoSteps, through the store) takes the meal away, puts back the meal filled in from the plan that it
   * replaced, and leaves the slot skipped or not exactly as it was.
   */
  function logWithUndo(slotId: string, kcal: number, log: () => string | null) {
    const before = slotBefore(state, date, slotId);
    const id = log();
    // Refused by the store (nothing logged): nothing is said, and the sheet stays as it was.
    if (id === null) return;
    fb.haptic('success');
    fb.notify(fill(t('toast_meal_saved'), { kcal: numberText(kcal) }), {
      label: t('undo'),
      onPress: () => runUndo(app, undoSteps({ id, date, slotId, ...before })),
    });
    onClose();
  }

  /** A planned meal logged from the first view: the row says it is done, and the Undo, a line in the sheet, takes it back as the toast's would. */
  function logFromPlan(m: PlanMeal) {
    const before = slotBefore(state, date, m.id);
    const id = app.addMealFromPlan(date, m.id);
    if (id === null) return;
    fb.haptic('success');
    setDoneHere((d) => new Set(d).add(m.id));
    addedHere.clear();
    loggedHere.show({
      words: fill(t('toast_meal_saved'), { kcal: numberText(linesKcal(m.lines)) }),
      undo: () => {
        runUndo(app, undoSteps({ id, date, slotId: m.id, ...before }));
        setDoneHere((d) => {
          const next = new Set(d);
          next.delete(m.id);
          return next;
        });
      },
    });
  }

  function atePlanned() {
    if (!slot || !planned) return;
    logWithUndo(slot.id, linesKcal(slot.lines), () => app.addMealFromPlan(date, slot.id));
  }

  // A meal built here, logged in one tap: the same as yesterday or a saved meal.
  function logMeal(meal: Meal, slotId: string) {
    logWithUndo(slotId, meal.kcal, () => {
      app.addMeal(meal);
      return meal.id;
    });
  }

  function repeatYesterday() {
    if (!slot) return;
    if (into) {
      fb.haptic('light');
      setBasket((b) => basketFromItems(b, yesterdayItems, foods));
      return;
    }
    // A copy typed by hand, each food's calories from the database at yesterday's grams.
    const meal = itemsMeal({ id: newId(), date, slot, items: yesterdayItems, now: new Date() });
    if (meal) logMeal(meal, slot.id);
  }

  function logSaved(s: SavedMeal) {
    if (!slot) return;
    if (into) {
      fb.haptic('light');
      setBasket((b) => basketFromLines(s.lines, foods).reduce((acc, l) => addLine(acc, l), b));
      return;
    }
    // Logged from its lines the way eating as planned is, with calories from the database.
    const meal = mealFromLines({ id: newId(), date, slot, lines: s.lines, foods, source: 'manual', now: new Date() });
    if (meal) logMeal(meal, slot.id);
  }

  function changePlanned() {
    if (!slot) return;
    fb.haptic('light');
    // The planned foods go into the meal to adjust, each in place of the same food's line; foods already added stay.
    setBasket((b) => basketFromLines(slot.lines, foods).reduce((acc, l) => putLine(acc, l), b));
  }

  function save() {
    if (!slot) return;
    if (mode === 'plan') {
      // Every slot changed here is written at once; with nothing changed nothing is written, and nothing says it was saved.
      const meals = menuSave(menu.meals, { ...drafts, [slot.id]: basket }, foods);
      if (meals) {
        app.editMenuDay(menu, meals);
        fb.haptic('success');
        fb.notify(t('add_menu_saved'));
      }
      onClose();
      return;
    }
    // Calories from the database at the grams in the basket. A basket that weighs nothing saves nothing.
    const meal = basketMeal({ id: newId(), date, slot, basket, foods, now: new Date() });
    if (!meal) return;
    app.addMeal(meal);
    fb.haptic('success');
    const words = fill(t('toast_meal_saved'), { kcal: numberText(meal.kcal) });
    // A meal of two or more foods may be one the person eats often: offer to keep it for one-tap logging, unless it is one
    // of their saved meals already. The sheet itself says it was logged, as the toast would sit behind it; the web hears it
    // now, from the app's region, and the phone from the offer once it is on screen.
    const lines = linesFromBasket(basket, foods);
    if (lines.length >= 2 && !alreadySaved(lines, state.savedMeals)) {
      if (Platform.OS === 'web') fb.announce(words);
      setOffer({ lines, logged: words });
      return;
    }
    fb.notify(words);
    onClose();
  }

  /**
   * A tile of the first view: the food search shows, water is logged to the date with Undo on the toast, the weight entry
   * opens, or the sheet closes for the sleep check-in. Water closes the sheet, unless foods are being chosen: then the sheet
   * stays open with the meal as it was, and the Undo is a line in the sheet (the toast would be behind it).
   */
  function onQuick(key: QuickKey) {
    if (key === 'food') {
      setPanel('food');
      return;
    }
    if (key === 'weight') {
      setWeightOpen(true);
      return;
    }
    if (key === 'sleep') {
      onClose();
      router.push(isToday ? '/sleep' : { pathname: '/sleep', params: { date } });
      return;
    }
    fb.haptic('light');
    const ml = state.settings.bottleMl;
    const id = app.addWater(ml, date);
    const added: Added = { kind: 'water', id, amount: ml, date };
    const undo = () => app.removeWater(id);
    loggedHere.clear();
    if (basket.length === 0) {
      // The sheet closes, so the toast is seen.
      fb.notify(addedText(added, t), { label: t('undo'), onPress: undo });
      onClose();
    } else {
      // The sheet stays open over the toast: the Undo is a line in the sheet, which the screen reader also hears.
      addedHere.show({ added, undo });
    }
  }

  /** A tile's line under its name, and what a screen reader hears: the name and the line, or for water what the tap adds. */
  function quickSub(q: QuickAction): string {
    return q.key === 'water' ? fill(t(q.subKey), { ml: state.settings.bottleMl }) : t(q.subKey);
  }
  function quickLabel(q: QuickAction): string {
    return q.key === 'water' ? fill(t('quick_water_a11y'), { ml: state.settings.bottleMl }) : `${t(q.labelKey)}, ${quickSub(q)}`;
  }

  function renderRow({ item }: { item: AddRow }) {
    switch (item.kind) {
      case 'head':
        return (
          <View style={{ paddingTop: 14, paddingBottom: 2 }}>
            <Micro>{t(item.titleKey)}</Micro>
          </View>
        );
      case 'basket':
      case 'food': {
        const food = foods.find((f) => f.id === item.foodId);
        if (!food) return null;
        return (
          <FoodRow
            food={food}
            line={basket.find((b) => b.foodId === food.id)}
            lang={lang}
            onAdd={() => addFood(food)}
            onStep={(by) => step(food.id, by)}
            onGrams={(g) => setBasket((b) => setGrams(b, food.id, g))}
            onOpen={() => setDetail(food)}
          />
        );
      }
      case 'tools':
        // Photo and barcode open their own screens, which log for today.
        return (
          <ToolsRow
            lang={lang}
            onPhoto={() => {
              onClose();
              router.push('/photo');
            }}
            onBarcode={() => {
              onClose();
              router.push('/scan');
            }}
            onCustom={() => setCustomOpen(true)}
          />
        );
      case 'empty':
        return (
          <View style={{ gap: 10 }}>
            <Empty text={t('no_results')} />
            <Btn small tone="soft" label={fill(t('add_as_custom'), { q: query.trim() })} onPress={() => setCustomOpen(true)} />
          </View>
        );
      case 'planned':
        return slot ? (
          <PlannedCard
            title={fill(t('add_eat_planned'), { slot: slotName(slot) })}
            summary={plannedSummary(slot.lines, foods, lang)}
            kcal={linesKcal(slot.lines)}
            lang={lang}
            onAte={atePlanned}
            onChange={changePlanned}
          />
        ) : null;
      case 'yesterday': {
        if (!slot) return null;
        const title = fill(t('add_same_yesterday'), { slot: slotName(slot) });
        return (
          <OneTapRow
            icon="refresh"
            title={title}
            sub={yesterdayItems.map((it) => itemName(it, foods, lang)).join(', ')}
            kcal={yesterdayItems.reduce((a, it) => a + it.kcal, 0)}
            label={into ? fill(t('add_food_named'), { food: title }) : title}
            onPress={repeatYesterday}
          />
        );
      }
      case 'saved': {
        const s = saved.find((x) => x.id === item.savedId);
        if (!s) return null;
        return (
          <OneTapRow
            icon="bookmark-outline"
            title={s.name}
            sub={fill(t(s.lines.length === 1 ? 'add_bar_one' : 'add_bar'), { n: s.lines.length, kcal: numberText(linesKcal(s.lines)) })}
            label={fill(into ? t('add_food_named') : t('add_log_saved'), { food: s.name, name: s.name })}
            onPress={() => logSaved(s)}
          />
        );
      }
      default:
        return null;
    }
  }

  return (
    // The shared sheet frame, kept one height so the list fills it; the food sheet opens over it.
    <SheetFrame open onClose={onClose} maxWidth={560} tall>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: hasHome && panel === 'food' && !offer ? 4 : S.padLg, paddingRight: 8, paddingTop: 8 }}>
        {hasHome && panel === 'food' && !offer ? (
          <IconButton
            name="chevron-back"
            label={t('add_back')}
            onPress={() => {
              setPanel('home');
              setQuery('');
              setCustomOpen(false);
            }}
          />
        ) : null}
        <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontSize: F.title, lineHeight: lh(F.title), fontWeight: '500' }}>
          {!offer && panel === 'home' ? t('add_what') : mode === 'plan' ? t('add_plan_title') : t('add_food')}
        </Text>
        <IconButton name="close" label={t('close')} onPress={onClose} />
      </View>
      {offer ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
          <SaveAsOffer
            lang={lang}
            logged={offer.logged}
            onSave={(name) => {
              app.addSavedMeal(name, offer.lines);
              fb.haptic('success');
              fb.notify(t('add_saved_meal'));
              onClose();
            }}
            onSkip={onClose}
          />
        </ScrollView>
      ) : (
        <>
          {addedHere.held || loggedHere.held ? (
            <View style={{ paddingHorizontal: S.padLg, paddingBottom: 6 }}>
              {addedHere.held ? (
                <UndoLine
                  text={addedHere.text}
                  undoLabel={addedHere.undoLabel}
                  onUndo={() => {
                    addedHere.held?.undo();
                    addedHere.clear();
                  }}
                />
              ) : null}
              {loggedHere.held ? (
                <UndoLine
                  text={loggedHere.text}
                  undoLabel={loggedHere.undoLabel}
                  onUndo={() => {
                    loggedHere.held?.undo();
                    loggedHere.clear();
                  }}
                />
              ) : null}
            </View>
          ) : null}
          {/* One search box in the same place on both views, so typing on the first view keeps the keyboard as the food search takes over. */}
          <View style={{ flexDirection: 'row', paddingHorizontal: S.padLg, paddingTop: 4, paddingBottom: panel === 'home' ? 12 : 8 }}>
            <Field
              value={query}
              onChangeText={(q) => {
                setQuery(q);
                if (panel === 'home' && q.trim()) setPanel('food');
              }}
              placeholder={t('search_food')}
              accessibilityLabel={t('search_food')}
            />
          </View>
          {panel === 'home' ? (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S.padLg, paddingBottom: S.padLg, gap: 18 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {quick.map((q) => (
                  <Pressable
                    key={q.key}
                    onPress={() => onQuick(q.key)}
                    accessibilityRole="button"
                    accessibilityLabel={quickLabel(q)}
                    style={({ pressed }) => ({
                      flexBasis: '45%',
                      flexGrow: 1,
                      minHeight: 96,
                      gap: 6,
                      padding: 14,
                      borderRadius: S.radius,
                      backgroundColor: C.card,
                      opacity: pressed ? 0.8 : 1,
                    })}>
                    <Ionicons name={q.icon as keyof typeof Ionicons.glyphMap} size={26} color={C.accentText} />
                    <Text style={{ color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '600' }}>{t(q.labelKey)}</Text>
                    <Text style={{ color: C.textDim, fontSize: F.small, lineHeight: lh(F.small) }}>{quickSub(q)}</Text>
                  </Pressable>
                ))}
              </View>
              {taps.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Micro>{t(isToday ? 'add_from_plan' : 'add_from_plan_day')}</Micro>
                  <View style={{ backgroundColor: C.card, borderRadius: S.radius, paddingHorizontal: 14 }}>
                    {taps.map((tap, i) => {
                      const m = menu.meals.find((x) => x.id === tap.slotId);
                      if (!m) return null;
                      const name = slotName(m);
                      const kcal = numberText(tap.kcal);
                      return (
                        <View
                          key={tap.slotId}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i > 0 ? S.hairline : 0, borderTopColor: C.border }}>
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={{ color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' }}>
                              {name}
                              <Text style={{ color: C.textDim, fontWeight: '400' }}>{` · ${kcal} kcal`}</Text>
                            </Text>
                            <Text numberOfLines={2} style={{ color: C.textDim, fontSize: F.small, lineHeight: lh(F.small) }}>
                              {plannedSummary(m.lines, foods, lang)}
                            </Text>
                          </View>
                          {tap.done ? (
                            <View accessible accessibilityLabel={`${name}, ${t('add_logged_done')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: S.touch }}>
                              <Ionicons name="checkmark" size={18} color={C.accentText} />
                              <Text style={{ color: C.accentText, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '600' }}>{t('add_logged_done')}</Text>
                            </View>
                          ) : (
                            <Btn small label={t('add_log_one')} accessibilityLabel={fill(t('add_log_slot_a11y'), { slot: name, kcal })} onPress={() => logFromPlan(m)} />
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </ScrollView>
          ) : (
            <>
              <View style={{ gap: 4, paddingBottom: 8 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingHorizontal: S.padLg }}>
                  {menu.meals.map((m) => (
                    <Pill key={m.id} label={`${slotName(m)} ${m.time}`} active={slot?.id === m.id} onPress={() => pickSlot(m.id)} />
                  ))}
                </ScrollView>
                {lineText ? <Text style={{ color: lineColor, fontSize: F.small, lineHeight: lh(F.small), paddingHorizontal: S.padLg }}>{lineText}</Text> : null}
              </View>
              <FlatList
                data={rows}
                keyExtractor={(r) => r.key}
                renderItem={renderRow}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: S.padLg, paddingBottom: S.padLg }}
                ListFooterComponent={
                  customOpen ? (
                    <CustomFoodForm
                      initialName={query}
                      onSaved={(f) => {
                        setCustomOpen(false);
                        addFood(f);
                        setQuery('');
                      }}
                      onCancel={() => setCustomOpen(false)}
                    />
                  ) : null
                }
              />
              {basket.length > 0 || mode === 'plan' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: S.padLg, paddingVertical: 12, borderTopWidth: S.hairline, borderTopColor: C.border, backgroundColor: C.bgAlt }}>
                  <Text style={{ flex: 1, color: C.text, fontSize: F.body, lineHeight: lh(F.body), fontWeight: '500' }}>
                    {fill(t(totals.items === 1 ? 'add_bar_one' : 'add_bar'), { n: totals.items, kcal: numberText(totals.kcal) })}
                  </Text>
                  <Btn label={mode === 'plan' ? t('add_save_menu') : t('save')} onPress={save} disabled={!slot} style={{ minWidth: 120 }} />
                </View>
              ) : null}
            </>
          )}
        </>
      )}
      {/* The weight entry, over the sheet; closing it closes both, as the weight was what the tap was for, unless foods are being chosen: then the sheet stays with the basket as it was. */}
      <WeightSheet
        open={weightOpen}
        onClose={() => {
          setWeightOpen(false);
          if (basket.length === 0) onClose();
        }}
      />
      <FoodDetailSheet
        food={detail}
        initial={editing ? { unit: editing.unit, gramsPerUnit: editing.gramsPerUnit, count: editing.count } : null}
        onAdd={(c) => {
          fb.haptic('light');
          // From a food already in the meal, the sheet's Done sets its line; from a new one it adds a line.
          setBasket((b) => putLine(b, { foodId: c.food.id, unit: c.unit, gramsPerUnit: c.gramsPerUnit, count: c.count }));
          setDetail(null);
          setQuery('');
        }}
        onClose={() => setDetail(null)}
      />
    </SheetFrame>
  );
}
