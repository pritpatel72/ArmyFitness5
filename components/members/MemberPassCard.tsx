import React, { ComponentRef, forwardRef, useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, cardShadow } from '../common/ui';
import { daysLeft, Member, statusOf } from '../../types';

const formatCardDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export function buildGymPassMessage(member: Member, gymName = 'The Army Fitness') {
  return `Hi ${member.name}! 🙌 Your gym pass is here! 🎉 You can use it to access ${gymName} from ${formatCardDate(
    member.start
  )} to ${formatCardDate(member.end)}.`;
}

type Props = {
  member: Member;
  gymName?: string;
  threshold?: number;
};

const MemberPassCard = forwardRef<ComponentRef<typeof View>, Props>(function MemberPassCard(
  { member, gymName = 'The Army Fitness', threshold = 7 },
  ref
) {
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
  }, [member.photo]);

  const dl = daysLeft(member.end);
  const st = statusOf(member, threshold);
  const statusColor = st === 'Active' ? C.green : st === 'Expired' ? C.red : C.orange;
  const daysLabel =
    dl < 0
      ? `${Math.abs(dl)} ${Math.abs(dl) === 1 ? 'day' : 'days'} overdue`
      : dl === 0
        ? 'Expires today'
        : `${dl} ${dl === 1 ? 'day' : 'days'} left`;

  const initials = member.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <View
      ref={ref}
      collapsable={false}
      className="overflow-hidden rounded-[20px] border border-line bg-white"
      style={cardShadow}
    >
      <View className="flex-row items-center justify-between bg-bondi px-4 py-3">
        <View className="flex-1 pr-3">
          <Text numberOfLines={1} className="text-[14px] font-black tracking-[0.6px] text-white">
            {gymName}
          </Text>
          <Text numberOfLines={1} className="mt-[2px] text-[10px] font-semibold text-mist">
            Gym Membership Pass
          </Text>
        </View>
        <View className="h-[38px] w-[38px] items-center justify-center overflow-hidden rounded-full border-2 border-white bg-navy">
          <Image
            source={require('../../assets/images/logo.png')}
            style={{ width: 34, height: 34, borderRadius: 17 }}
            resizeMode="cover"
          />
        </View>
      </View>

      <View className="px-4 pb-3 pt-4">
        <View className="flex-row items-center">
          <View className="mr-3 h-[64px] w-[64px] items-center justify-center overflow-hidden rounded-full border-2 border-bondi/40 bg-mist">
            {member.photo && !photoFailed ? (
              <Image
                source={{ uri: member.photo }}
                style={{ width: 60, height: 60, borderRadius: 30 }}
                resizeMode="cover"
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <Text className="text-[20px] font-extrabold text-bondi">{initials || '?'}</Text>
            )}
          </View>

          <View className="flex-1 pr-2">
            <Text numberOfLines={1} className="text-[18px] font-extrabold text-navy">
              {member.name}
            </Text>
            <Text numberOfLines={1} className="mt-[2px] text-[12px] font-medium text-muted">
              ID: {member.memberCode || member.id.slice(0, 10)}
            </Text>
            <Text numberOfLines={1} className="mt-[1px] text-[11px] text-muted">
              {member.phone}
            </Text>
          </View>

          <View
            className="flex-row items-center rounded-full px-[9px] py-[4px]"
            style={{ backgroundColor: statusColor + '1A' }}
          >
            <Ionicons
              name={st === 'Active' ? 'checkmark-circle' : st === 'Expired' ? 'close-circle' : 'time'}
              size={12}
              color={statusColor}
            />
            <Text className="ml-1 text-[10px] font-extrabold" style={{ color: statusColor }}>
              {st.toUpperCase()}
            </Text>
          </View>
        </View>

        <View className="my-3 h-[1px] bg-line" />

        <View className="flex-row items-center justify-between py-[2px]">
          <Text className="text-[11px] font-bold tracking-[0.8px] text-muted">PLAN</Text>
          <Text numberOfLines={1} className="text-[14px] font-extrabold text-navy">
            {member.plan}
          </Text>
        </View>

        <View className="my-3 h-[1px] bg-line" />

        <View className="flex-row">
          <View className="flex-1 pr-2">
            <Text className="text-[10px] font-bold tracking-[0.8px] text-muted">START</Text>
            <Text className="mt-[3px] text-[14px] font-extrabold text-navy">
              {formatCardDate(member.start)}
            </Text>
          </View>
          <View className="flex-1 border-l border-line pl-3">
            <Text className="text-[10px] font-bold tracking-[0.8px] text-muted">EXPIRY</Text>
            <Text className="mt-[3px] text-[14px] font-extrabold text-bondi">
              {formatCardDate(member.end)}
            </Text>
          </View>
        </View>
      </View>

      <View className="flex-row items-center justify-between border-t border-line bg-mist/70 px-4 py-[9px]">
        <Text className="text-[11px] font-extrabold" style={{ color: statusColor }}>
          {daysLabel}
        </Text>
        <Text className="text-[10px] font-extrabold tracking-[0.6px] text-navy">
          THE ARMY FITNESS
        </Text>
      </View>
    </View>
  );
});

export default MemberPassCard;
