import React from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ViewStyle } from 'react-native';

export const C = {
  blue: '#0095C8',
  navy: '#102A43',
  pale: '#EAF7FC',
  green: '#10B981',
  red: '#EF4444',
  orange: '#F59E0B',
  ink: '#172B3A',
  muted: '#738391',
  line: '#E3EBF0',
  bg: '#EEF8FC',
  white: '#FFFFFF',
};

export const cardShadow = {
  shadowColor: '#15354A',
  shadowOpacity: 0.04,
  shadowRadius: 12,
  elevation: 2,
} as const;

export const S = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.bg },
  content: { padding: 18, paddingBottom: 32 },
  title: { fontSize: 25, fontWeight: '800', color: C.navy, letterSpacing: -0.5 },
  subtitle: { color: C.muted, fontSize: 13, marginTop: 3 },
  card: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EAF0F3',
    shadowColor: '#15354A',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  section: { fontSize: 16, fontWeight: '800', color: C.navy, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: C.muted, marginBottom: 7 },
  input: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: C.ink,
    marginBottom: 14,
  },
  button: {
    backgroundColor: C.blue,
    borderRadius: 13,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: C.white, fontSize: 14, fontWeight: '800', letterSpacing: 0.4 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.white,
  },
  pillText: { fontSize: 12, fontWeight: '700', color: C.ink },
});

export function Header({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View className="mb-[18px] flex-row items-center justify-between">
      <View className="flex-1">
        <Text className="text-[25px] font-extrabold tracking-[-0.5px] text-navy">{title}</Text>
        {subtitle && <Text className="mt-[3px] text-[13px] text-muted">{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: any;
  multiline?: boolean;
}) {
  return (
    <View>
      <Text className="mb-[7px] text-[12px] font-bold text-muted">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9BA9B4"
        keyboardType={keyboardType}
        multiline={multiline}
        className={`mb-[14px] rounded-[12px] border border-line bg-white px-[14px] py-[13px] text-[15px] text-ink ${
          multiline ? 'h-[85px]' : ''
        }`}
        style={multiline ? { textAlignVertical: 'top' } : undefined}
      />
    </View>
  );
}

export function Button({
  title,
  onPress,
  outline = false,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  outline?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled }}
      className={`items-center justify-center rounded-[13px] py-[15px] ${
        outline ? 'border border-bondi bg-white' : 'bg-bondi'
      } ${disabled ? 'opacity-60' : ''}`}
      style={style}
    >
      <Text
        className={`text-[14px] font-extrabold tracking-[0.4px] ${
          outline ? 'text-bondi' : 'text-white'
        }`}
      >
        {title}
      </Text>
    </Pressable>
  );
}
