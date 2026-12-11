import { lastTime, setsOf, type LoggedSet } from '@gymapp/log';
import {
  DEFAULT_REST_TEXT,
  demos,
  holdPhases,
  intervalPhases,
  intervalRounds,
  kgFromPlan,
  repMaxAdvice,
  secondPartId,
  youtubeId,
  youtubeSearch,
  type Exercise as PlanExercise,
  type SavedTimer,
  type Step,
  type Target,
} from '@gymapp/plan';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Button } from '../components/Button';
import { Countdown, type Progress } from '../components/Countdown';
import { Demo } from '../components/Demo';
import { ExerciseVideo } from '../components/ExerciseVideo';
import { LadderReps } from '../components/LadderReps';
import { describeSet, SetRow, type Unit } from '../components/SetRow';
import { SetBlocks } from '../components/SetBlocks';
import { RoundsTimer } from '../components/RoundsTimer';
import { Stepper } from '../components/Stepper';
import { useData } from '../data/Data';
import { kg as formatKg, shortDate } from '../format';
import { unlockSignals } from '../signal';
import { colors, space } from '../theme';
import { savedTimer, saveTimer } from '../timerStore';
import { useSizes } from '../useSizes';

type Props = {
  step: Step;
  workoutId: string;
  heading: string;
  /** A workout already done, logged later: no rest timer. */
  noRest?: boolean;
  onNext: () => void;
  onPrevious?: () => void;
  onExit: () => void;
};

function describeTarget(t: Target) {
  if (t.kind === 'max') return 'al massimo';
  const values = t.min === t.max ? `${t.min}` : `${t.min}-${t.max}`;
  return t.kind === 'seconds' ? `${values} secondi` : `${values} ripetizioni`;
}

const ADVICE = {
  increase: 'Troppo leggero: aumenta il carico e riprova.',
  decrease: 'Troppo pesante: scendi di carico e riprova.',
  found: 'Trovato!',
};

const ADVICE_MARK = { increase: '↑', decrease: '↓', found: '✓' };

/** ExerciseDB GIFs are 180×180: beyond twice that they get blurry. */
const MAX_MEDIA = 360;

