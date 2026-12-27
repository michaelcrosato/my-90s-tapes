"""where the lamps are; the same numbers as in blend.py, for those who don't want to start Blender"""
LAMP=(0.02,2.31,1.0); TABLE=(0.19,2.31,-1.62); HOODS=((-2.15,1.862,-0.42),(-2.15,1.862,0.22))
FRIDGE=(-2.352,1.11,2.67); SCREEN=(2.254,0.733,3.19); FIRE=(-0.36,1.30,0.76)
# what shines besides the lamps one can point at: (light, colour, corners). The sky behind both windows, and the television
def rot(p): return (-p[2]+0.28,p[1],p[0]+1.145)
SKY=[('sky',(0.62*3,0.66*3,0.42*3),[(-0.62,0.853,-2.83),(0.73,0.853,-2.83),(0.73,1.45,-2.83),(-0.62,1.45,-2.83)]),('sky',(0.80*8,0.92*8,8.0),[(-0.62,1.45,-2.83),(0.73,1.45,-2.83),(0.73,3.09,-2.83),(-0.62,3.09,-2.83)])]
SKY+=[(a,b,[rot(p) for p in c]) for a,b,c in SKY]
TV=[('tv',(0.86*4,0.93*4,4.0),[(SCREEN[0],SCREEN[1]+u,SCREEN[2]+w) for u,w in((-0.14,0.165),(-0.14,-0.165),(0.14,-0.165),(0.14,0.165))])]
