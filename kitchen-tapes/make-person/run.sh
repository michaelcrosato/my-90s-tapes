#!/bin/sh
# Both cooks from their pictures, on a computer without a graphics card in about five minutes. First: python setup.py (9 GB, once).
# PY and BODY: the two Pythons setup.py talks about; the second one only finds the pose in the picture
cd "$(dirname "$0")" || exit 1
PY=${PY:-python3} BODY=${BODY:-$PY}
for w in dot ray; do
  $PY person.py cut photos/$w.png $w && $BODY person.py body $w && $PY person.py head $w && $PY person.py make $w || exit 1
done
$PY person.py pack dot ../person/moves-dot.json ../person/rig-woman.json && $PY person.py pack ray ../person/moves-ray.json ../person/rig-man.json || exit 1
O=${PEOPLE_OUT:-out}
for t in "dot breakfast" "ray supper"; do set -- $t; cp "$O/$1/man.bin" "../data/$2/cook.bin"; cp "$O/$1/man.json" "../data/$2/cook.json"; done
