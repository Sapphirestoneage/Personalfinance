#!/usr/bin/env python3
"""Write the Rate my offer page as a fragment for hosting on its own.

    python3 moneymodels/tools/standalone.py OUT.html

rate.html is the source. A host that wraps a page in its own <html> and <body>
wants only what goes inside: this keeps the title, the stylesheets, everything
between the `<!-- page -->` markers and the scripts, drops the page's own CSP
(the host sets one), and adds two notes for the page: it stands alone (no
workbook beside it to link to) and its side gutter clears a phone's bars.
The files it loads (shared/, engines/, data/, rate.css, rate.js) are published
beside it at the same relative paths.
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
FILES = ['shared/theme.css', 'rate.css', 'shared/tables.js', 'shared/store.js', 'shared/inputs.js', 'engines/model.js', 'engines/rate.js',
         'shared/charts.js', 'rate.js', 'data/levels.json', 'data/recipes.json', 'data/plays.json', 'data/demo.json', 'data/rating.json']

def fragment():
    src = open(os.path.join(APP, 'rate.html'), encoding='utf-8').read()
    title = re.search(r'<title>(.*?)</title>', src).group(1)
    links = re.findall(r'<link rel="stylesheet" href="[^"]+"/>', src)
    body = src.split('<!-- page -->')[1].split('<!-- /page -->')[0].strip()
    for f in re.findall(r'(?:href|src)="([^"#:]+\.(?:css|js))"', '\n'.join(links) + body):
        assert f in FILES, f + ' is loaded by the page but not in FILES'
    head = ['<title>' + title + '</title>',
            '<meta name="claude:search" content="Rate my offer is a tap-only simulator for a business offer: pick a kind of business, tap the numbers for what a customer costs, the first offer, the upsell, the downsell and continuity, and it scores the model out of 100. It ranks the moves that would add the most dollars in a month, and stacks moves and stress tests into a what-if. A dark, one-screen calculator in the spirit of an offer audit or a unit-economics scorecard, built on the ideas in $100M Money Models.">',
            '<meta name="claude:viewport-fit-sides" content="cover">',
            '<meta name="mm:standalone" content="1">'] + links
    return '\n'.join(head) + '\n' + body + '\n'

if __name__ == '__main__':
    out = sys.argv[1]
    open(out, 'w', encoding='utf-8').write(fragment())
    print('wrote', out, 'with', len(FILES), 'files beside it')
