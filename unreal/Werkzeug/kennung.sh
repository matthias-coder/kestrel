#!/bin/sh
# Setzt vor C++-Dateien die UTF-8-Kennung, sonst liest der Microsoft-Compiler Umlaute falsch
for f in "$(dirname "$0")"/../Kestrel/Source/Kestrel/*.h "$(dirname "$0")"/../Kestrel/Source/Kestrel/*.cpp; do
  [ "$(head -c3 "$f" | od -An -tx1 | tr -d ' ')" = efbbbf ] || { printf '\357\273\277' | cat - "$f" > "$f.neu" && mv "$f.neu" "$f"; }
done
