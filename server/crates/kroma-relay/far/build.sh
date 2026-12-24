#!/bin/sh
# Builds kroma_far and what loads it into the folder named: far/build.sh deploy
# Needs clang, gcc and libbpf-dev.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
to=${1:?name the folder to build into}

clang -O2 -g -Wall -Werror -target bpf -I"/usr/include/$(uname -m)-linux-gnu" \
  -c "$here/kroma_far.bpf.c" -o "$to/kroma_far.o"
gcc -O2 -Wall -Werror -o "$to/far" "$here/far.c" -lbpf
