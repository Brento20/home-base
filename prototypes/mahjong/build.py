"""Builds index.html from template.html and faces.json (the page is one self-contained file)."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
page = open(os.path.join(HERE, 'template.html')).read().replace('__FACES__', open(os.path.join(HERE, 'faces.json')).read())
open(os.path.join(HERE, 'index.html'), 'w').write(page)
print('index.html written')
