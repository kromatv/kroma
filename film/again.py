"""Gives a program written for another run of the server the account of this one."""
import json, re, sys

who = json.load(open(sys.argv[1]))
for path in sys.argv[2:]:
    program = open(path, 'rb').read()
    for key, asked in (('token', rb'"accessToken": "([^"]+)"'), ('id', rb'"userId": "([^"]+)"')):
        old, new = re.search(asked, program)[1], who[key].encode()
        if len(old) != len(new):
            sys.exit(f'{path}: the {key} changed its length')
        print(path, key, 'written', program.count(old), 'times')
        program = program.replace(old, new)
    open(path, 'wb').write(program)
