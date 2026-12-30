import { UI_MODALS } from './modals.ts';
import { UI_SCRIPT_ACTIONS } from './script-actions.ts';
import { UI_SCRIPT_CORE } from './script-core.ts';
import { UI_SCRIPT_VIEWS } from './script-views.ts';
import { UI_STYLES } from './styles.ts';
import { UI_VIEWS } from './views.ts';

export const DASHBOARD_HTML = [
  '<!doctype html>',
  '<html lang="en">',
  '<head>',
  '<meta charset="utf-8" />',
  '<meta name="viewport" content="width=device-width,initial-scale=1" />',
  '<meta name="description" content="Spend more time on the valuable things in life" />',
  '<meta name="color-scheme" content="dark" />',
  '<meta name="darkreader-lock" />',
  '<meta name="theme-color" content="#090b10" />',
  '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20128%20128%22%20fill%3D%22none%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22m-plat%22%20x1%3D%2212%22%20y1%3D%2212%22%20x2%3D%2296%22%20y2%3D%2296%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FAFAFA%22%2F%3E%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23D4D4D8%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22m-ti%22%20x1%3D%2236%22%20y1%3D%2236%22%20x2%3D%22116%22%20y2%3D%22116%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23A1A1AA%22%2F%3E%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%2352525B%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22m-core%22%20x1%3D%2243%22%20y1%3D%2243%22%20x2%3D%2285%22%20y2%3D%2285%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23FAFAFA%22%2F%3E%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23E4E4E7%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Cpath%20d%3D%22M36%2012%20H92%20L99%2019%20L83%2035%20H49%20L35%2049%20V83%20L19%2099%20L12%2092%20V36%20Z%22%20fill%3D%22url%28%23m-plat%29%22%2F%3E%3Cpath%20d%3D%22M109%2029%20L116%2036%20V92%20L92%20116%20H36%20L29%20109%20L45%2093%20H79%20L93%2079%20V45%20Z%22%20fill%3D%22url%28%23m-ti%29%22%2F%3E%3Cpath%20d%3D%22M50.5%2045.5%20L53%2043%20H75%20L85%2053%20V75%20L82.5%2077.5%20Z%22%20fill%3D%22url%28%23m-core%29%22%2F%3E%3Cpath%20d%3D%22M45.5%2050.5%20L77.5%2082.5%20L75%2085%20H53%20L43%2075%20V53%20Z%22%20fill%3D%22url%28%23m-core%29%22%2F%3E%3C%2Fsvg%3E" />',
  '<title>No Escape</title>',
  '<style>',
  UI_STYLES,
  '</style>',
  '</head>',
  '<body>',
  UI_VIEWS,
  '',
  UI_MODALS,
  '',
  '<script>',
  UI_SCRIPT_CORE,
  '',
  UI_SCRIPT_VIEWS,
  '',
  UI_SCRIPT_ACTIONS,
  '</script>',
  '</body>',
  '</html>',
].join('\n');
