import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { EntryScreen } from '../modules/home';
import { ARScannerScreen } from '../modules/ar-scanner';
import { MapScreen } from '../modules/map-routes';
import { LandmarksScreen } from '../modules/landmarks';
import { AIGuideScreen } from '../modules/ai-guide';
import { SettingsScreen } from '../modules/settings';
import { RegisterScreen, LoginScreen } from '../modules/auth';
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