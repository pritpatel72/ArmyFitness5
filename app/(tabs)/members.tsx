import React, { useMemo, useState } from 'react';
import { ScrollView, View, Text, TextInput, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../services/store';
import { daysLeft, money, statusOf } from '../../types';
import { C, S, Header, cardShadow } from '../../components/common/ui';
import MemberAvatar from '../../components/members/MemberAvatar';

const filters = ['All', 'Active', 'Expiring', 'Expired', 'Pending'];

export default function Members() {
  const insets = useSafeAreaInsets();
  const { members, settings } = useData();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [limit, setLimit] = useState(25);
  const router = useRouter();

  const visible = useMemo(
    () =>
      members.filter((m) => {
        const match = `${m.name} ${m.phone} ${m.memberCode || m.id}`
          .toLowerCase()
          .includes(query.toLowerCase());
        const st = statusOf(m, settings?.expiry_threshold_days ?? 7);
        return (
          match &&
          (filter === 'All' ||
            (filter === 'Pending' ? m.fee - m.discount - m.paid > 0 : st === filter))
        );
      }),
    [members, query, filter]
  );

  const shown = visible.slice(0, limit);

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[S.content, { paddingTop: insets.top + 18 }]}
    >
      <Header title="Members" subtitle={`${members.length.toLocaleString()} members in your directory`} />

      <View className="mb-[14px] flex-row items-center rounded-[13px] border border-line bg-white px-[13px]">
        <Ionicons name="search" size={18} color={C.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, mobile number, ID..."
          placeholderTextColor="#93A1AB"
          className="flex-1 px-[9px] py-[13px] text-ink"
        />
        <Ionicons name="options-outline" size={19} color={C.blue} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-[15px]"
        contentContainerStyle={{ gap: 8 }}
      >
        {filters.map((f) => (
          <Pressable
            key={f}
            onPress={() => setFilter(f)}
            className={`rounded-[20px] border px-3 py-2 ${
              filter === f ? 'border-bondi bg-bondi' : 'border-line bg-white'
            }`}
          >
            <Text className={`text-[12px] font-bold ${filter === f ? 'text-white' : 'text-ink'}`}>
              {f}
              {f === 'All' ? ` (${members.length})` : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {visible.length ? (
        <>
          {shown.map((m) => {
            const st = statusOf(m, settings?.expiry_threshold_days ?? 7);
            const dl = daysLeft(m.end);
            const due = m.fee - m.discount - m.paid;
            const col = st === 'Active' ? C.green : st === 'Expired' ? C.red : C.orange;

            return (
              <Pressable
                key={m.id}
                onPress={() => router.push(`/members/${m.id}`)}
                className="mb-[10px] rounded-[18px] border border-[#EAF0F3] bg-white p-[14px]"
                style={cardShadow}
              >
                <View className="flex-row items-center">
                  <MemberAvatar name={m.name} photo={m.photo} size={48} />
                  <View className="flex-1">
                    <Text className="text-[15px] font-extrabold text-navy">{m.name}</Text>
                    <Text className="mt-[2px] text-[11px] text-muted">
                      {m.memberCode || m.id}  ·  {m.phone}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#9BA8B1" />
                </View>

                <View className="ml-[59px] mt-2">
                  <Text className="text-[12px] text-ink">{m.plan}</Text>
                  <View className="mt-2 flex-row items-center justify-between">
                    <View
                      className="rounded-[8px] px-[9px] py-[5px]"
                      style={{ backgroundColor: col + '18' }}
                    >
                      <Text className="text-[11px] font-extrabold" style={{ color: col }}>
                        {st.toUpperCase()} · {dl < 0 ? `${Math.abs(dl)}d overdue` : `${dl} days left`}
                      </Text>
                    </View>
                    <Text className="text-[11px] text-muted">
                      Due{' '}
                      <Text className={`font-extrabold ${due ? 'text-expired' : 'text-active'}`}>
                        {money(due)}
                      </Text>
                    </Text>
                  </View>
                  <Text className="mt-[7px] text-[11px] text-muted">
                    Expiry:{' '}
                    {new Date(m.end).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </View>
              </Pressable>
            );
          })}

          {visible.length > limit && (
            <Pressable onPress={() => setLimit(limit + 25)} className="items-center p-[14px]">
              <Text className="font-extrabold text-bondi">
                LOAD MORE · {visible.length - limit} remaining
              </Text>
            </Pressable>
          )}
        </>
      ) : (
        <View className="items-center rounded-[18px] border border-[#EAF0F3] bg-white p-[34px]" style={cardShadow}>
          <Ionicons name="people-outline" size={30} color={C.blue} />
          <Text className="mt-[9px] font-extrabold text-navy">
            {members.length === 0 ? 'No members yet' : 'No matching members'}
          </Text>
          <Text className="mt-[3px] text-[13px] text-muted">
            {members.length === 0
              ? 'Add your first member to get started.'
              : 'Try another search or status filter.'}
          </Text>
          {members.length === 0 && (
            <Pressable
              onPress={() => router.push('/(tabs)/add')}
              className="mt-4 items-center justify-center rounded-[13px] bg-bondi px-[22px] py-[15px]"
            >
              <Text className="text-[14px] font-extrabold tracking-[0.4px] text-white">
                ADD FIRST MEMBER
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </ScrollView>
  );
}
