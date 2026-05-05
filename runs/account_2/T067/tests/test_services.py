from app.services import calculate_state

                    def test_calculate_state_default():
                        assert calculate_state({})["state"] == "draft"
