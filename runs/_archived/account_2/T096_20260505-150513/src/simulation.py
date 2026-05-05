import numpy as np

                def moving_average(values, window=3):
                    arr = np.asarray(values, dtype=float)
                    if len(arr) < window:
                        return arr
                    return np.convolve(arr, np.ones(window) / window, mode="valid")
