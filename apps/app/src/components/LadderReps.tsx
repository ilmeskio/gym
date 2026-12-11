// The reps of a ladder, added up rung by rung: a tap for each rung closed, and a number for the
// one left unfinished. The total stays in the reps field, where it can still be corrected.

import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';
import { useSizes } from '../useSizes';
import { Button } from './Button';

type Props = {
  /** The reps of each rung, in order. */
  rungs: number[];
  /** The total so far. */
  total: number;
  onChange: (total: number) => void;
};

export function LadderReps({ rungs, total, onChange }: Props) {
  const z = useSizes();
  const [closed, setClosed] = useState(0);
  // The reps of the rung left unfinished, once it is said to be.
  const [unfinished, setUnfinished] = useState<number>();
  const next = rungs[closed];
  const asking = unfinished !== undefined;

  const parts = [...rungs.slice(0, closed), ...(unfinished ? [unfinished] : [])];
  // Reps added or taken off with the − and + of the reps field.
  const corrected = total - parts.reduce((sum, reps) => sum + reps, 0);
  const sum = parts.join(' + ') + (corrected ? ` ${corrected > 0 ? '+' : '−'} ${Math.abs(corrected)}` : '');

  function closeRung() {
    setClosed(closed + 1);
    onChange(total + next);
  }

  function changeUnfinished(text: string) {
    // All the reps would make it a closed rung.
    const reps = Math.min(Number(text.replace(/\D/g, '')), next - 1);
    setUnfinished(reps);
    onChange(Math.max(0, total - (unfinished ?? 0) + reps));
  }

  function undo() {
    if (asking) setUnfinished(undefined);
    else setClosed(closed - 1);
    onChange(Math.max(0, total - (asking ? unfinished : rungs[closed - 1])));
  }

  return (
    <View style={{ gap: z.space(2) }}>
      <Text style={[styles.sum, { fontSize: z.font(15) }]}>
        {parts.length ? `${sum} = ${total}` : 'Tocca a ogni gradino chiuso'}
      </Text>
      <View style={[styles.row, { gap: z.space(2) }]}>
        {next !== undefined ? (
          <>
            <Button inRow title={`+${next}`} disabled={asking} variant="outline" onPress={closeRung} />
            <Button
              inRow
              title="Non finito"
              disabled={asking}
              variant="outline"
              onPress={() => setUnfinished(0)}
            />
          </>
        ) : null}
        <Button title="Togli" disabled={!closed && !asking} variant="outline" onPress={undo} />
      </View>
      {asking ? (
        <View style={[styles.row, styles.ask, { padding: z.space(2), paddingLeft: z.space(3.5) }]}>
          <Text style={[styles.question, { fontSize: z.font(15) }]}>Quante ne hai fatte su {next}?</Text>
          <TextInput
            autoFocus
            accessibilityLabel={`Ripetizioni fatte su ${next}`}
            value={unfinished ? String(unfinished) : ''}
            onChangeText={changeUnfinished}
            keyboardType="number-pad"
            style={[styles.number, { fontSize: z.font(22), height: z.touch, width: z.touch * 2 }]}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  sum: { color: colors.textMuted, textAlign: 'center', fontVariant: ['tabular-nums'] },
  ask: { justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: 12 },
  question: { color: colors.text, flexShrink: 1 },
  number: {
    color: colors.text,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
});
