# Where everything is. HEADS: a folder for what is downloaded and what is made on the way (20 GB; never commit it: it holds parts of FLAME);
# PEOPLE: the people with the faces person.py gave them, <tape>/<file>.bin and .json as in data/. Always start from those: a head that has
# been joined once can't be joined again
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('HEADS', HERE / 'work')).resolve()
PEOPLE = Path(os.environ.get('PEOPLE', WORK / 'people')).resolve()
OUT = WORK / 'out'
OUT.mkdir(parents=True, exist_ok=True)
FLAME = WORK / 'flame'  # flame2023.pkl, FLAME_masks.pkl, landmark_embedding_with_eyes.npy
