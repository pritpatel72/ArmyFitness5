import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../common/ui';
import { Plan, money } from '../../types';

const ROW_HEIGHT = 72;
function move<T>(items: T[], from: number, to: number) {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function DragHandle({ onStart, onMove, onEnd }: { onStart: () => void; onMove: (dy: number) => void; onEnd: () => void }) {
  const callbacks = useRef({ onStart, onMove, onEnd });
  callbacks.current = { onStart, onMove, onEnd };
  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => callbacks.current.onStart(),
    onPanResponderMove: (_, gesture) => callbacks.current.onMove(gesture.dy),
    onPanResponderRelease: () => callbacks.current.onEnd(),
    onPanResponderTerminate: () => callbacks.current.onEnd(),
    onPanResponderTerminationRequest: () => false,
  })).current;
  return <View {...responder.panHandlers} accessibilityLabel="Drag to reorder plan" style={{ width: 38, height: 54, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name="reorder-three-outline" size={26} color={C.muted} />
  </View>;
}

export default function PlanReorderList({ plans, onReorder, onDraggingChange, onEdit, busy }: {
  plans: Plan[]; onReorder: (ids: string[]) => Promise<void>; onDraggingChange: (dragging: boolean) => void;
  onEdit: (plan: Plan) => void; busy: boolean;
}) {
  const [ordered, setOrdered] = useState(plans);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const drag = useRef<{ id: string; initial: Plan[] } | null>(null);
  const latest = useRef(ordered);
  useEffect(() => {
    if (!drag.current && !busy) { latest.current = plans; setOrdered(plans); }
  }, [plans, busy]);
  const update = (next: Plan[]) => { latest.current = next; setOrdered(next); };
  const start = (id: string) => {
    if (busy) return;
    drag.current = { id, initial: [...latest.current] };
    setDraggedId(id); onDraggingChange(true);
  };
  const change = (dy: number) => {
    if (!drag.current) return;
    const { id, initial } = drag.current;
    const from = initial.findIndex(p => p.id === id);
    const to = Math.max(0, Math.min(initial.length - 1, from + Math.round(dy / ROW_HEIGHT)));
    update(move(initial, from, to));
  };
  const end = () => {
    if (!drag.current) return;
    const changed = drag.current.initial.some((p, i) => latest.current[i]?.id !== p.id);
    drag.current = null; setDraggedId(null); onDraggingChange(false);
    if (changed) void onReorder(latest.current.map(p => p.id));
  };
  const shift = (index: number, direction: number) => {
    if (busy || drag.current) return;
    const target = index + direction;
    if (target < 0 || target >= latest.current.length) return;
    const next = move(latest.current, index, target);
    update(next); void onReorder(next.map(p => p.id));
  };
  return <View style={{ marginTop: 8 }}>
    <Text style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>Drag the handle to change the plan order.</Text>
    {ordered.map((plan, index) => <View key={plan.id} style={{ height: ROW_HEIGHT - 6, marginBottom: 6, flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: draggedId === plan.id ? C.blue : C.line, backgroundColor: draggedId === plan.id ? C.pale : 'white', paddingRight: 4 }}>
      <DragHandle onStart={() => start(plan.id)} onMove={change} onEnd={end} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${plan.name}`} disabled={busy} onPress={() => onEdit(plan)}
        accessibilityActions={[{ name: 'increment', label: 'Move up' }, { name: 'decrement', label: 'Move down' }]}
        onAccessibilityAction={event => shift(index, event.nativeEvent.actionName === 'increment' ? -1 : 1)}
        style={{ flex: 1, justifyContent: 'center', height: '100%', paddingRight: 10 }}>
        <Text numberOfLines={1} style={{ color: C.navy, fontWeight: '800', fontSize: 14 }}>{plan.name}</Text>
        <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>{plan.duration} days · {money(plan.price)}</Text>
      </Pressable>
    </View>)}
  </View>;
}
