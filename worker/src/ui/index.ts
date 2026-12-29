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
  '<meta name="color-scheme" content="dark" />',
  '<meta name="darkreader-lock" />',
  '<meta name="theme-color" content="#090b10" />',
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
