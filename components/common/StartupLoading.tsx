import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

export default function StartupLoading({ ready, onFinish }: { ready: boolean; onFinish: () => void }) {
  const { width, height } = useWindowDimensions();
  const [progress, setProgress] = useState(0);
  const pulse = useRef(new Animated.Value(0.65)).current;
  const started = useRef(Date.now());
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.65, duration: 900, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  useEffect(() => {
    const timer = setInterval(() => {
      const elapsed = Date.now() - started.current;
      setProgress(previous => ready && elapsed >= 900
        ? Math.min(100, previous + 9)
        : Math.min(90, previous + Math.max(0.15, (90 - previous) * 0.075)));
    }, 45);
    return () => clearInterval(timer);
  }, [ready]);

  useEffect(() => {
    if (progress < 100 || !ready) return;
    const timer = setTimeout(() => finishRef.current(), 220);
    return () => clearTimeout(timer);
  }, [progress, ready]);

  const compact = width < 390 || height < 600;
  const panelWidth = Math.min(width - 36, 420);
  const logoSize = compact ? 88 : 112;
  return <View style={styles.overlay} accessibilityLabel={`Loading your gym, ${Math.floor(progress)} percent`}>
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs><RadialGradient id="startupBg" cx="28%" cy="15%" rx="90%" ry="85%"><Stop offset="0" stopColor="#214d70"/><Stop offset="1" stopColor="#081524"/></RadialGradient></Defs>
      <Rect width="100" height="100" fill="url(#startupBg)" />
    </Svg>
    <View style={[styles.content, { width: panelWidth, height: Math.min(height * 0.6, 520), paddingHorizontal: compact ? 20 : 26 }]}>
      <Animated.View style={{ width: logoSize, height: logoSize, borderRadius: 23, backgroundColor: '#207cac', opacity: pulse.interpolate({ inputRange: [0.65, 1], outputRange: [0.9, 1] }), shadowColor: '#37bcff', shadowOpacity: 0.9, shadowRadius: 18, elevation: 9 }}>
        <Image source={require('../../assets/images/logo.png')} resizeMode="cover" style={{ width: '100%', height: '100%', borderRadius: 23, borderWidth: 2, borderColor: '#a8d4e8' }} />
      </Animated.View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.76} style={[styles.title, { fontSize: compact ? 19 : 23, width: '100%' }]}>THE ARMY FITNESS</Text>
      <View style={[styles.divider, { width: compact ? '100%' : '85%' }]} />
      <Text style={styles.subtitle}>GYM MANAGEMENT</Text>
      <View style={{ height: compact ? 22 : 40 }} />
      <Text style={styles.loading}>Loading your gym...</Text>
      <View style={[styles.track, { width: compact ? '100%' : '88%' }]}>
        <View style={[styles.fill, { width: `${progress}%` }]}>
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 10">
            <Defs><LinearGradient id="progressGlow" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#1976ff"/><Stop offset="1" stopColor="#64fff0"/></LinearGradient></Defs>
            <Rect width="100" height="10" rx="5" fill="url(#progressGlow)" />
          </Svg>
        </View>
      </View>
      <Text style={styles.percent}>{Math.floor(progress)}%</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, elevation: 30, backgroundColor: '#151617', alignItems: 'center', justifyContent: 'center' },
  content: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { color: '#f0f6fc', fontWeight: '900', letterSpacing: 0.6, textAlign: 'center', marginTop: 20, textShadowColor: '#0008', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 },
  divider: { width: '85%', height: 1, backgroundColor: '#46799a', marginTop: 5, marginBottom: 7 },
  subtitle: { color: '#a7c1d5', fontSize: 12, letterSpacing: 2.2, fontWeight: '500' },
  loading: { color: '#c9dbe9', fontSize: 15 },
  track: { width: '88%', height: 13, marginTop: 13, borderRadius: 8, borderWidth: 1, borderColor: '#497896', backgroundColor: '#10263c', padding: 2 },
  fill: { height: '100%', borderRadius: 6, backgroundColor: '#38bdf8', shadowColor: '#33dfff', shadowOpacity: 0.8, shadowRadius: 7 },
  percent: { color: '#a2bbce', fontSize: 13, marginTop: 7 },
});
