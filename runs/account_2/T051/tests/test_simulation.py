from src.simulation import moving_average

                def test_short_series():
                    assert list(moving_average([1, 2], 3)) == [1, 2]
