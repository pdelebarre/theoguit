import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAppStore } from './store/appStore';
import { AppShell } from './ui/AppShell';
import { EndScreen } from './ui/lesson/EndScreen';
import { LessonRoute, ReviewRoute, TestOutRoute } from './ui/lesson/LessonRoutes';
import { AboutScreen } from './ui/screens/AboutScreen';
import { AchievementsScreen } from './ui/screens/AchievementsScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { OnboardingScreen } from './ui/screens/OnboardingScreen';
import { PlacementScreen } from './ui/screens/PlacementScreen';
import { CalibrationScreen } from './ui/mic/CalibrationScreen';
import { TunerScreen } from './ui/mic/TunerScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';

/** Users who have not finished onboarding are sent to /onboarding (placement is part of onboarding). */
function needsOnboarding(onboarded: boolean, pathname: string): boolean {
  return !onboarded && pathname !== '/onboarding' && !pathname.startsWith('/placement/');
}

export function AppRoutes() {
  const onboarded = useAppStore((s) => s.progress.settings.onboarded);
  const { pathname } = useLocation();
  if (needsOnboarding(onboarded, pathname)) return <Navigate to="/onboarding" replace />;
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
        <Route path="/tuner" element={<TunerScreen />} />
        <Route path="/mic-setup" element={<CalibrationScreen />} />
        <Route path="/about" element={<AboutScreen />} />
        <Route path="*" element={<HomeScreen />} />
      </Routes>
    </AppShell>
  );
}
