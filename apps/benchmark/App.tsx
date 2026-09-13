import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ThemeProvider } from 'stylo-native';
import { scenarios } from './src/scenarios';
import { store } from './src/theme';

export default function App() {
  const [id, setId] = useState(process.env.EXPO_PUBLIC_BENCH_AUTORUN === '1' ? 'bench' : scenarios[0].id);
  const current = scenarios.find((x) => x.id === id) ?? scenarios[0];
  return (
    <ThemeProvider store={store}>
      <View style={{ flex: 1, paddingTop: 60 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 8 }}>
          {scenarios.map((sc) => (
            <Pressable key={sc.id} onPress={() => setId(sc.id)}>
              <Text style={{ fontWeight: sc.id === id ? '700' : '400' }}>{sc.title}</Text>
            </Pressable>
          ))}
        </View>
        <current.Component />
        <StatusBar style="auto" />
      </View>
    </ThemeProvider>
  );
}
