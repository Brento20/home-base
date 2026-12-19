"""
Writes src/lib/features/letterbox/words.server.ts: Letterbox's answers and accepted guesses.

    mkdir /tmp/wl && cd /tmp/wl && npm init -y && npm i wordlist-english@1.2.1 word-list@4.1.0
    python3 tools/make-letterbox-words.py /tmp/wl

Answers: SCOWL's everyday levels (10 to 35, English and Australian), without plurals, -ed, and
rarer -er and -ing forms, plus the rude list below. Guesses: every five-letter word in SCOWL (to
level 70) and word-list, plus the rude list. Slurs are in neither; a few words that are mostly
insults (or ambiguous) are guesses only.
"""
import json, re, sys

src = sys.argv[1] if len(sys.argv) > 1 else '/tmp/wl'
out = 'src/lib/features/letterbox/words.server.ts'

def load(name):
    return {w for w in json.load(open(f'{src}/node_modules/wordlist-english/{name}.json')) if re.fullmatch('[a-z]+', w)}

everything = set()
for variant in ['english', 'australian', 'british', 'american']:
    for level in [10, 20, 35, 40, 50, 55, 60, 70]:
        everything |= load(f'{variant}-words-{level}')
everything |= {w for w in open(f'{src}/node_modules/word-list/words.txt').read().split() if re.fullmatch('[a-z]+', w)}

common, very_common = set(), set()
for level in [10, 20, 35]:
    words = {w for w in load(f'english-words-{level}') | load(f'australian-words-{level}') if len(w) == 5}
    common |= words
    if level <= 20:
        very_common |= words

def inflected(w):
    if w.endswith('s') and not w.endswith(('ss', 'us', 'is', 'ous')):
        if w[:-1] in everything or (w.endswith('es') and w[:-2] in everything) or (w.endswith('ies') and w[:-3] + 'y' in everything):
            return True
    if w.endswith('ed') and (w[:-1] in everything or w[:-2] in everything):
        return True
    if w.endswith('er') and w not in very_common and (w[:-2] in everything or w[:-1] in everything):
        return True
    return w.endswith('ing') and w not in very_common

SLURS = {'boong', 'coons', 'darky', 'dykes', 'faggy', 'fagot', 'gippo', 'gooks', 'gooky', 'gyppo', 'gyppy', 'homos', 'kikes', 'lezza', 'lezzy', 'mongs', 'mongo', 'negro', 'nigga', 'poofs', 'poove', 'spick', 'spics', 'niggr', 'spazz', 'pooft', 'trann'}
GUESSES_ONLY = {'chink', 'queer', 'whore', 'gypsy', 'bimbo', 'hussy', 'tarts', 'sluts', 'slags', 'gimps', 'gimpy'}
RUDE = ['shite', 'shits', 'fucks', 'bitch', 'penis', 'boobs', 'dicks', 'prick', 'twats', 'pussy', 'horny', 'balls', 'cocks', 'arses', 'farts', 'turds', 'wanks', 'boner', 'dildo', 'titty', 'pissy', 'spunk', 'booty', 'butts', 'kinky', 'lusty', 'nudes', 'porno', 'boozy', 'wanky', 'knobs', 'bonks', 'shags', 'perve', 'poops', 'poopy', 'screw', 'nooky', 'bongs', 'dacks', 'durry']

guesses = sorted(({w for w in everything if len(w) == 5} | set(RUDE)) - SLURS)
answers = sorted(({w for w in common if not inflected(w)} | set(RUDE)) - SLURS - GUESSES_ONLY)
assert set(answers) <= set(guesses)
print(len(answers), 'answers,', len(guesses), 'guesses')

HEADER = '''/**
 * Letterbox's words: the answers it picks from ({answers_n}, everyday words and some rude
 * ones, no slurs) and every word it takes as a guess ({guesses_n}). Server only, so a phone never
 * holds the answer list. Written by tools/make-letterbox-words.py; don't edit by hand.
 *
 * Both are five-letter runs with no separators, in alphabetical order, so finding a word is a
 * binary search over the string (no big Set to build on every cold start).
 *
 * The everyday words come from SCOWL (wordlist-english) and word-list. SCOWL's notice:
 *
 *   Copyright 2000-2016 by Kevin Atkinson
 *
 *   Permission to use, copy, modify, distribute and sell these word lists, the associated
 *   scripts, the output created from the scripts, and its documentation for any purpose is
 *   hereby granted without fee, provided that the above copyright notice appears in all copies
 *   and that both that copyright notice and this permission notice appear in supporting
 *   documentation. Kevin Atkinson makes no representations about the suitability of this array
 *   for any purpose. It is provided "as is" without express or implied warranty.
 *
 * word-list is MIT licensed, Copyright (c) Sindre Sorhus.
 */

'''

header = HEADER.replace('{answers_n}', str(len(answers))).replace('{guesses_n}', str(len(guesses)))
with open(out, 'w') as f:
    f.write(header + "export const ANSWERS =\n\t'" + ''.join(answers) + "';\n\nexport const GUESSES =\n\t'" + ''.join(guesses) + "';\n")
