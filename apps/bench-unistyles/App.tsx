import './src/unistyles';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { BenchScreen } from './src/BenchScreen';

export default function App() {
  return (
    <View style={{ flex: 1, paddingTop: 60 }}>
      <BenchScreen />
      <StatusBar style="auto" />
    </View>
  );
}
