"""PHOTON GENESIS v0.1 core, read-only cloud snapshot.

The five functions below match the v0.1 laboratory source on SSD4TB as it was
read on 2026-12-26. This cloud copy never modifies the SSD source. The model is
a classical coherent-wave simulation; it makes no quantum or hardware claim.
"""
import cmath, math

def field(power, phase):
    if not 0 <= power <= 1: raise ValueError('power outside [0,1]')
    return math.sqrt(power)*cmath.exp(1j*phase)

def coupler(a,b):
    return (a+b)/math.sqrt(2),(a-b)/math.sqrt(2)

def detect(a):
    return abs(a)**2

def step(memory, observation, retention=0.8):
    if not 0 <= retention <= 1: raise ValueError('invalid retention')
    return retention*memory+(1-retention)*observation
