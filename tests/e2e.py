"""Browser smoke test. Run `npm run build && npm run preview` then `python3 tests/e2e.py` (needs playwright)."""
import os, datetime
from playwright.sync_api import sync_playwright
URL = os.environ.get('URL', 'http://localhost:4173/')
SHOTS = os.environ.get('SHOTS', '/tmp/shots'); os.makedirs(SHOTS, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    ctx = b.new_context(viewport={'width': 430, 'height': 932}, device_scale_factor=2, is_mobile=True, has_touch=True, timezone_id='Africa/Casablanca', accept_downloads=True)
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'tile' not in m.text and 'Failed to load resource' not in m.text and errors.append(m.text))
    pg.clock.set_system_time(datetime.datetime(2026, 12, 31, 12, tzinfo=datetime.timezone.utc))
    def nav(n):
        pg.locator('nav a', has_text=n).click(); pg.wait_for_selector('nav a.on:has-text("%s")' % n)
    mood = lambda: pg.locator('.buddy canvas').get_attribute('data-mood')
    pg.goto(URL); pg.wait_for_selector('h1'); assert mood() == 'sleep'
    pg.screenshot(path=f'{SHOTS}/1-home-empty.png')
    nav('Discover'); pg.get_by_label('Add favorite: Casa Downtown').click(); assert pg.locator('.party canvas').count() == 1
    pg.locator('.party').click()
    nav('Home'); assert mood() == 'alert'
    pg.reload(); pg.wait_for_selector('.buddy'); assert mood() == 'alert', 'favorite persisted'
    pg.screenshot(path=f'{SHOTS}/2-home.png')
    nav('Discover'); pg.screenshot(path=f'{SHOTS}/3-discover.png')
    pg.get_by_role('button', name='Marathons', exact=True).click()
    names = pg.locator('.race strong').all_inner_texts(); assert any('Rabat' in n for n in names) and not any('Hay' in n for n in names), names
    pg.get_by_role('button', name='Clear').click(); pg.get_by_label('Search races').fill('zzzz'); assert pg.locator('.race').count() == 0
    pg.get_by_label('Search races').fill('')
    pg.get_by_role('button', name='Filters').click(); pg.get_by_label('Distance', exact=True).select_option('35K'); assert 'No verified 35K' in pg.inner_text('main')
    pg.get_by_role('button', name='Clear').click(); pg.get_by_role('button', name='Map').click(); pg.wait_for_selector('.leaflet-interactive')
    pg.get_by_role('button', name='Import').click(); pg.get_by_role('button', name='Add race').click(); assert 'required' in pg.inner_text('main')
    pg.get_by_label('Name').fill('Casa Downtown Race'); pg.locator('input[name=date]').fill('2027-01-10'); pg.locator('input[name=city]').fill('Casablanca'); pg.locator('input[name=km]').fill('10')
    pg.get_by_role('button', name='Add race').click(); assert 'already listed' in pg.inner_text('main')
    pg.locator('.race .body', has_text='Casa Downtown').click(); pg.wait_for_selector('.sheet')
    pg.screenshot(path=f'{SHOTS}/4-detail.png')
    with pg.expect_download() as d: pg.get_by_role('button', name='Add to Calendar').click()
    assert d.value.suggested_filename.endswith('.ics')
    pg.get_by_label('My status').select_option('registered'); assert pg.locator('.party canvas').get_attribute('data-mood') == 'registered'; pg.locator('.party').click()
    pg.get_by_label('My status').select_option('completed')
    pg.get_by_role('button', name='Save completed race').click(); assert 'Enter the time' in pg.inner_text('.sheet')
    pg.get_by_label('Distance (km)').fill('10'); pg.get_by_label('Finish time').fill('55:00'); assert '5:30/km' in pg.inner_text('.sheet')
    pg.get_by_label('Date completed').fill('2026-12-30'); pg.get_by_label('I received a medal').check()
    pg.get_by_label('Medal photo').set_input_files('public/icon-192.png'); pg.wait_for_selector('img[alt="Medal photo"]')
    pg.get_by_role('button', name='Save completed race').click(); assert pg.locator('.party canvas').get_attribute('data-mood') == 'complete'
    pg.wait_for_timeout(500); pg.screenshot(path=f'{SHOTS}/5-celebrate.png'); pg.locator('.party').click()
    pg.get_by_role('button', name='‹ Back').click()
    nav('Awards'); t = pg.inner_text('main'); assert 'First 10K' in t and '55:00' in t; pg.screenshot(path=f'{SHOTS}/6-awards.png')
    nav('Calendar'); pg.get_by_label('Next month').click(); assert 'January 2027' in pg.inner_text('main') and 'Marrakech' in pg.inner_text('main'); pg.screenshot(path=f'{SHOTS}/7-calendar.png')
    nav('My Races'); pg.get_by_role('button', name='Completed 1').click(); assert pg.locator('.race').count() == 1
    nav('Settings'); pg.get_by_label('Theme').select_option('light'); assert pg.get_attribute('html', 'data-theme') == 'light'; pg.screenshot(path=f'{SHOTS}/8-settings-light.png')
    with pg.expect_download() as d: pg.get_by_role('button', name='Export backup').click()
    assert 'data:image/png' in open(d.value.path()).read()
    for tab in ['Home', 'Discover', 'My Races', 'Calendar', 'Awards', 'Settings']:
        nav(tab); w = pg.evaluate('document.documentElement.scrollWidth'); assert w <= 430, (tab, w)
    pg.evaluate('navigator.serviceWorker.ready'); pg.wait_for_timeout(800)
    ctx.set_offline(True); pg.reload(); pg.wait_for_selector('nav'); ctx.set_offline(False)
    assert not errors, errors
    print('E2E OK'); b.close()
