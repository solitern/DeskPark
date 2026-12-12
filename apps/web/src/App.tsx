import { Suspense, lazy, useEffect } from 'react';
import { ToastHost, toast } from './components/ui';
import { useOnline } from './lib/online';
import { native } from './lib/platform';
import { useRoute } from './lib/router';
import { settings } from './lib/store';
import { Home } from './screens/Home';
import { LocalGame } from './screens/LocalGame';
import { OnlineRoom } from './screens/OnlineRoom';

const Gallery = import.meta.env.DEV ? lazy(() => import('./screens/Gallery')) : null;

function useThemeSync() {
  const s = settings.use();
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'system' && media.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#121314' : '#f4f1ea');
      native((m) => m.setDark(dark));
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [s.theme]);
  useEffect(() => native((m) => m.setOrientation(s.orientation)), [s.orientation]);
  useEffect(() => {
    if (s.fourColor) document.documentElement.setAttribute('data-four-color', '');
    else document.documentElement.removeAttribute('data-four-color');
  }, [s.fourColor]);
}

function useOnlineErrors() {
  const net = useOnline();
  useEffect(() => {
    if (net.error && !/不存在/.test(net.error.message)) toast(net.error.message, 'error');
  }, [net.error]);
}

export function App() {
  const route = useRoute();
  useThemeSync();
  useOnlineErrors();
  return (
    <>
      {route.name === 'home' && <Home />}
      {route.name === 'play' && <LocalGame key={route.gameId} gameId={route.gameId} />}
      {route.name === 'room' && <OnlineRoom key={route.code} code={route.code} />}
      {route.name === 'gallery' && Gallery && (
        <Suspense fallback={null}>
          <Gallery />
        </Suspense>
      )}
      <ToastHost />
    </>
  );
}
