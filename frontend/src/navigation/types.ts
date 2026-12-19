export type RootStackParamList = {
  Entry: undefined;
  ARScanner: undefined;
  Map: undefined;
  Landmarks: undefined;
  AIGuide: { landmarkId?: string } | undefined;
  Settings: undefined;
  Register: undefined;
  Login: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}