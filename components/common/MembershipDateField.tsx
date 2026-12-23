import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { C, S } from './ui';
import { membershipDateKey, membershipDateLabel, parseMembershipDate } from '../../services/membershipDates';

export default function MembershipDateField({ label, value, onChange, minimumDate }: {
  label: string; value: Date; onChange: (date: Date) => void; minimumDate?: Date;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(membershipDateKey(value));
  const dateKey = membershipDateKey(value);
  useEffect(() => setDraft(dateKey), [dateKey]);
  if (Platform.OS === 'web') return <View>
    <Text style={S.label}>{label}</Text>
    <TextInput value={draft} onChangeText={text => {
      setDraft(text);
      const parsed = parseMembershipDate(text);
      if (text.length === 10 && parsed && (!minimumDate || parsed >= minimumDate)) onChange(parsed);
    }} placeholder="YYYY-MM-DD" style={S.input}
      onEndEditing={() => {
        const parsed = parseMembershipDate(draft);
        if (parsed && (!minimumDate || parsed >= minimumDate)) onChange(parsed);
        else setDraft(membershipDateKey(value));
      }} />
  </View>;
  return <View style={{ marginBottom: 10 }}>
    <Text style={S.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${label.toLowerCase()}`} onPress={() => setOpen(v => !v)}
      style={{ borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: C.ink, fontWeight: '700' }}>{membershipDateLabel(value)}</Text>
      <Ionicons name="calendar-outline" size={19} color={C.blue} />
    </Pressable>
    {open && <DateTimePicker value={value} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'} minimumDate={minimumDate}
      onChange={(event, selected) => {
        if (Platform.OS === 'android') setOpen(false);
        if (event.type !== 'dismissed' && selected) onChange(selected);
      }} />}
    {open && Platform.OS === 'ios' && <Pressable onPress={() => setOpen(false)} style={{ padding: 10, alignItems: 'center' }}>
      <Text style={{ color: C.blue, fontWeight: '800' }}>Done</Text>
    </Pressable>}
  </View>;
}
