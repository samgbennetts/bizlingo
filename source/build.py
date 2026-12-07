"""Rebuilds public/index.html from source/app.html, terms.json and the images.
Run from the repository root:  python3 source/build.py"""
import base64, pathlib
S = pathlib.Path(__file__).parent
b64 = lambda f, t: f'data:image/{t};base64,' + base64.b64encode((S / f).read_bytes()).decode()
h = (S / 'app.html').read_text(encoding='utf8')
h = h.replace('/*GAMES*/', (S / 'games-data.js').read_text(encoding='utf8') + '\n' + (S / 'games.js').read_text(encoding='utf8') + '\n' + ((S / 'live-client.js').read_text(encoding='utf8') if (S / 'live-client.js').exists() else ''))
h = (h.replace('__DATA__', (S / 'terms.json').read_text(encoding='utf8'))
      .replace('__LOGO__', b64('logo.jpg', 'jpeg')).replace('__GLOBE__', b64('globe.jpg', 'jpeg'))
      .replace('__GAL__', b64('galileo.webp', 'webp')))
(S.parent / 'public' / 'index.html').write_text(h, encoding='utf8')
print('Built public/index.html', len(h), 'bytes')
