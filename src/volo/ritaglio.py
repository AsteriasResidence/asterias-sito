# percorso del ritaglio verticale per i telefoni: centro x (frazione della larghezza) nel tempo
import numpy as np
from scipy.interpolate import PchipInterpolator
K=[(0,.4915),(5.7,.4915),(7.2,.545),(8.8,.600),(10.5,.600),(13.5,.55),(17,.55),(21,.52),(25,.58),(29,.565),(33,.565),(35.5,.585),(37.5,.612),(39,.594),(40.5,.508),(42,.424),(43.2,.372),(43.4,.371)]
_f=PchipInterpolator(*zip(*K))
def centro(t): return np.clip(_f(t),.149,.851)
