// Sets with different reps (3x3, then 2x2): only the block you are at, so it never gets too long;
// a tap opens the whole column, with that block highlighted.

import { setBlocks, type Range } from '@gymapp/plan';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { useSizes } from '../useSizes';

type Props = {
  /** The reps of each set, in order. */
  setTargets: Range[];
  /** How many sets are done. */
  done: number;
};

export function SetBlocks({ setTargets, done }: Props) {
  const z = useSizes();
  const [open, setOpen] = useState(false);
  const blocks = setBlocks(setTargets);
  // Once every set is done, the last block stays.
  const current = blocks.find((b) => done < b.from + b.sets) ?? blocks[blocks.length - 1];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? 'Mostra solo le serie attuali' : 'Mostra tutte le serie'}
      accessibilityState={{ expanded: open }}
      onPress={() => setOpen(!open)}
      hitSlop={8}
      style={[styles.column, open && styles.open]}
    >
      {(open ? blocks : [current]).map((b, i) => (
        <View
          key={b.from}
          style={[styles.block, { paddingHorizontal: z.space(2.5), paddingVertical: z.space(1) }, b === current && styles.current]}
        >
          <Text style={[styles.text, { fontSize: z.font(b === current ? 17 : 15) }, b === current && styles.currentText]}>
            {b.sets} × {b.reps.min === b.reps.max ? b.reps.max : `${b.reps.min}-${b.reps.max}`} ripetizioni
          </Text>
          {i === 0 ? (
            <Text style={[styles.text, { fontSize: z.font(15) }, b === current && styles.currentText]}>
              {open ? '▴' : '▾'}
            </Text>
          ) : null}
        </View>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  column: { borderRadius: 8, overflow: 'hidden' },
  open: { backgroundColor: colors.surface },
  block: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 8 },
  current: { backgroundColor: colors.accentDark },
  text: { color: colors.textMuted },
  currentText: { color: colors.accent, fontWeight: '700' },
});