export function Exercise({ step, workoutId, heading, noRest, onNext, onPrevious, onExit }: Props) {
  const { exercise, prescription: p, sets, findRepMax, useRepMax } = step;
  const data = useData();
  const done = setsOf(data.state, workoutId, exercise.id);
  const previous = lastTime(data.state, workoutId, exercise.id);
  const repMax = data.state.repMaxes[exercise.id];
  // The second exercise of a superset, logged under an id of its own: with its own load and reps, or
  // (`withReps` unset) the seconds of the hold that follows each set, as with the side plank.
  const second =
    step.superset || sets.then
      ? {
          id: secondPartId(exercise.id),
          name: step.superset?.[1] ?? sets.then?.name ?? 'secondo esercizio',
          unit: (sets.then ? 'seconds' : 'reps') as Unit,
        }
      : undefined;
  const withReps = second?.unit === 'reps' ? second : undefined;
  const firstName = step.superset?.[0] ?? exercise.name.trim();
  const doneSecond = second ? setsOf(data.state, workoutId, second.id) : [];
  const previousSecond = second && lastTime(data.state, workoutId, second.id);
  const repMaxSecond = second && data.state.repMaxes[second.id];
  // A timed hold (preparation, then the seconds), rounds against the clock, or the rest after a set; saved, so a reload resumes it.
  const [timer, setTimer] = useState(() => savedTimer(workoutId, exercise.id));
  function changeTimer(next?: Pick<SavedTimer, 'kind' | 'phases'>) {
    const started = next && { workoutId, exerciseId: exercise.id, ...next, startedAt: Date.now() };
    saveTimer(started);
    setTimer(started);
  }

  const halfRepSets = sets.halfRepSets ?? 0;
  const totalSets = findRepMax || !sets.sets ? undefined : sets.sets.max + halfRepSets;
  const unit: Unit = sets.target?.kind === 'seconds' ? 'seconds' : 'reps';
  const foundIn = (id: string) => {
    const found = data.state.repMaxes[id];
    return findRepMax !== undefined && found?.workoutId === workoutId && found.reps === findRepMax;
  };
  // In a superset the search goes on until both loads are found.
  const repMaxFound = foundIn(exercise.id) && (!withReps || foundIn(withReps.id));
  const finished = findRepMax ? repMaxFound : totalSets === undefined || done.length >= totalSets;
  // Without a prescribed number of sets, sets are logged freely and you move on whenever you like.
  // Rounds against the clock are one block, logged as one set: once logged there is nothing left to do.
  const blockLogged = !!sets.intervals && done.length > 0;
  const toLog = !blockLogged && (findRepMax ? !repMaxFound : totalSets === undefined || done.length < totalSets);
  const last = done.at(-1);

  // Values proposed for the next set: what was done so far, then last time, then the plan.
  const proposedKg =
    last?.kg ?? previous?.sets.at(-1)?.kg ?? (useRepMax && repMax ? repMax.kg : (kgFromPlan(p.load) ?? 0));
  // The sets after the first one at half its reps start from half of what the first set reached.
  const firstReps = done[0]?.reps;
  const proposedReps =
    findRepMax ??
    (halfRepSets && firstReps !== undefined && sets.sets && done.length >= sets.sets.max
      ? Math.max(Math.round(firstReps / 2), 1)
      : sets.ladder
        ? 0 // Added up rung by rung.
        : (sets.setTargets?.[done.length]?.max ??
          (sets.target && sets.target.kind !== 'max' ? sets.target.max : (last?.reps ?? 10))));
  const [chosenKg, setChosenKg] = useState<number>();
  const [chosenReps, setChosenReps] = useState<number>();
  const currentKg = chosenKg ?? proposedKg;
  const currentReps = chosenReps ?? proposedReps;
  const lastSecond = doneSecond.at(-1);
  const proposedSecondKg =
    lastSecond?.kg ??
    previousSecond?.sets.at(-1)?.kg ??
    (useRepMax && repMaxSecond ? repMaxSecond.kg : (kgFromPlan(p.load) ?? 0));
  const proposedSecondReps = findRepMax ?? sets.thenReps?.max ?? lastSecond?.reps ?? proposedReps;
  const [chosenSecondKg, setChosenSecondKg] = useState<number>();
  const [chosenSecondReps, setChosenSecondReps] = useState<number>();
  const currentSecondKg = chosenSecondKg ?? proposedSecondKg;
  const currentSecondReps = chosenSecondReps ?? proposedSecondReps;
  // In a superset, the seconds of the hold that follows each set.
  const [chosenThen, setChosenThen] = useState<number>();
  const currentThen = chosenThen ?? sets.then?.seconds;

  const saveRepMax = (exerciseId: string, kg: number) =>
    findRepMax && data.saveRepMax({ exerciseId, reps: findRepMax, kg, workoutId });

  function logSet(reps = currentReps) {
    unlockSignals();
    const parts = [{ exerciseId: exercise.id, kg: currentKg, reps }];
    if (withReps) parts.push({ exerciseId: withReps.id, kg: currentSecondKg, reps: currentSecondReps });
    let searching = false;
    for (const part of parts) {
      data.logSet({ workoutId, ...part });
      if (findRepMax === undefined) continue;
      if (repMaxAdvice(findRepMax, part.reps) === 'found') saveRepMax(part.exerciseId, part.kg);
      else if (!foundIn(part.exerciseId)) searching = true;
    }
    setChosenReps(undefined);
    setChosenSecondReps(undefined);
    const more = findRepMax ? searching : totalSets !== undefined && done.length + 1 < totalSets;
    if (more && step.restSeconds && !noRest)
      changeTimer({ kind: 'rest', phases: [{ kind: 'rest', seconds: step.restSeconds }] });
    else changeTimer();
  }

  function startHold() {
    unlockSignals();
    changeTimer({ kind: 'hold', phases: holdPhases(sets, currentReps, currentThen) });
  }

  /** A hold stopped or finished: the seconds done become the set, and those of the hold that follows its own. */
  function endHold({ worked, works }: Progress) {
    if (worked <= 0) return changeTimer();
    logSet(worked);
    // Per side, the seconds that every side reached.
    const following = works.slice(1).filter((seconds) => seconds > 0);
    if (second && following.length)
      data.logSet({ workoutId, exerciseId: second.id, kg: 0, reps: Math.min(...following) });
  }

  function startRounds() {
    unlockSignals();
    if (sets.intervals) changeTimer({ kind: 'rounds', phases: intervalPhases(sets.intervals) });
  }

  /** The reps of this round are done: the rest starts now. Saved, so a reload keeps it. */
  function markRound(seconds: number) {
    if (!timer) return;
    const next = { ...timer, marks: [...(timer.marks ?? []), seconds] };
    saveTimer(next);
    setTimer(next);
  }

  /** Rounds stopped or finished: the reps of the rounds done become one set. */
  function endRounds(rounds: number) {
    if (rounds > 0 && sets.intervals) logSet(rounds * sets.intervals.reps);
    else changeTimer();
  }

  /** Undoes the last set, of both exercises in a superset. */
  function undoLast() {
    if (last) data.removeSet(last.id);
    if (lastSecond && doneSecond.length === done.length) data.removeSet(lastSecond.id);
    changeTimer();
  }

  /** What to do next in the search of the N RM, or the load found. */
  function adviceFor(exerciseId: string, lastSet: LoggedSet | undefined) {
    const found = data.state.repMaxes[exerciseId];
    if (foundIn(exerciseId)) return `${ADVICE.found} Il tuo ${findRepMax}RM è ${formatKg(found!.kg)}.`;
    return lastSet && findRepMax ? ADVICE[repMaxAdvice(findRepMax, lastSet.reps)] : '';
  }

  const repMaxMark = (s: LoggedSet) =>
    findRepMax ? (
      <Text style={[styles.muted, repMaxAdvice(findRepMax, s.reps) === 'found' && { color: colors.accent }]}>
        {ADVICE_MARK[repMaxAdvice(findRepMax, s.reps)]}
      </Text>
    ) : undefined;

  const setChips = (list: LoggedSet[], partUnit: Unit) =>
    list.map((s, i) => (
      <SetRow
        key={s.id}
        compact
        set={s}
        number={i + 1}
        unit={partUnit}
        onSave={(change) => data.editSet(s.id, change)}
        onDelete={() => data.removeSet(s.id)}
        mark={repMaxMark(s)}
      />
    ));

  let planLoad = p.load;
  if (useRepMax && withReps) {
    planLoad =
      repMax && repMaxSecond
        ? `${formatKg(repMax.kg)} + ${formatKg(repMaxSecond.kg)} (i tuoi ${useRepMax}RM)`
        : `i tuoi ${useRepMax}RM, non ancora registrati`;
  } else if (useRepMax) {
    planLoad = repMax
      ? `${formatKg(repMax.kg)} (il tuo ${useRepMax}RM)`
      : `il tuo ${useRepMax}RM, non ancora registrato`;
  }

  const z = useSizes();
  const halfText = halfRepSets ? ` + ${halfRepSets} × metà ripetizioni` : '';
  const setsText =
    sets.sets && sets.target && !sets.setTargets && !findRepMax
      ? `${sets.sets.min === sets.sets.max ? sets.sets.max : `${sets.sets.min}-${sets.sets.max}`} × ${describeTarget(sets.target)}${halfText}`
      : undefined;
  const thenText = sets.thenReps && describeTarget({ kind: 'reps', ...sets.thenReps });
  // A note with only the reps of the second exercise of a superset would repeat the sets chip.
  const instructions =
    sets.thenReps && /^\+\s*[\d/]+$/.test(sets.note ?? '')
      ? undefined
      : (sets.note ?? (!sets.sets ? p.setsReps : undefined));

  // One column as tall as the window: what to do at the top, the actions always at the bottom.
  // Sizes follow the window (useSizes); on a screen too short for everything, the column scrolls.
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { padding: z.space(4), gap: z.space(2.5) }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: z.space(1) }}>
        <View style={styles.bar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Esci"
            onPress={onExit}
            style={[styles.exitButton, { width: z.touch, height: z.touch }]}
          >
            <Text style={[styles.exit, { fontSize: z.font(20) }]}>✕</Text>
          </Pressable>
          <Text style={[styles.heading, { fontSize: z.font(14) }]} numberOfLines={1}>
            {heading}
          </Text>
          {/* Moving between exercises sits up here, so the bottom of the screen is left to the sets. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Esercizio precedente"
            disabled={!onPrevious}
            onPress={onPrevious}
            style={[styles.navButton, { width: z.touch, height: z.touch }, !onPrevious && styles.navDisabled]}
          >
            <Text style={[styles.navText, { fontSize: z.font(24) }]}>‹</Text>
          </Pressable>
          <Text style={[styles.counter, { fontSize: z.font(14) }]}>
            {step.position}/{step.total}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={finished ? 'Esercizio successivo' : 'Salta esercizio'}
            onPress={onNext}
            style={[styles.navButton, { width: z.touch, height: z.touch, marginRight: -space(3) }]}
          >
            <Text style={[styles.navText, { fontSize: z.font(24) }]}>›</Text>
          </Pressable>
        </View>
        <View style={styles.progress}>
          <View style={[styles.progressFill, { width: `${(step.position / step.total) * 100}%` }]} />
        </View>
      </View>

      <Media exercise={exercise} minHeight={z.media} />

      <View style={{ gap: z.space(2) }}>
        <Text style={[styles.name, { fontSize: z.font(24) }]} numberOfLines={2}>
          {exercise.name.trim()}
        </Text>
        {/* The explanation until the first set; then the advice under the sets takes its place. */}
        {findRepMax && !done.length ? (
          <Text style={[styles.value, { fontSize: z.font(15) }]}>
            <Text style={styles.repMaxTitle}>Trova il tuo {findRepMax}RM: </Text>
            il carico più alto con cui fai {findRepMax} ripetizioni pulite, e non una di più. Parti leggero e sali serie
            dopo serie; quel carico sarà il riferimento delle prossime settimane.
          </Text>
        ) : null}
        <View style={[styles.chips, { gap: z.space(2) }]}>
          {sets.setTargets && !findRepMax ? <SetBlocks setTargets={sets.setTargets} done={done.length} /> : null}
          {setsText ? <Chip value={thenText ? `${setsText} + ${thenText}` : setsText} highlight /> : null}
          {planLoad && !findRepMax ? <Chip label="Carico" value={planLoad} /> : null}
          {step.restMissing ? (
            <Chip label="Recupero" value={`${DEFAULT_REST_TEXT} (non indicato)`} />
          ) : p.rest ? (
            <Chip label="Recupero" value={p.rest} />
          ) : null}
          {p.tut ? <Chip label="Esecuzione" value={p.tut} /> : null}
          {p.rir ? <Chip label="RIR" value={p.rir} /> : null}
        </View>
        {instructions ? <Line label="Indicazioni" value={instructions} /> : null}
        {exercise.notes ? <Line label="Note" value={exercise.notes} /> : null}
        {exercise.videoToSend ? <Line label="Video al trainer" value={exercise.videoToSend} warning /> : null}
        {previous ? (
          <Line
            label={`Ultima volta${second ? ` ${firstName}` : ''}, ${shortDate(previous.workout.startedAt)}`}
            value={previous.sets.map((s) => describeSet(s, unit)).join(' · ')}
          />
        ) : null}
        {second && previousSecond ? (
          <Line
            label={`Ultima volta ${second.name}, ${shortDate(previousSecond.workout.startedAt)}`}
            value={previousSecond.sets.map((s) => describeSet(s, second.unit)).join(' · ')}
          />
        ) : null}
      </View>

      {done.length || totalSets !== undefined ? (
        <View style={[styles.box, { padding: z.space(3), gap: z.space(2) }]}>
          {totalSets !== undefined ? (
            <View style={styles.dots}>
              {Array.from({ length: totalSets }, (_, i) => (
                <View key={i} style={[styles.dot, i < done.length && styles.dotDone]} />
              ))}
            </View>
          ) : null}
          {second && done.length ? (
            <>
              <PartLabel name={firstName} />
              <View style={[styles.chips, { gap: z.space(2) }]}>{setChips(done, unit)}</View>
              <PartLabel name={second.name} />
            </>
          ) : null}
          {done.length ? (
            <View style={[styles.chips, { gap: z.space(2) }]}>
              {second ? setChips(doneSecond, second.unit) : setChips(done, unit)}
              {last ? (
                <Pressable accessibilityRole="button" onPress={undoLast} hitSlop={8}>
                  <Text style={[styles.link, { fontSize: z.font(14) }]}>Annulla l'ultima</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {findRepMax && last
            ? (withReps
                ? [
                    { id: exercise.id, name: firstName, lastSet: last },
                    { id: withReps.id, name: withReps.name, lastSet: lastSecond },
                  ]
                : [{ id: exercise.id, name: undefined, lastSet: last }]
              ).map(({ id, name, lastSet }) => (
                <Text
                  key={id}
                  style={[styles.value, { fontSize: z.font(15) }, foundIn(id) && { color: colors.accent }]}
                >
                  {name ? <Text style={styles.partName}>{name}: </Text> : null}
                  {adviceFor(id, lastSet)}
                </Text>
              ))
            : null}
        </View>
      ) : null}

      <View style={[styles.actions, { gap: z.space(3) }]}>
        {timer?.kind === 'hold' ? (
          <Countdown
            key={timer.startedAt}
            phases={timer.phases}
            startedAt={timer.startedAt}
            onDone={endHold}
            stop={{ title: 'Stop', onStop: endHold }}
          />
        ) : timer?.kind === 'rounds' ? (
          <RoundsTimer
            key={timer.startedAt}
            phases={timer.phases}
            startedAt={timer.startedAt}
            marks={timer.marks ?? []}
            onMark={markRound}
            onEnd={endRounds}
          />
        ) : timer?.kind === 'rest' ? (
          <Countdown
            key={timer.startedAt}
            phases={timer.phases}
            startedAt={timer.startedAt}
            onDone={() => changeTimer()}
            stop={{ title: 'Salta recupero', onStop: () => changeTimer() }}
          />
        ) : toLog ? (
          <>
            {withReps ? <PartLabel name={firstName} /> : null}
            <View style={[styles.fields, { gap: z.space(2) }]}>
              <View style={styles.group}>
                <Text style={[styles.label, { fontSize: z.font(12) }]}>Carico</Text>
                <Stepper label="Carico" unit="kg" zero="corpo libero" value={currentKg} onChange={setChosenKg} />
              </View>
              <View style={styles.group}>
                <Text style={[styles.label, { fontSize: z.font(12) }]}>
                  {unit === 'seconds' ? 'Secondi' : 'Ripetizioni'}
                </Text>
                <Stepper
                  label={unit === 'seconds' ? 'Secondi' : 'Ripetizioni'}
                  value={currentReps}
                  onChange={setChosenReps}
                />
              </View>
              {sets.then && currentThen !== undefined ? (
                <View style={styles.group}>
                  <Text style={[styles.label, { fontSize: z.font(12) }]}>
                    {sets.then.name ?? 'Secondo esercizio'}
                    {sets.then.perSide ? ', per lato' : ''}
                  </Text>
                  <Stepper label="Secondi del secondo esercizio" value={currentThen} onChange={setChosenThen} />
                </View>
              ) : null}
            </View>
            {withReps ? (
              <>
                <PartLabel name={withReps.name} />
                <View style={[styles.fields, { gap: z.space(2) }]}>
                  <View style={styles.group}>
                    <Text style={[styles.label, { fontSize: z.font(12) }]}>Carico</Text>
                    <Stepper
                      label={`Carico ${withReps.name}`}
                      unit="kg"
                      zero="corpo libero"
                      value={currentSecondKg}
                      onChange={setChosenSecondKg}
                    />
                  </View>
                  <View style={styles.group}>
                    <Text style={[styles.label, { fontSize: z.font(12) }]}>Ripetizioni</Text>
                    <Stepper
                      label={`Ripetizioni ${withReps.name}`}
                      value={currentSecondReps}
                      onChange={setChosenSecondReps}
                    />
                  </View>
                </View>
              </>
            ) : null}
            {unit === 'seconds' && !noRest ? (
              <Button title={`Avvia ${currentReps}" (5" per prepararti)`} onPress={startHold} />
            ) : null}
            {sets.intervals && !noRest ? (
              <Button
                title={`Avvia ${intervalRounds(sets.intervals)} giri da ${sets.intervals.reps} (recupero ${sets.intervals.every}")`}
                onPress={startRounds}
              />
            ) : null}
            {sets.ladder && !findRepMax ? (
              <LadderReps key={done.length} rungs={sets.ladder} total={currentReps} onChange={setChosenReps} />
            ) : null}
            <Button
              title={
                totalSets ? `Registra serie ${done.length + 1} di ${totalSets}` : `Registra serie ${done.length + 1}`
              }
              variant={(unit === 'seconds' || sets.intervals) && !noRest ? 'outline' : 'solid'}
              disabled={!!sets.ladder && !currentReps}
              onPress={() => logSet()}
            />
            {findRepMax && last ? (
              <Button
                title={
                  withReps
                    ? `Va bene così: questi sono i miei ${findRepMax}RM`
                    : `Va bene così: ${formatKg(last.kg)} è il mio ${findRepMax}RM`
                }
                variant="outline"
                onPress={() => {
                  if (!foundIn(exercise.id)) saveRepMax(exercise.id, last.kg);
                  if (withReps && lastSecond && !foundIn(withReps.id)) saveRepMax(withReps.id, lastSecond.kg);
                }}
              />
            ) : null}
          </>
        ) : null}
        {blockLogged && !timer && last ? (
          <Text style={[styles.value, { fontSize: z.font(15), color: colors.accent }]}>
            Giri finiti: {last.reps} ripetizioni registrate.
          </Text>
        ) : null}
        {finished && !timer ? (
          <Button title={step.position === step.total ? 'Fine allenamento' : 'Prossimo esercizio'} onPress={onNext} />
        ) : null}
      </View>
    </ScrollView>
  );
}

/** The chosen video, otherwise an animation from the datasets, otherwise a YouTube search. */
function Media({ exercise, minHeight }: { exercise: PlanExercise; minHeight: number }) {
  const data = useData();
  const z = useSizes();
  // The demonstration takes the room the rest of the screen leaves free, never below minHeight.
  const [area, setArea] = useState(minHeight);
  const chosenVideo = data.state.preferences.videos[exercise.id];
  const setChosenVideo = (youtube: string | undefined) => data.setVideo(exercise.id, youtube);
  const [pasting, setPasting] = useState(false);
  // If a GIF does not load, fall back to the photos, which come from another source.
  const [gifUnavailable, setGifUnavailable] = useState(false);
  const animations = demos(exercise.media, !gifUnavailable);
  const youtube = chosenVideo ?? exercise.media?.youtube;
  const search = () =>
    Linking.openURL(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(youtubeSearch(exercise.name, exercise.media))}`,
    );

  // Side by side (a superset), each demonstration is as tall as its share of the width: square GIFs stay square.
  const { width } = useWindowDimensions();
  const count = youtube ? 1 : Math.max(animations.length, 1);
  const share = (Math.min(width, 640) - 2 * z.space(4) - z.space(2) * (count - 1)) / count;
  const height = Math.min(
    Math.max(area, minHeight) - (count > 1 || animations.some((d) => d.credit) ? 18 : 0),
    MAX_MEDIA,
    count > 1 && animations.every((d) => d.kind === 'gif') ? share : Infinity,
  );

  return (
    <View style={{ flexGrow: 1, gap: z.space(1) }}>
      <View style={[styles.mediaArea, { minHeight }]} onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
        {/* Absolute, so the image follows the area's height and never pushes it. */}
        <View style={styles.mediaFill}>
          {youtube ? (
            <ExerciseVideo youtube={youtube} height={height} />
          ) : animations.length ? (
            <View style={[styles.animations, { gap: z.space(2) }]}>
              {animations.map((d) => (
                <View key={d.name} style={{ flex: 1 }}>
                  <Demo
                    demo={d}
                    height={height}
                    caption={animations.length > 1}
                    onError={() => setGifUnavailable(true)}
                  />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.noVideo}>
              <Text style={styles.muted}>Nessuna dimostrazione per questo esercizio.</Text>
            </View>
          )}
        </View>
      </View>
      {pasting ? (
        <TextInput
          autoFocus
          placeholder="Incolla qui il link del video YouTube"
          placeholderTextColor={colors.textMuted}
          style={styles.field}
          onChangeText={(link) => {
            const id = youtubeId(link);
            if (id) {
              setChosenVideo(id);
              setPasting(false);
            }
          }}
        />
      ) : null}
      <View style={[styles.mediaActions, { gap: z.space(4) }]}>
        <Pressable accessibilityRole="button" onPress={search} hitSlop={8}>
          <Text style={[styles.link, { fontSize: z.font(13) }]}>Cerca su YouTube</Text>
        </Pressable>
        {chosenVideo ? (
          <Pressable accessibilityRole="button" onPress={() => setChosenVideo(undefined)} hitSlop={8}>
            <Text style={[styles.link, { fontSize: z.font(13) }]}>Togli il video</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setPasting(!pasting)} hitSlop={8}>
            <Text style={[styles.link, { fontSize: z.font(13) }]}>Usa un video YouTube</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** The name of one exercise of a superset, over its sets or its fields. */
function PartLabel({ name }: { name: string }) {
  const z = useSizes();
  return <Text style={[styles.partName, { fontSize: z.font(14) }]}>{name}</Text>;
}

/** A short prescription value: sets, load, rest. */
function Chip({ label, value, highlight }: { label?: string; value: string; highlight?: boolean }) {
  const z = useSizes();
  return (
    <View
      style={[
        styles.chip,
        highlight && styles.chipHighlight,
        { paddingHorizontal: z.space(3), paddingVertical: z.space(1) },
      ]}
    >
      <Text style={[styles.chipText, highlight && styles.chipTextHighlight, { fontSize: z.font(highlight ? 18 : 15) }]}>
        {label ? <Text style={styles.muted}>{label} </Text> : null}
        {value}
      </Text>
    </View>
  );
}

/** A longer text on one or two lines, with its label in front. */
function Line({ label, value, warning }: { label: string; value: string; warning?: boolean }) {
  const z = useSizes();
  return (
    <Text style={[styles.value, { fontSize: z.font(15) }, warning && { color: colors.warning }]} numberOfLines={3}>
      <Text style={[styles.label, { fontSize: z.font(12) }]}>{label} </Text>
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  // flexGrow: the column fills the window, so the actions can sit at the bottom.
  content: { flexGrow: 1, maxWidth: 640, width: '100%', alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  exitButton: { marginLeft: -space(3), alignItems: 'center', justifyContent: 'center' },
  exit: { color: colors.textMuted },
  heading: { color: colors.textMuted, flex: 1 },
  counter: { color: colors.textMuted, fontVariant: ['tabular-nums'] },
  progress: { height: 4, backgroundColor: colors.surface, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.accent },
  noVideo: { backgroundColor: colors.surface, borderRadius: 12, padding: space(4) },
  mediaArea: { flexGrow: 1 },
  mediaFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center' },
  animations: { flexDirection: 'row', justifyContent: 'center' },
  mediaActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  link: { color: colors.textMuted, textDecorationLine: 'underline' },
  name: { color: colors.text, fontWeight: '700', textTransform: 'capitalize' },
  repMaxTitle: { color: colors.accent, fontWeight: '700' },
  partName: { color: colors.text, fontWeight: '600', textTransform: 'capitalize' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  chip: { borderRadius: 8, backgroundColor: colors.surface },
  chipHighlight: { backgroundColor: colors.accentDark },
  chipText: { color: colors.text },
  chipTextHighlight: { color: colors.accent, fontWeight: '700' },
  box: { backgroundColor: colors.surface, borderRadius: 12 },
  label: { color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 1 },
  value: { color: colors.text },
  muted: { color: colors.textMuted },
  fields: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around' },
  field: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: space(3),
    color: colors.text,
    fontSize: 16,
    marginTop: space(1),
  },
  group: { gap: space(1), alignItems: 'center' },
  dots: { flexDirection: 'row', gap: space(2) },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.accent },
  dotDone: { backgroundColor: colors.accent },
  // marginTop auto: on a tall window the actions go to the bottom, near the thumb.
  actions: { marginTop: 'auto' },
  navButton: { alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  navDisabled: { opacity: 0.3 },
  navText: { color: colors.text },
});
