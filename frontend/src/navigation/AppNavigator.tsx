import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { EntryScreen } from '../modules/home/screens/EntryScreen';
import { ARScannerScreen } from '../modules/ar-scanner/screens/ARScannerScreen';
import { MapScreen } from '../modules/map-routes/screens/MapScreen';
import { LandmarksScreen } from '../modules/landmarks/screens/LandmarkScreen';
import { AIGuideScreen } from '../modules/ai-guide/screens/AIGuideScreen';
import { SettingsScreen } from '../modules/settings/screens/SettingsScreen';
import { RegisterScreen } from '../modules/auth/screens/RegisterScreen';
import { LoginScreen } from '../modules/auth/screens/LoginScreen';
import { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const SCREENS: Array<{
  name: keyof RootStackParamList;
  component: React.ComponentType<any>;
}> = [
  { name: 'Entry', component: EntryScreen },
  { name: 'ARScanner', component: ARScannerScreen },
  { name: 'Map', component: MapScreen },
  { name: 'Landmarks', component: LandmarksScreen },
  { name: 'AIGuide', component: AIGuideScreen },
  { name: 'Settings', component: SettingsScreen },
  { name: 'Register', component: RegisterScreen },
  { name: 'Login', component: LoginScreen },
];

export const AppNavigator = () => (
  <Stack.Navigator
    initialRouteName="Entry"
    screenOptions={{ headerShown: false }}
  >
    {SCREENS.map(({ name, component }) => (
      <Stack.Screen key={name} name={name} component={component} />
    ))}
  </Stack.Navigator>
);