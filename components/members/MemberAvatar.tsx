import React, { useEffect, useState } from 'react';
import { Image, View, Text } from 'react-native';

export default function MemberAvatar({
  name,
  photo,
  size = 48,
}: {
  name: string;
  photo?: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [photo]);

  return (
    <View
      className="mr-[11px] items-center justify-center overflow-hidden bg-mist"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
      }}
    >
      {photo && !failed ? (
        <Image
          source={{ uri: photo }}
          style={{ width: size, height: size }}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text className="font-extrabold text-bondi" style={{ fontSize: size * 0.3 }}>
          {name
            .split(' ')
            .map((x) => x[0])
            .join('')}
        </Text>
      )}
    </View>
  );
}
