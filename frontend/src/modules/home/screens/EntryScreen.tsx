import React from 'react';
import { View, StyleSheet, StatusBar, Platform } from 'react-native';
import Video from 'react-native-video';
import { useNavigation } from '@react-navigation/native';
import { HeaderNav } from '../../../shared/components/layout/HeaderNav';
import { COLORS } from '../../../shared/constants/theme';
import { useTheme } from '../../../shared/context/ThemeContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { EntryCard } from '../components/EntryCard';

export const EntryScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { themeMode } = useTheme();
  const { t } = useLanguage();
  const overlayColor =
    themeMode === 'dark'
      ? 'rgba(15, 33, 24, 0.55)'
      : 'rgba(247, 244, 235, 0.45)';

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        {...(Platform.OS === 'android'
          ? { translucent: true, backgroundColor: 'transparent' }
          : {})}
      />
      <Video
        source={require('../../../assets/videos/background_video_1.mp4')}
        style={styles.fill}
        muted
        repeat
        resizeMode="cover"
        rate={1.0}
        ignoreSilentSwitch="obey"
      />
      <View style={[styles.fill, { backgroundColor: overlayColor }]} />
      <HeaderNav
        onSettingsPress={() => navigation.navigate('Settings')}
        onProfilePress={() => navigation.navigate('Register')}
      />
      <View style={styles.content}>
        <EntryCard
          title={t.home.arScanner}
          imageSource={require('../../../assets/images/ar_preview.jpg')}
          imageHeight={230}
          onPress={() => navigation.navigate('ARScanner')}
        />
        <View style={styles.row}>
          <EntryCard
            title={t.home.map}
            imageSource={require('../../../assets/images/map_preview.jpg')}
            imageHeight={100}
            onPress={() => navigation.navigate('Map')}
            style={styles.flexCard}
          />
          <EntryCard
            title={t.home.landmarks}
            imageSource={require('../../../assets/images/landmarks_preview.jpg')}
            imageHeight={100}
            onPress={() => navigation.navigate('Landmarks')}
            style={styles.flexCard}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.primaryGreen,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'center',
    gap: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 14,
  },
  flexCard: {
    flex: 1,
  },
});