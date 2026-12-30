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
  '<meta name="description" content="Spend more time on the valuable things in life." />',
  '<meta name="color-scheme" content="dark" />',
  '<meta name="darkreader-lock" />',
  '<meta name="theme-color" content="#090b10" />',
  '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%20fill%3D%22none%22%3E%3Crect%20x%3D%220.5%22%20y%3D%220.5%22%20width%3D%2231%22%20height%3D%2231%22%20rx%3D%227.5%22%20fill%3D%22%230d1118%22%20stroke%3D%22%23223552%22%20stroke-width%3D%221%22%2F%3E%3Cpath%20d%3D%22M16%205.5L24.5%209.2V15.4C24.5%2020.6%2020.9%2024.9%2016%2026.5C11.1%2024.9%207.5%2020.6%207.5%2015.4V9.2L16%205.5Z%22%20fill%3D%22%23152236%22%20stroke%3D%22%236ea8fe%22%20stroke-width%3D%222%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M12.5%2012L19.5%2019M19.5%2012L12.5%2019%22%20stroke%3D%22%23f3f6fc%22%20stroke-width%3D%222.2%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E" />',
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
