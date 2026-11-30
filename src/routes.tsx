import { Route, Routes } from 'react-router-dom';
import { AppShell } from './ui/AppShell';
import { EndScreen } from './ui/lesson/EndScreen';
import { LessonRoute, ReviewRoute, TestOutRoute } from './ui/lesson/LessonRoutes';
import { AboutScreen } from './ui/screens/AboutScreen';
import { AchievementsScreen } from './ui/screens/AchievementsScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { OnboardingScreen } from './ui/screens/OnboardingScreen';
import { PlacementScreen } from './ui/screens/PlacementScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';

export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/onboarding" element={<OnboardingScreen />} />
        <Route path="/placement/:track" element={<PlacementScreen />} />
        <Route path="/lesson/:lessonId" element={<LessonRoute />} />
        <Route path="/review" element={<ReviewRoute />} />
        <Route path="/testout/:unitId" element={<TestOutRoute />} />
        <Route path="/done" element={<EndScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/achievements" element={<AchievementsScreen />} />
        <Route path="/about" element={<AboutScreen />} />
        <Route path="*" element={<HomeScreen />} />
      </Routes>
    </AppShell>
  );
}
