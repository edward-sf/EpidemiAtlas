from pipeline.verify import agreement, verdict, weighted_state_means


def test_weighted_state_means():
    rows = [
        {"stateabbr": "OH", "data_value": "10.0", "totalpop18plus": "100"},
        {"stateabbr": "OH", "data_value": "20.0", "totalpop18plus": "300"},
        {"stateabbr": "OH", "data_value": None, "totalpop18plus": "999"},
    ]
    assert weighted_state_means(rows) == {"OH": 17.5}


def test_weighted_state_means_skips_rows_without_a_weight():
    rows = [
        {"stateabbr": "TX", "data_value": "10.0", "totalpop18plus": "100"},
        {"stateabbr": "TX", "data_value": "90.0"},
    ]
    assert weighted_state_means(rows) == {"TX": 10.0}


def test_agreement_uses_common_states_and_median():
    result = agreement(
        {"OH": 12.0, "TX": 10.0, "CA": 9.0, "KY": 30.0},
        {"OH": 11.0, "TX": 13.0, "CA": 9.5},
    )
    assert result == {"n_states": 3, "median_abs_diff": 1.0}


def test_agreement_with_no_common_states():
    assert agreement({"OH": 12.0}, {"TX": 13.0}) == {"n_states": 0, "median_abs_diff": None}


def test_verdict_thresholds():
    assert verdict(49, 49, 2.0) == "verified"
    assert verdict(48, 51, 0.1) == "failed"
    assert verdict(51, 51, 2.1) == "failed"
    assert verdict(0, 0, None) == "failed"


def test_verdict_tolerates_a_few_suppressed_age_adjusted_states():
    # CDC withholds a state's age-adjusted figure when its sample is too thin
    # (Nevada, stroke, 2023). That is not a mapping problem.
    assert verdict(49, 48, 0.3) == "verified"
    assert verdict(49, 45, 0.3) == "verified"
    assert verdict(49, 44, 0.3) == "failed"
